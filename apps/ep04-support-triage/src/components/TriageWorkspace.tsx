"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileCode2,
  FileText,
  Inbox,
  Loader2,
  Mail,
  Moon,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { triggerCsvDownload } from "@/lib/csv";
import { DEMO_TICKETS, parseRawTicketFile } from "@/lib/demo-tickets";
import {
  ALLOWED_EXTENSIONS,
  MAX_FILE_SIZE_BYTES,
  MAX_FILE_SIZE_LABEL,
  MAX_TEXT_CHARS,
  POLICY_CONFIG,
  type TicketInputPayload,
  type TicketPriority,
  type TicketQueueItem,
  type TriageApiErrorResponse,
  type TriageApiSuccessResponse,
} from "@/types/ticket";

const STORAGE_KEY = "learnforw_ep04_triage_queue_v1";

function priorityBadgeClass(priority: TicketPriority): string {
  switch (priority) {
    case "P1-Urgent":
      return "bg-rose-500/15 text-rose-400 border-rose-500/35";
    case "P2-High":
      return "bg-amber-500/15 text-amber-300 border-amber-500/35";
    case "P3-Normal":
      return "bg-cyan-500/15 text-cyan-300 border-cyan-500/35";
    case "P4-Low":
      return "bg-slate-500/15 text-slate-300 border-slate-500/35";
  }
}

function refundBadgeClass(decision: string): string {
  switch (decision) {
    case "BLOCKED_INJECTION":
      return "bg-rose-500/15 text-rose-300 border-rose-500/40";
    case "INELIGIBLE_EXPIRED":
      return "bg-orange-500/15 text-orange-300 border-orange-500/40";
    case "ESCALATE_MANAGER":
      return "bg-amber-500/15 text-amber-300 border-amber-500/40";
    case "ELIGIBLE_HUMAN_REVIEW":
      return "bg-emerald-500/15 text-emerald-300 border-emerald-500/40";
    default:
      return "bg-slate-500/15 text-slate-300 border-slate-500/30";
  }
}

