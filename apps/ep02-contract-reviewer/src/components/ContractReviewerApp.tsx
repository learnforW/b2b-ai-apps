"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  FileCheck2,
  FileCode2,
  FileText,
  Loader2,
  Mail,
  Moon,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import {
  buildMarkdownReport,
  buildRedlineEmail,
  buildRiskMatrixCsv,
  triggerFileDownload,
} from "@/lib/export-utils";
import {
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
  MAX_FILE_SIZE_LABEL,
  type ContractQueueItem,
  type ReviewApiErrorResponse,
  type ReviewApiSuccessResponse,
  type RiskLevel,
  type RiskSeverity,
} from "@/types/contract";

const STORAGE_KEY = "learnforw_ep02_contract_reviews_v1";

const DEMO_CONTRACTS = [
  {
    url: "/demo-contracts/apex-agency-msa-2026.pdf",
    fileName: "apex-agency-msa-2026.pdf",
    mimeType: "application/pdf",
  },
  {
    url: "/demo-contracts/northstar-vendor-nda-2026.pdf",
    fileName: "northstar-vendor-nda-2026.pdf",
    mimeType: "application/pdf",
  },
] as const;

type InputMode = "upload" | "paste";
type SeverityFilter = "All" | RiskSeverity;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatSeconds(ms?: number): string {
  if (!ms || ms <= 0) return "—";
  return `${(ms / 1000).toFixed(2)}s`;
}

function getRiskLevelStyles(level?: RiskLevel): string {
  switch (level) {
    case "Critical":
      return "bg-rose-500/15 text-rose-400 border-rose-500/30";
    case "High":
      return "bg-orange-500/15 text-orange-400 border-orange-500/30";
    case "Medium":
      return "bg-amber-500/15 text-amber-400 border-amber-500/30";
    default:
      return "bg-emerald-500/15 text-emerald-400 border-emerald-500/30";
  }
}

function getSeverityBadgeStyles(severity: RiskSeverity): string {
  switch (severity) {
    case "High":
      return "bg-rose-500/15 text-rose-400 border-rose-500/35";
    case "Medium":
      return "bg-amber-500/15 text-amber-300 border-amber-500/35";
    case "Low":
      return "bg-sky-500/15 text-sky-300 border-sky-500/35";
    case "Safe":
      return "bg-emerald-500/15 text-emerald-400 border-emerald-500/35";
  }
}

export default function ContractReviewerApp() {
  const [darkMode, setDarkMode] = useState(true);
  const [queue, setQueue] = useState<ContractQueueItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [inputMode, setInputMode] = useState<InputMode>("upload");
  const [pastedText, setPastedText] = useState("");
  const [pastedTitle, setPastedTitle] = useState("vendor-agreement.txt");
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>("All");
  const [isDragging, setIsDragging] = useState(false);
  const [isRunningBatch, setIsRunningBatch] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [copiedState, setCopiedState] = useState<"email" | "json" | "csv" | null>(
    null
  );
  const [showEmailPreview, setShowEmailPreview] = useState(false);
  const [editingFindingId, setEditingFindingId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Restore saved completed reviews from localStorage on mount (deferred to avoid hydration mismatch)
  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as ContractQueueItem[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            setQueue(parsed);
            setSelectedId(parsed[0].id);
          }
        }
      } catch {
        // Ignore corrupt localStorage
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist completed items to localStorage
  useEffect(() => {
    try {
      const completed = queue.filter((q) => q.status === "completed");
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(completed));
    } catch {
      // Ignore storage quota errors
    }
  }, [queue]);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [darkMode]);

  const selectedItem = useMemo(
    () => queue.find((item) => item.id === selectedId) ?? queue[0] ?? null,
    [queue, selectedId]
  );

  const completedItems = useMemo(
    () => queue.filter((q) => q.status === "completed" && q.data),
    [queue]
  );

  const stats = useMemo(() => {
    const totalContracts = queue.length;
    const doneCount = completedItems.length;
    const totalMs = completedItems.reduce(
      (sum, item) => sum + (item.processingMs ?? 0),
      0
    );
    const highFlags = completedItems.reduce(
      (sum, item) =>
        sum +
        (item.data?.findings.filter((f) => f.severity === "High").length ?? 0),
      0
    );
    const verifiedQuotes = completedItems.reduce(
      (sum, item) => sum + (item.data?.verifiedQuoteCount ?? 0),
      0
    );
    const totalQuotes = completedItems.reduce(
      (sum, item) => sum + (item.data?.totalFindingsCount ?? 0),
      0
    );
    const avgRisk =
      doneCount > 0
        ? Math.round(
            completedItems.reduce(
              (sum, item) => sum + (item.data?.riskScore ?? 0),
              0
            ) / doneCount
          )
        : 0;

    return {
      totalContracts,
      doneCount,
      totalMs,
      highFlags,
      verifiedQuotes,
      totalQuotes,
      avgRisk,
    };
  }, [queue, completedItems]);

  const reviewSingleFile = useCallback(async (file: File, queueId: string) => {
    setQueue((prev) =>
      prev.map((item) =>
        item.id === queueId ? { ...item, status: "processing", error: undefined } : item
      )
    );

    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch("/api/review", {
        method: "POST",
        body: formData,
      });

      const payload = (await res.json()) as
        | ReviewApiSuccessResponse
        | ReviewApiErrorResponse;

      if (!res.ok || "error" in payload) {
        const errMsg =
          "error" in payload
            ? payload.error
            : `Review failed with HTTP ${res.status}.`;
        setBannerError(errMsg);
        setQueue((prev) =>
          prev.map((item) =>
            item.id === queueId
              ? { ...item, status: "error", error: errMsg }
              : item
          )
        );
        return false;
      }

      setQueue((prev) =>
        prev.map((item) =>
          item.id === queueId
            ? {
                ...item,
                status: "completed",
                processingMs: payload.meta.processingMs,
                model: payload.meta.model,
                sourceCharsExtracted: payload.meta.sourceCharsExtracted,
                data: payload.data,
                error: undefined,
              }
            : item
        )
      );
      return true;
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Network error while contacting API.";
      setBannerError(msg);
      setQueue((prev) =>
        prev.map((item) =>
          item.id === queueId ? { ...item, status: "error", error: msg } : item
        )
      );
      return false;
    }
  }, []);

  const processFilesSequentially = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      setBannerError(null);

      const validFiles: { file: File; item: ContractQueueItem }[] = [];
      for (const file of files) {
        const inferredMime =
          file.type ||
          (file.name.toLowerCase().endsWith(".md")
            ? "text/markdown"
            : file.name.toLowerCase().endsWith(".txt")
              ? "text/plain"
              : file.name.toLowerCase().endsWith(".pdf")
                ? "application/pdf"
                : "");

        if (file.size === 0) {
          setBannerError(`File "${file.name}" is empty (0 bytes).`);
          continue;
        }
        if (file.size > MAX_FILE_SIZE_BYTES) {
          const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
          setBannerError(
            `File "${file.name}" is ${sizeMb} MB, exceeding the ${MAX_FILE_SIZE_LABEL} per-file Vercel limit.`
          );
          continue;
        }
        if (!(ALLOWED_MIME_TYPES as readonly string[]).includes(inferredMime)) {
          setBannerError(
            `Unsupported file format "${file.type || "unknown"}" for "${file.name}". Please upload PDF, TXT, or Markdown (.md) agreements.`
          );
          continue;
        }

        const item: ContractQueueItem = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          fileName: file.name,
          fileSize: file.size,
          mimeType: inferredMime,
          status: "queued",
        };
        validFiles.push({ file, item });
      }

      if (validFiles.length === 0) return;

      setQueue((prev) => [...validFiles.map((v) => v.item), ...prev]);
      setSelectedId(validFiles[0].item.id);
      setSeverityFilter("All");
      setIsRunningBatch(true);

      // Sequential 1-file-per-request queue (prevents Vercel 4.5 MB 413 payload errors)
      for (const { file, item } of validFiles) {
        await reviewSingleFile(file, item.id);
      }

      setIsRunningBatch(false);
    },
    [reviewSingleFile]
  );

  const handleLoadDemoData = useCallback(async () => {
    if (isRunningBatch) return;
    setBannerError(null);
    setQueue([]);
    setSelectedId(null);
    setShowEmailPreview(false);
    setSeverityFilter("All");

    try {
      const fetchedFiles: File[] = [];
      for (const demo of DEMO_CONTRACTS) {
        const res = await fetch(demo.url);
        if (!res.ok) {
          throw new Error(`Could not load demo contract "${demo.fileName}".`);
        }
        const blob = await res.blob();
        fetchedFiles.push(new File([blob], demo.fileName, { type: demo.mimeType }));
      }
      await processFilesSequentially(fetchedFiles);
    } catch (err: unknown) {
      setBannerError(
        err instanceof Error ? err.message : "Failed to load demo contracts."
      );
    }
  }, [isRunningBatch, processFilesSequentially]);

  const handleAnalyzePastedText = useCallback(async () => {
    const trimmed = pastedText.trim();
    if (trimmed.length < 30) {
      setBannerError("Please paste at least 30 characters of contract text.");
      return;
    }

    const fileName = pastedTitle.trim() || "pasted-contract.txt";
    const file = new File([trimmed], fileName, { type: "text/plain" });
    await processFilesSequentially([file]);
  }, [pastedText, pastedTitle, processFilesSequentially]);

  const handleClearAll = useCallback(() => {
    setQueue([]);
    setSelectedId(null);
    setBannerError(null);
    setPastedText("");
    setShowEmailPreview(false);
    setEditingFindingId(null);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  }, []);

  const handleToggleIncludeInEmail = useCallback(
    (contractId: string, findingId: string) => {
      setQueue((prev) =>
        prev.map((item) => {
          if (item.id !== contractId || !item.data) return item;
          return {
            ...item,
            data: {
              ...item.data,
              findings: item.data.findings.map((f) =>
                f.id === findingId
                  ? { ...f, includeInEmail: !f.includeInEmail }
                  : f
              ),
            },
          };
        })
      );
    },
    []
  );

  const handleUpdateRedlineText = useCallback(
    (contractId: string, findingId: string, newText: string) => {
      setQueue((prev) =>
        prev.map((item) => {
          if (item.id !== contractId || !item.data) return item;
          return {
            ...item,
            data: {
              ...item.data,
              findings: item.data.findings.map((f) =>
                f.id === findingId ? { ...f, suggestedRedline: newText } : f
              ),
            },
          };
        })
      );
    },
    []
  );

  const flashCopied = (kind: "email" | "json" | "csv") => {
    setCopiedState(kind);
    window.setTimeout(() => setCopiedState(null), 2200);
  };

  const handleCopyRedlineEmail = useCallback(async () => {
    if (!selectedItem?.data) return;
    const draft = buildRedlineEmail(selectedItem.data);
    try {
      await navigator.clipboard.writeText(draft);
      flashCopied("email");
    } catch {
      setShowEmailPreview(true);
    }
  }, [selectedItem]);

  const handleExportCsv = useCallback(() => {
    if (completedItems.length === 0) return;
    const csv = buildRiskMatrixCsv(completedItems);
    triggerFileDownload(
      csv,
      `contract-risk-matrix-${new Date().toISOString().slice(0, 10)}.csv`,
      "text/csv;charset=utf-8;"
    );
    flashCopied("csv");
  }, [completedItems]);

  const handleCopyJson = useCallback(async () => {
    if (!selectedItem?.data) return;
    const json = JSON.stringify(
      {
        fileName: selectedItem.fileName,
        processingMs: selectedItem.processingMs,
        model: selectedItem.model,
        review: selectedItem.data,
      },
      null,
      2
    );
    try {
      await navigator.clipboard.writeText(json);
      flashCopied("json");
    } catch {
      triggerFileDownload(json, `${selectedItem.fileName}.json`, "application/json");
    }
  }, [selectedItem]);

  const handleDownloadReport = useCallback(() => {
    if (!selectedItem?.data) return;
    const md = buildMarkdownReport(selectedItem);
    const base = selectedItem.fileName.replace(/\.[^.]+$/, "");
    triggerFileDownload(md, `${base}-audit-report.md`, "text/markdown;charset=utf-8;");
  }, [selectedItem]);

  const filteredFindings = useMemo(() => {
    if (!selectedItem?.data) return [];
    if (severityFilter === "All") return selectedItem.data.findings;
    return selectedItem.data.findings.filter((f) => f.severity === severityFilter);
  }, [selectedItem, severityFilter]);

  const activeRedlineEmail = useMemo(
    () => (selectedItem?.data ? buildRedlineEmail(selectedItem.data) : ""),
    [selectedItem]
  );

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#090e1a] dark:text-slate-100">
      {/* Consistent Top Header Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-[#0b1120]/95 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-cyan-600 flex items-center justify-center shadow-lg shadow-emerald-500/20 shrink-0">
              <ShieldAlert className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white truncate">
                  Contract Red-Flag Reviewer
                </h1>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold tracking-wide bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 whitespace-nowrap">
                  learnforw
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                AI MSA &amp; NDA Audit · Server-Side Verbatim Quote Grounding
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label="Toggle color theme"
              className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-100 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handleClearAll}
              disabled={queue.length === 0 && !bannerError && !pastedText}
              data-testid="clear-all-btn"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium border border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-4 h-4" />
              Clear All
            </button>

            <button
              type="button"
              onClick={handleLoadDemoData}
              disabled={isRunningBatch}
              data-testid="load-demo-btn"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-500/20 disabled:opacity-60 disabled:cursor-not-allowed transition-all cursor-pointer whitespace-nowrap"
            >
              {isRunningBatch ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              {isRunningBatch ? "Reviewing Batch..." : "Load Demo Data"}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-6 py-6 space-y-6">
        {/* Honest Human-Readable Error Banner */}
        {bannerError && (
          <div
            role="alert"
            data-testid="error-banner"
            className="flex items-start justify-between gap-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3.5 text-sm text-rose-700 dark:text-rose-200"
          >
            <div className="flex items-start gap-3">
              <XCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-rose-800 dark:text-rose-100">
                  Review Guardrail Triggered
                </p>
                <p className="mt-0.5 text-rose-700 dark:text-rose-200/90">
                  {bannerError}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setBannerError(null)}
              className="text-xs font-semibold px-2.5 py-1 rounded-md bg-rose-500/20 hover:bg-rose-500/30 text-rose-800 dark:text-rose-100 cursor-pointer whitespace-nowrap"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Top 4 KPI Cards */}
        <section
          aria-label="Review metrics summary"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
        >
          <div
            data-testid="kpi-reviewed"
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 shadow-sm"
          >
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <span>Contracts Reviewed</span>
              <FileCheck2 className="w-4 h-4 text-cyan-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2.5">
              <span className="text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                {stats.doneCount}
                <span className="text-lg font-medium text-slate-400">
                  /{stats.totalContracts}
                </span>
              </span>
              {stats.totalMs > 0 && (
                <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 whitespace-nowrap">
                  {(stats.totalMs / 1000).toFixed(2)}s total
                </span>
              )}
            </div>
          </div>

          <div
            data-testid="kpi-risk-score"
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 shadow-sm"
          >
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <span>Average Risk Score</span>
              <Scale className="w-4 h-4 text-rose-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2.5">
              <span className="text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                {stats.doneCount > 0 ? stats.avgRisk : "—"}
                {stats.doneCount > 0 && (
                  <span className="text-base font-medium text-slate-400">/100</span>
                )}
              </span>
              {stats.doneCount > 0 && (
                <span className="text-xs font-semibold text-rose-500 dark:text-rose-400 whitespace-nowrap">
                  Deterministic Math
                </span>
              )}
            </div>
          </div>

          <div
            data-testid="kpi-red-flags"
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 shadow-sm"
          >
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <span>High-Risk Red Flags</span>
              <AlertTriangle className="w-4 h-4 text-rose-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2.5">
              <span className="text-3xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
                {stats.highFlags}
              </span>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                priority clauses to redline
              </span>
            </div>
          </div>

          <div
            data-testid="kpi-verified-quotes"
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-4 shadow-sm"
          >
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <span>Verified Verbatim Quotes</span>
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2.5">
              <span className="text-3xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {stats.totalQuotes > 0
                  ? `${stats.verifiedQuotes}/${stats.totalQuotes}`
                  : "—"}
              </span>
              <span className="text-xs font-medium text-emerald-600 dark:text-emerald-300/90 whitespace-nowrap">
                Zero hallucination check
              </span>
            </div>
          </div>
        </section>

        {/* Two-Column Main Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Upload / Paste + Sequential Queue */}
          <aside className="lg:col-span-4 space-y-5">
            {/* Input Card */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  Add Agreement
                </h2>
                <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800/90 p-0.5 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setInputMode("upload")}
                    className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                      inputMode === "upload"
                        ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                        : "text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    Upload File
                  </button>
                  <button
                    type="button"
                    onClick={() => setInputMode("paste")}
                    className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                      inputMode === "paste"
                        ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                        : "text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    Paste Text
                  </button>
                </div>
              </div>

              {inputMode === "upload" ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    const dropped = Array.from(e.dataTransfer.files);
                    void processFilesSequentially(dropped);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`rounded-xl border-2 border-dashed p-6 text-center transition-all cursor-pointer ${
                    isDragging
                      ? "border-emerald-400 bg-emerald-500/10"
                      : "border-slate-300 dark:border-slate-700 hover:border-emerald-500/60 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
                    data-testid="file-upload-input"
                    className="hidden"
                    onChange={(e) => {
                      const picked = Array.from(e.target.files ?? []);
                      void processFilesSequentially(picked);
                      e.target.value = "";
                    }}
                  />
                  <div className="w-11 h-11 rounded-xl bg-emerald-500/15 text-emerald-500 dark:text-emerald-400 flex items-center justify-center mx-auto mb-3">
                    <Upload className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    Drop MSA, NDA, or Vendor PDF here
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    PDF, TXT, or MD · Max {MAX_FILE_SIZE_LABEL} per file · 1 file/request
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <input
                    type="text"
                    value={pastedTitle}
                    onChange={(e) => setPastedTitle(e.target.value)}
                    placeholder="Agreement file name..."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <textarea
                    rows={5}
                    value={pastedText}
                    onChange={(e) => setPastedText(e.target.value)}
                    placeholder="Paste MSA, NDA, or order form text here..."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={handleAnalyzePastedText}
                    disabled={isRunningBatch}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 disabled:opacity-50 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    Review Pasted Contract
                  </button>
                </div>
              )}
            </div>

            {/* Sequential Processing Queue */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3.5">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  Review Queue
                </h2>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {queue.length} {queue.length === 1 ? "file" : "files"}
                </span>
              </div>

              {queue.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center">
                  <FileText className="w-7 h-7 text-slate-400 mx-auto mb-2" />
                  <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                    No contracts queued yet
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Click <strong>Load Demo Data</strong> in the top right to audit a sample MSA &amp; NDA live.
                  </p>
                </div>
              ) : (
                <ul className="space-y-2.5" data-testid="contract-queue-list">
                  {queue.map((item) => {
                    const isSelected = selectedItem?.id === item.id;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedId(item.id);
                            setSeverityFilter("All");
                          }}
                          data-testid={`queue-row-${item.fileName}`}
                          className={`w-full text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
                            isSelected
                              ? "border-emerald-500/70 bg-emerald-500/8 dark:bg-emerald-500/10 ring-1 ring-emerald-500/30"
                              : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                {item.fileName}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                {formatBytes(item.fileSize)}
                                {item.data ? ` · ${item.data.documentType}` : ""}
                                {item.processingMs
                                  ? ` · ${formatSeconds(item.processingMs)}`
                                  : ""}
                              </p>
                            </div>

                            {item.status === "processing" && (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 whitespace-nowrap shrink-0">
                                <Loader2 className="w-3 h-3 animate-spin" />
                                Reviewing...
                              </span>
                            )}
                            {item.status === "queued" && (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-500/15 text-slate-400 border border-slate-600/30 whitespace-nowrap shrink-0">
                                Queued
                              </span>
                            )}
                            {item.status === "completed" && item.data && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 whitespace-nowrap shrink-0">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Processed
                              </span>
                            )}
                            {item.status === "error" && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30 whitespace-nowrap shrink-0">
                                <XCircle className="w-3.5 h-3.5" />
                                Error
                              </span>
                            )}
                          </div>

                          {item.status === "completed" && item.data && (
                            <div className="mt-2.5 pt-2.5 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-md border font-semibold whitespace-nowrap ${getRiskLevelStyles(
                                  item.data.riskLevel
                                )}`}
                              >
                                Risk {item.data.riskScore}/100 · {item.data.riskLevel}
                              </span>
                              <span className="font-mono text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                                ✓ {item.data.verifiedQuoteCount}/{item.data.totalFindingsCount} verified
                              </span>
                            </div>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </aside>

          {/* Right Column: Detailed Clause Audit & Exports */}
          <section className="lg:col-span-8 space-y-5">
            {!selectedItem ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-12 text-center shadow-sm">
                <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center mx-auto mb-5">
                  <ShieldAlert className="w-8 h-8 text-emerald-400" />
                </div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  Spot Predatory Contract Clauses in Seconds
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 max-w-xl mx-auto mt-2.5 leading-relaxed">
                  Upload any vendor MSA, client agreement, or NDA — or click{" "}
                  <strong className="text-emerald-500">Load Demo Data</strong> to run a live
                  Gemini 3.5 Flash-Lite audit with server-side verbatim quote verification,
                  deterministic risk scoring, redline email drafts, and RFC 4180 CSV export.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-8 text-left max-w-2xl mx-auto">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-500">
                      1 · Grounded Quotes
                    </p>
                    <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                      Every AI quote is checked server-side against the source text to prevent hallucinations.
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-cyan-400">
                      2 · 4 MB Vercel Guard
                    </p>
                    <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                      1-file-per-request queue and per-IP rate guard keep free-tier deploys crash-free.
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-rose-400">
                      3 · Instant Redlines
                    </p>
                    <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                      Copy a negotiation-ready redline email or export an Excel-safe Risk Matrix CSV.
                    </p>
                  </div>
                </div>
              </div>
            ) : selectedItem.status === "processing" || selectedItem.status === "queued" ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-12 text-center shadow-sm">
                <Loader2 className="w-10 h-10 text-emerald-400 animate-spin mx-auto mb-4" />
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Auditing {selectedItem.fileName} with Gemini 3.5 Flash-Lite...
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
                  Extracting high-risk clauses, verifying verbatim quotes against source text, and drafting redlines.
                </p>
              </div>
            ) : selectedItem.status === "error" || !selectedItem.data ? (
              <div className="rounded-2xl border border-rose-500/35 bg-rose-500/8 p-8 text-center">
                <XCircle className="w-10 h-10 text-rose-400 mx-auto mb-3" />
                <h2 className="text-lg font-bold text-rose-200">
                  Could not review {selectedItem.fileName}
                </h2>
                <p className="text-sm text-rose-200/80 mt-2 max-w-lg mx-auto">
                  {selectedItem.error || "An unexpected error occurred."}
                </p>
              </div>
            ) : (
              <>
                {/* Selected Contract Summary + Exports Toolbar */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 shadow-sm space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {selectedItem.data.documentType}
                        </span>
                        <span
                          className={`text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-md border whitespace-nowrap ${getRiskLevelStyles(
                            selectedItem.data.riskLevel
                          )}`}
                        >
                          Risk Score: {selectedItem.data.riskScore}/100 ({selectedItem.data.riskLevel})
                        </span>
                        <span className="text-xs font-mono px-2.5 py-0.5 rounded-md bg-cyan-500/10 text-cyan-600 dark:text-cyan-300 border border-cyan-500/25 whitespace-nowrap">
                          Processed in {formatSeconds(selectedItem.processingMs)}
                        </span>
                      </div>
                      <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                        {selectedItem.data.documentTitle}
                      </h2>
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        Counterparty:{" "}
                        <strong className="text-slate-700 dark:text-slate-200">
                          {selectedItem.data.counterparty}
                        </strong>{" "}
                        · Law:{" "}
                        <span className="text-slate-700 dark:text-slate-300">
                          {selectedItem.data.governingLaw}
                        </span>{" "}
                        · Effective:{" "}
                        <span className="text-slate-700 dark:text-slate-300">
                          {selectedItem.data.effectiveDate}
                        </span>
                      </p>
                    </div>

                    {/* Practical Business Export Actions */}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyRedlineEmail}
                        data-testid="copy-email-btn"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {copiedState === "email" ? (
                          <Check className="w-4 h-4" />
                        ) : (
                          <Mail className="w-4 h-4" />
                        )}
                        {copiedState === "email" ? "Copied Email!" : "Copy Redline Email"}
                      </button>

                      <button
                        type="button"
                        onClick={handleExportCsv}
                        data-testid="export-csv-btn"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-semibold border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {copiedState === "csv" ? (
                          <Check className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <Download className="w-4 h-4" />
                        )}
                        {copiedState === "csv" ? "CSV Downloaded" : "Export CSV"}
                      </button>

                      <button
                        type="button"
                        onClick={handleCopyJson}
                        data-testid="copy-json-btn"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {copiedState === "json" ? (
                          <Check className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <FileCode2 className="w-4 h-4" />
                        )}
                        {copiedState === "json" ? "JSON Copied" : "Copy JSON"}
                      </button>

                      <button
                        type="button"
                        onClick={handleDownloadReport}
                        data-testid="download-report-btn"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <ClipboardCopy className="w-4 h-4" />
                        Report .md
                      </button>
                    </div>
                  </div>

                  {/* Executive Summary */}
                  <div className="rounded-xl bg-slate-100/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 px-4 py-3 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {selectedItem.data.executiveSummary}
                  </div>

                  {/* Toggle Redline Email Preview + Severity Filters */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(["All", "High", "Medium", "Low", "Safe"] as const).map(
                        (sev) => {
                          const count =
                            sev === "All"
                              ? selectedItem.data?.findings.length ?? 0
                              : selectedItem.data?.findings.filter(
                                  (f) => f.severity === sev
                                ).length ?? 0;
                          return (
                            <button
                              key={sev}
                              type="button"
                              onClick={() => setSeverityFilter(sev)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                severityFilter === sev
                                  ? "bg-slate-900 dark:bg-emerald-500 text-white dark:text-slate-950"
                                  : "bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
                              }`}
                            >
                              {sev} ({count})
                            </button>
                          );
                        }
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowEmailPreview((s) => !s)}
                      data-testid="toggle-email-preview-btn"
                      className="text-xs font-semibold text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer whitespace-nowrap"
                    >
                      {showEmailPreview
                        ? "Hide Redline Email Draft"
                        : "Preview Redline Email Draft"}
                    </button>
                  </div>

                  {showEmailPreview && (
                    <div
                      data-testid="redline-email-preview"
                      className="rounded-xl border border-cyan-500/30 bg-slate-950 p-4 font-mono text-xs text-slate-200 whitespace-pre-wrap leading-relaxed"
                    >
                      {activeRedlineEmail}
                    </div>
                  )}
                </div>

                {/* Clause Finding Cards */}
                <div className="space-y-4" data-testid="findings-list">
                  {filteredFindings.map((finding) => {
                    const isEditing = editingFindingId === finding.id;
                    return (
                      <article
                        key={finding.id}
                        data-testid={`finding-card-${finding.id}`}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-5 shadow-sm space-y-3.5"
                      >
                        {/* Header Row */}
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold uppercase tracking-wide border whitespace-nowrap ${getSeverityBadgeStyles(
                                finding.severity
                              )}`}
                            >
                              {finding.severity === "High"
                                ? "HIGH RISK"
                                : finding.severity.toUpperCase()}
                            </span>
                            <h3 className="text-base font-bold text-slate-900 dark:text-white">
                              {finding.clauseTitle}
                            </h3>
                            <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                              {finding.sectionRef}
                            </span>
                          </div>

                          <div className="flex items-center gap-2.5">
                            {/* Server-Side Verbatim Grounding Proof Badge */}
                            {finding.quoteVerified ? (
                              <span
                                data-testid={`verified-badge-${finding.id}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30 whitespace-nowrap"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                Verified Quote
                              </span>
                            ) : (
                              <span
                                data-testid={`paraphrase-badge-${finding.id}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30 whitespace-nowrap"
                              >
                                <AlertTriangle className="w-3.5 h-3.5" />
                                AI Paraphrase
                              </span>
                            )}

                            {finding.severity !== "Safe" && (
                              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer select-none whitespace-nowrap">
                                <input
                                  type="checkbox"
                                  checked={finding.includeInEmail}
                                  onChange={() =>
                                    handleToggleIncludeInEmail(
                                      selectedItem.id,
                                      finding.id
                                    )
                                  }
                                  className="rounded border-slate-600 accent-emerald-500 w-3.5 h-3.5"
                                />
                                In Email
                              </label>
                            )}
                          </div>
                        </div>

                        {/* Verbatim Quote Box */}
                        <blockquote className="rounded-xl border-l-4 border-cyan-500 bg-slate-100/90 dark:bg-slate-900/90 px-4 py-3 text-sm italic text-slate-800 dark:text-slate-200 leading-relaxed">
                          &ldquo;{finding.verbatimQuote}&rdquo;
                        </blockquote>

                        {/* Business Impact & Editable Redline */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3.5">
                            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                              Commercial Exposure ({finding.category})
                            </p>
                            <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                              {finding.whyItMatters}
                            </p>
                          </div>

                          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3.5">
                            <div className="flex items-center justify-between mb-1">
                              <p className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                                Suggested Redline Counter-Clause
                              </p>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingFindingId(isEditing ? null : finding.id)
                                }
                                className="text-xs font-semibold text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer"
                              >
                                {isEditing ? "Done" : "Edit"}
                              </button>
                            </div>
                            {isEditing ? (
                              <textarea
                                rows={3}
                                value={finding.suggestedRedline}
                                onChange={(e) =>
                                  handleUpdateRedlineText(
                                    selectedItem.id,
                                    finding.id,
                                    e.target.value
                                  )
                                }
                                className="w-full rounded-lg border border-emerald-500/40 bg-white dark:bg-slate-950 p-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                              />
                            ) : (
                              <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                                {finding.suggestedRedline}
                              </p>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        </div>
      </main>

      {/* Clean Subtle Legal Disclaimer Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800/80 bg-white/80 dark:bg-[#0b1120]/90 mt-auto">
        <div className="max-w-[1440px] mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <p data-testid="legal-disclaimer" className="font-medium text-slate-600 dark:text-slate-400">
            Not legal advice — for review assistance only. Always consult a qualified attorney before signing high-value agreements.
          </p>
          <p className="whitespace-nowrap">
            Built by <span className="font-semibold text-emerald-600 dark:text-emerald-400">learnforw</span> · Gemini 3.5 Flash-Lite · 4 MB max / file · 15 reviews/hr public demo guard
          </p>
        </div>
      </footer>
    </div>
  );
}