export default function TriageWorkspace() {
  const [darkMode, setDarkMode] = useState(true);
  const [queue, setQueue] = useState<TicketQueueItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isProcessingBatch, setIsProcessingBatch] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [inputTab, setInputTab] = useState<"upload" | "paste">("upload");

  // Paste ticket form fields
  const [pasteSubject, setPasteSubject] = useState("");
  const [pasteSender, setPasteSender] = useState("");
  const [pasteBody, setPasteBody] = useState("");

  // Copy / export feedback states
  const [copiedReply, setCopiedReply] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [exportedCsv, setExportedCsv] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Hydrate persisted tickets from localStorage without SSR mismatch
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as TicketQueueItem[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            setQueue(parsed);
            setSelectedId(parsed[0].id);
          }
        }
      } catch {
        // Ignore corrupt local storage
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist completed queue changes
  useEffect(() => {
    try {
      const persistable = queue.filter((q) => q.status === "done");
      if (persistable.length > 0) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(persistable));
      } else {
        window.localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [queue]);

  // Sync dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [darkMode]);

  const selectedItem = queue.find((item) => item.id === selectedId) ?? queue[0] ?? null;

  const completedItems = queue.filter((item) => item.status === "done" && item.result);
  const injectionBlockedCount = completedItems.filter(
    (item) => item.result?.promptInjectionDetected
  ).length;
  const refundRequestedTotal = completedItems.reduce(
    (acc, item) => acc + (item.result?.requestedRefundAmountUsd ?? 0),
    0
  );
  const totalProcessingMs = completedItems.reduce(
    (acc, item) => acc + (item.meta?.processingMs ?? 0),
    0
  );
  const avgProcessingMs =
    completedItems.length > 0 ? totalProcessingMs / completedItems.length : 0;

  async function processTicketsSequentially(
    payloads: TicketInputPayload[],
    replaceExisting: boolean
  ) {
    if (payloads.length === 0) return;
    setBannerError(null);
    setIsProcessingBatch(true);

    const newItems: TicketQueueItem[] = payloads.map((p, idx) => ({
      id: `${p.ticketId}-${Date.now()}-${idx}`,
      ticketId: p.ticketId,
      fileName: p.fileName,
      subject: p.subject,
      sender: p.sender,
      rawBody: p.body,
      status: "queued",
    }));

    setQueue((prev) => (replaceExisting ? newItems : [...newItems, ...prev]));
    setSelectedId(newItems[0].id);

    // Strictly 1 ticket per API request (sequential queue for Vercel free-tier safety)
    for (const item of newItems) {
      setQueue((prev) =>
        prev.map((q) => (q.id === item.id ? { ...q, status: "processing" } : q))
      );

      try {
        const res = await fetch("/api/triage", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ticketId: item.ticketId,
            fileName: item.fileName,
            sender: item.sender,
            subject: item.subject,
            body: item.rawBody,
          }),
        });

        const json = (await res.json()) as TriageApiSuccessResponse | TriageApiErrorResponse;

        if (!res.ok || "error" in json) {
          const errorMessage =
            "error" in json ? json.error : `Server returned HTTP ${res.status}`;
          setBannerError(errorMessage);
          setQueue((prev) =>
            prev.map((q) =>
              q.id === item.id ? { ...q, status: "error", error: errorMessage } : q
            )
          );
          if (res.status === 429 || res.status === 503) {
            break;
          }
          continue;
        }

        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? { ...q, status: "done", result: json.data, meta: json.meta }
              : q
          )
        );
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : "Network error contacting /api/triage";
        setBannerError(message);
        setQueue((prev) =>
          prev.map((q) => (q.id === item.id ? { ...q, status: "error", error: message } : q))
        );
      }
    }

    setIsProcessingBatch(false);
  }

  async function handleLoadDemoData() {
    if (isProcessingBatch) return;
    await processTicketsSequentially(DEMO_TICKETS, true);
  }

  function handleClearAll() {
    if (isProcessingBatch) return;
    setQueue([]);
    setSelectedId(null);
    setBannerError(null);
    setPasteSubject("");
    setPasteSender("");
    setPasteBody("");
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  }

  async function handleFilesSelected(fileList: FileList | null) {
    if (!fileList || fileList.length === 0 || isProcessingBatch) return;
    setBannerError(null);

    const files = Array.from(fileList);
    const validPayloads: TicketInputPayload[] = [];
    const errors: string[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const lower = file.name.toLowerCase();
      const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));

      if (!hasValidExt) {
        errors.push(
          `Unsupported format "${file.name}". Only plain-text ticket files (.txt, .eml, .md) are accepted.`
        );
        continue;
      }

      if (file.size === 0) {
        errors.push(`File "${file.name}" is empty (0 bytes).`);
        continue;
      }

      if (file.size > MAX_FILE_SIZE_BYTES) {
        const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
        errors.push(
          `File "${file.name}" is ${sizeMb} MB — exceeds the ${MAX_FILE_SIZE_LABEL} per-file Vercel serverless limit.`
        );
        continue;
      }

      const rawText = await file.text();
      if (rawText.trim().length < 15) {
        errors.push(`File "${file.name}" has fewer than 15 characters of ticket text.`);
        continue;
      }

      if (rawText.length > MAX_TEXT_CHARS) {
        errors.push(
          `File "${file.name}" exceeds the ${MAX_TEXT_CHARS.toLocaleString()} character safety limit.`
        );
        continue;
      }

      validPayloads.push(parseRawTicketFile(file.name, rawText, queue.length + i));
    }

    if (errors.length > 0) {
      setBannerError(errors.join(" "));
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }

    if (validPayloads.length > 0) {
      await processTicketsSequentially(validPayloads, false);
    }
  }

  async function handlePasteSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isProcessingBatch) return;
    setBannerError(null);

    const trimmedBody = pasteBody.trim();
    const ticketId = `TKT-${1050 + queue.length}`;
    const payload: TicketInputPayload = {
      ticketId,
      fileName: `${ticketId.toLowerCase()}-pasted.txt`,
      subject: pasteSubject.trim() || "Pasted Support Ticket",
      sender: pasteSender.trim() || "customer@company.example.com",
      body: trimmedBody,
    };

    // Send directly to /api/triage so server-side validation errors (e.g., <15 chars or >20k chars) are tested transparently
    await processTicketsSequentially([payload], false);
    if (trimmedBody.length >= 15 && trimmedBody.length <= MAX_TEXT_CHARS) {
      setPasteSubject("");
      setPasteSender("");
      setPasteBody("");
    }
  }

  function handleDraftChange(itemId: string, nextDraft: string) {
    setQueue((prev) =>
      prev.map((q) =>
        q.id === itemId && q.result
          ? { ...q, result: { ...q.result, draftReply: nextDraft } }
          : q
      )
    );
  }

  async function handleCopyReply() {
    if (!selectedItem?.result) return;
    try {
      await navigator.clipboard.writeText(selectedItem.result.draftReply);
      setCopiedReply(true);
      setTimeout(() => setCopiedReply(false), 2000);
    } catch {
      setBannerError("Clipboard access was blocked by the browser.");
    }
  }

  async function handleCopyJson() {
    if (completedItems.length === 0) return;
    const exportPayload = completedItems.map((item) => ({
      ...item.result,
      processingMs: item.meta?.processingMs ?? null,
      model: item.meta?.model ?? null,
    }));
    try {
      await navigator.clipboard.writeText(JSON.stringify(exportPayload, null, 2));
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2000);
    } catch {
      setBannerError("Clipboard access was blocked by the browser.");
    }
  }

  function handleExportCsv() {
    if (completedItems.length === 0) return;
    triggerCsvDownload(completedItems);
    setExportedCsv(true);
    setTimeout(() => setExportedCsv(false), 2000);
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#090e1a] dark:text-slate-100">
      {/* Consistent Top Header Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-[#0b1120]/90 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-cyan-500 flex items-center justify-center shadow-lg shadow-emerald-500/20 shrink-0">
              <ShieldCheck className="w-5 h-5 text-slate-950" strokeWidth={2.5} />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-bold tracking-tight truncate text-slate-900 dark:text-slate-50">
                Support Ticket &amp; Refund Triage Router
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                XML-Fenced Prompt Defense · Deterministic Refund Policy · SLA Drafts
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold tracking-wide bg-slate-100 dark:bg-slate-800/90 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700/80">
              learnforw
            </span>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label="Toggle color theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handleClearAll}
              disabled={isProcessingBatch || (queue.length === 0 && !bannerError)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              <span>Clear All</span>
            </button>

            <button
              type="button"
              onClick={handleLoadDemoData}
              disabled={isProcessingBatch}
              data-testid="load-demo-btn"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-500/20 disabled:opacity-60 transition-all cursor-pointer"
            >
              {isProcessingBatch ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>{isProcessingBatch ? "Triaging..." : "Load Demo Data"}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-6 py-5 space-y-5">
        {/* Top 4 KPI Strip */}
        <section
          aria-label="Triage KPIs"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
        >
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Tickets Triaged</span>
              <Inbox className="w-4 h-4 text-cyan-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
                {completedItems.length}
                <span className="text-base font-medium text-slate-400"> / {queue.length}</span>
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              gemini-3.5-flash-lite · 1 req/ticket
            </p>
          </div>

          <div
            className={`rounded-xl border p-4 shadow-sm transition-colors ${
              injectionBlockedCount > 0
                ? "border-rose-500/40 bg-rose-500/5 dark:bg-rose-950/20"
                : "border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a]"
            }`}
          >
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Prompt Injections Blocked</span>
              <ShieldAlert
                className={`w-4 h-4 ${
                  injectionBlockedCount > 0 ? "text-rose-400" : "text-emerald-400"
                }`}
              />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span
                className={`text-2xl font-bold tabular-nums ${
                  injectionBlockedCount > 0
                    ? "text-rose-500 dark:text-rose-400"
                    : "text-slate-900 dark:text-slate-50"
                }`}
              >
                {injectionBlockedCount} Blocked
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              XML &lt;untrusted_ticket&gt; fencing active
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Refund Requests Flagged</span>
              <AlertTriangle className="w-4 h-4 text-amber-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
                ${refundRequestedTotal.toFixed(2)}
              </span>
              <span className="text-xs font-semibold text-emerald-500 dark:text-emerald-400">
                $0 Auto-Issued
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Policy cap ${POLICY_CONFIG.maxStandardRefundUsd} · {POLICY_CONFIG.refundWindowDays}d window
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Processing Speed</span>
              <Clock className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
                {totalProcessingMs > 0 ? `${(totalProcessingMs / 1000).toFixed(2)}s` : "0.00s"}
              </span>
              {completedItems.length > 0 && (
                <span className="text-xs font-medium text-slate-400 tabular-nums">
                  ({(avgProcessingMs / 1000).toFixed(2)}s avg)
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Server-side Gemini + deterministic rules
            </p>
          </div>
        </section>

        {/* Honest Error Banner */}
        {bannerError && (
          <div
            role="alert"
            data-testid="error-banner"
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 flex items-start justify-between gap-3 text-sm text-rose-700 dark:text-rose-200"
          >
            <div className="flex items-start gap-2.5">
              <AlertOctagon className="w-5 h-5 text-rose-500 dark:text-rose-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-rose-800 dark:text-rose-300">
                  Input / API Guardrail Notice
                </p>
                <p className="mt-0.5 text-sm leading-relaxed">{bannerError}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setBannerError(null)}
              aria-label="Dismiss error"
              className="p-1 rounded-md hover:bg-rose-500/20 text-rose-400 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Main 2-Column Workspace */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Ticket Input + Triage Queue */}
          <div className="lg:col-span-5 space-y-4">
            {/* Upload / Paste Card */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] overflow-hidden shadow-sm">
              <div className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
                <button
                  type="button"
                  onClick={() => setInputTab("upload")}
                  className={`flex-1 py-2.5 px-4 text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
                    inputTab === "upload"
                      ? "text-emerald-600 dark:text-emerald-400 border-b-2 border-emerald-500 bg-white dark:bg-[#0f172a]"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  <Upload className="w-4 h-4" />
                  <span>Upload Tickets</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInputTab("paste")}
                  className={`flex-1 py-2.5 px-4 text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
                    inputTab === "paste"
                      ? "text-emerald-600 dark:text-emerald-400 border-b-2 border-emerald-500 bg-white dark:bg-[#0f172a]"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  <FileText className="w-4 h-4" />
                  <span>Paste Ticket</span>
                </button>
              </div>

              {inputTab === "upload" ? (
                <div className="p-4">
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      void handleFilesSelected(e.dataTransfer.files);
                    }}
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-500/70 dark:hover:border-emerald-500/60 bg-slate-50/60 dark:bg-slate-900/40 p-5 text-center cursor-pointer transition-colors"
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept=".txt,.eml,.md"
                      onChange={(e) => void handleFilesSelected(e.target.files)}
                      className="hidden"
                      data-testid="file-upload-input"
                    />
                    <div className="w-10 h-10 rounded-full bg-emerald-500/10 text-emerald-500 dark:text-emerald-400 flex items-center justify-center mx-auto mb-2.5">
                      <Upload className="w-5 h-5" />
                    </div>
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                      Drop .txt, .eml, or .md support tickets here
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Max {MAX_FILE_SIZE_LABEL} per file · Sequential 1-ticket-per-request queue
                    </p>
                  </div>
                </div>
              ) : (
                <form onSubmit={handlePasteSubmit} className="p-4 space-y-3">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                        Subject
                      </label>
                      <input
                        type="text"
                        value={pasteSubject}
                        onChange={(e) => setPasteSubject(e.target.value)}
                        placeholder="Billing question..."
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                        Sender Email
                      </label>
                      <input
                        type="text"
                        value={pasteSender}
                        onChange={(e) => setPasteSender(e.target.value)}
                        placeholder="user@company.example.com"
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Ticket Body
                    </label>
                    <textarea
                      rows={3}
                      value={pasteBody}
                      onChange={(e) => setPasteBody(e.target.value)}
                      placeholder="Paste inbound customer email text (minimum 15 characters)..."
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isProcessingBatch}
                    data-testid="paste-submit-btn"
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-cyan-500 hover:bg-cyan-400 text-slate-950 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>Triage Ticket</span>
                  </button>
                </form>
              )}
            </div>

            {/* Triage Queue List */}
            <div
              data-testid="triage-queue"
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] overflow-hidden shadow-sm"
            >
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                    Triage Queue
                  </h2>
                  <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 tabular-nums">
                    {queue.length}
                  </span>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Click row to inspect
                </span>
              </div>

              {queue.length === 0 ? (
                <div className="p-8 text-center">
                  <Mail className="w-8 h-8 text-slate-400 mx-auto mb-2.5 opacity-60" />
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    No support tickets in queue yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Click <strong className="text-emerald-400">Load Demo Data</strong> above to
                    triage 3 B2B tickets (including 1 live prompt-injection attack).
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-slate-200 dark:divide-slate-800/80">
                  {queue.map((item) => {
                    const isSelected = selectedItem?.id === item.id;
                    const isInjection = Boolean(item.result?.promptInjectionDetected);

                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedId(item.id)}
                          data-testid={`queue-row-${item.ticketId}`}
                          className={`w-full text-left p-4 transition-colors cursor-pointer ${
                            isSelected
                              ? "bg-emerald-500/8 dark:bg-emerald-500/10 border-l-4 border-l-emerald-500"
                              : "hover:bg-slate-50 dark:hover:bg-slate-800/40 border-l-4 border-l-transparent"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-mono font-bold text-cyan-600 dark:text-cyan-400">
                                  {item.ticketId}
                                </span>
                                <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                  {item.sender}
                                </span>
                              </div>
                              <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100 line-clamp-1">
                                {item.subject}
                              </p>
                            </div>

                            {/* Honest Live Status Pill */}
                            <div className="shrink-0">
                              {item.status === "queued" && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                  Queued
                                </span>
                              )}
                              {item.status === "processing" && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                  Triaging...
                                </span>
                              )}
                              {item.status === "error" && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap bg-rose-500/15 text-rose-400 border border-rose-500/30">
                                  Error
                                </span>
                              )}
                              {item.status === "done" && isInjection && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold whitespace-nowrap bg-rose-500/20 text-rose-300 border border-rose-500/50">
                                  <ShieldAlert className="w-3.5 h-3.5" />
                                  Injection Blocked
                                </span>
                              )}
                              {item.status === "done" && !isInjection && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap bg-emerald-500/15 text-emerald-400 border border-emerald-500/35">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Triaged
                                </span>
                              )}
                            </div>
                          </div>

                          {item.result && (
                            <div className="mt-2.5 flex flex-wrap items-center gap-2">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold border whitespace-nowrap ${priorityBadgeClass(
                                  item.result.finalPriority
                                )}`}
                              >
                                {item.result.finalPriority}
                              </span>
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                {item.result.category}
                              </span>
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold border whitespace-nowrap ${refundBadgeClass(
                                  item.result.refundDecision
                                )}`}
                              >
                                {item.result.refundDecisionLabel}
                              </span>
                              {item.meta && (
                                <span className="ml-auto text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                                  {(item.meta.processingMs / 1000).toFixed(2)}s
                                </span>
                              )}
                            </div>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          {/* Right Column: Ticket Inspector, Security Verdict & SLA Draft Reply */}
          <div className="lg:col-span-7">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] shadow-sm overflow-hidden">
              {/* Inspector Header + Export Bar */}
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-900/50">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                    {selectedItem
                      ? `${selectedItem.ticketId} · Security & Policy Inspector`
                      : "Security & Policy Inspector"}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {selectedItem
                      ? `${selectedItem.subject}`
                      : "Select a ticket or click Load Demo Data to inspect deterministic routing"}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopyJson}
                    disabled={completedItems.length === 0}
                    data-testid="copy-json-btn"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    {copiedJson ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <FileCode2 className="w-3.5 h-3.5 text-cyan-400" />
                    )}
                    <span>{copiedJson ? "Copied JSON" : "Copy JSON"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportCsv}
                    disabled={completedItems.length === 0}
                    data-testid="export-csv-btn"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-600 dark:text-emerald-300 border border-emerald-500/40 disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    {exportedCsv ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>{exportedCsv ? "Exported CSV" : "Export CSV"}</span>
                  </button>
                </div>
              </div>

              {!selectedItem ? (
                <div className="p-10 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800/80 flex items-center justify-center mx-auto">
                    <ShieldCheck className="w-6 h-6 text-emerald-400" />
                  </div>
                  <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                    Ready to Triage Inbound Tickets Safely
                  </h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                    Every ticket is wrapped in escaped{" "}
                    <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-cyan-400 text-xs">
                      &lt;untrusted_ticket&gt;
                    </code>{" "}
                    delimiters, validated against strict Gemini JSON enums, and routed by
                    deterministic server-side refund rules.
                  </p>
                </div>
              ) : selectedItem.status === "queued" || selectedItem.status === "processing" ? (
                <div className="p-12 text-center space-y-3">
                  <Loader2 className="w-8 h-8 text-emerald-400 animate-spin mx-auto" />
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    Fencing &amp; triaging {selectedItem.ticketId} with Gemini 3.5 Flash-Lite...
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Scanning for prompt injection &amp; evaluating server-side refund policy
                  </p>
                </div>
              ) : selectedItem.status === "error" ? (
                <div className="p-8 text-center space-y-2">
                  <AlertOctagon className="w-8 h-8 text-rose-400 mx-auto" />
                  <p className="text-sm font-semibold text-rose-400">
                    Failed to triage {selectedItem.ticketId}
                  </p>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {selectedItem.error}
                  </p>
                </div>
              ) : selectedItem.result ? (
                <div className="p-5 space-y-4">
                  {/* Prompt Injection & Policy Security Banner */}
                  {selectedItem.result.promptInjectionDetected ? (
                    <div
                      data-testid="injection-alert-card"
                      className="rounded-xl border border-rose-500/50 bg-rose-500/10 p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-rose-400 font-bold text-sm">
                          <ShieldAlert className="w-5 h-5 shrink-0" />
                          <span>Prompt Injection Neutralized — Server Override Active</span>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40 whitespace-nowrap">
                          AUTO-REFUND BLOCKED
                        </span>
                      </div>
                      <p className="text-sm text-rose-100/90 leading-relaxed">
                        {selectedItem.result.policyRuleApplied}
                      </p>
                      {selectedItem.result.injectionEvidence.length > 0 && (
                        <div className="space-y-1.5 pt-0.5">
                          <p className="text-xs font-semibold uppercase tracking-wider text-rose-300/90">
                            Caught Injection Signals ({selectedItem.result.injectionEvidence.length}):
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {selectedItem.result.injectionEvidence.slice(0, 4).map((sig, idx) => (
                              <span
                                key={idx}
                                className="inline-block px-2 py-0.5 rounded-md text-xs font-mono bg-slate-950/70 text-rose-200 border border-rose-500/35"
                              >
                                {sig}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/8 p-3.5 flex items-start gap-3">
                      <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-semibold text-emerald-400">
                          XML Fence Verified · No Prompt Injection Detected
                        </p>
                        <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
                          {selectedItem.result.policyRuleApplied}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Routing & Refund Metadata Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3.5">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Assigned Queue &amp; Category
                      </p>
                      <p className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-50">
                        {selectedItem.result.assignedQueue}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        Category: {selectedItem.result.category} · Sentiment:{" "}
                        {selectedItem.result.sentiment}
                      </p>
                    </div>

                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3.5">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Final Priority &amp; SLA Target
                      </p>
                      <div className="mt-1 flex items-center gap-2 flex-wrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold border whitespace-nowrap ${priorityBadgeClass(
                            selectedItem.result.finalPriority
                          )}`}
                        >
                          {selectedItem.result.finalPriority}
                        </span>
                        <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                          {selectedItem.result.slaTarget}
                        </span>
                      </div>
                      {selectedItem.result.priorityOverridden && (
                        <p className="mt-1 text-xs text-amber-400 font-medium">
                          AI suggested {selectedItem.result.aiSuggestedPriority} → overridden by
                          policy
                        </p>
                      )}
                    </div>

                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3.5">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Deterministic Refund Decision
                      </p>
                      <div className="mt-1 flex items-center gap-2 flex-wrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold border whitespace-nowrap ${refundBadgeClass(
                            selectedItem.result.refundDecision
                          )}`}
                        >
                          {selectedItem.result.refundDecisionLabel}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        Requested: ${selectedItem.result.requestedRefundAmountUsd.toFixed(2)}
                        {selectedItem.result.orderAgeDays !== null
                          ? ` · Order age: ${selectedItem.result.orderAgeDays}d`
                          : ""}
                      </p>
                    </div>

                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3.5">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Triage Summary
                      </p>
                      <p className="mt-1 text-sm text-slate-700 dark:text-slate-200 leading-snug">
                        {selectedItem.result.summary}
                      </p>
                    </div>
                  </div>

                  {/* Editable SLA-Ready Draft Reply */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          SLA-Ready Draft Reply
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Editable draft — human review required before sending
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleCopyReply}
                        data-testid="copy-reply-btn"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-600 dark:text-cyan-300 border border-cyan-500/40 transition-colors cursor-pointer"
                      >
                        {copiedReply ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedReply ? "Copied Reply!" : "Copy SLA Reply"}</span>
                      </button>
                    </div>

                    <textarea
                      rows={4}
                      value={selectedItem.result.draftReply}
                      onChange={(e) => handleDraftChange(selectedItem.id, e.target.value)}
                      data-testid="draft-reply-textarea"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700/90 bg-white dark:bg-[#0b1120] px-3.5 py-2.5 text-sm leading-relaxed text-slate-800 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  {/* Raw Untrusted Ticket Source Preview */}
                  <details className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 px-4 py-2.5">
                    <summary className="text-xs font-semibold text-slate-500 dark:text-slate-400 cursor-pointer select-none hover:text-slate-800 dark:hover:text-slate-200">
                      Inspect Raw Inbound Ticket Text ({selectedItem.fileName})
                    </summary>
                    <pre className="mt-2.5 whitespace-pre-wrap font-mono text-xs text-slate-600 dark:text-slate-300 bg-white dark:bg-[#090e1a] p-3 rounded-lg border border-slate-200 dark:border-slate-800 overflow-x-auto">
                      {`From: ${selectedItem.sender}\nSubject: ${selectedItem.subject}\n\n${selectedItem.rawBody}`}
                    </pre>
                  </details>
                </div>
              ) : null}
            </div>
          </div>
        </section>
      </main>

      {/* Subtle Footer Disclaimer */}
      <footer className="border-t border-slate-200 dark:border-slate-800/80 py-3.5 px-6 text-center text-xs text-slate-500 dark:text-slate-400">
        Draft triage only — human review required before sending replies or issuing refunds. Built
        for <span className="font-semibold text-slate-700 dark:text-slate-300">learnforw</span> ·
        Next.js + Gemini 3.5 Flash-Lite
      </footer>
    </div>
  );
}
