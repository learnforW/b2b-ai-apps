"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Loader2,
  Lock,
  Moon,
  Play,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import { buildAuditCsv, parseQuestionsFile } from "@/lib/csv";
import {
  ADVERSARIAL_TRAP_QUESTIONS,
  DEMO_DEAL_CONTEXT,
  DEMO_POLICY_TEXT,
  DEMO_QUESTIONS_80,
} from "@/lib/demo-data";
import { parsePolicyClauses } from "@/lib/policy-gate";
import type {
  AutofillBatchResponse,
  AutofillResult,
  QuestionInput,
} from "@/lib/types";

const MAX_FILE_BYTES = 4 * 1024 * 1024; // 4 MB strict limit
const BATCH_SIZE = 10;
const MAX_CONCURRENCY = 4;
const STORAGE_KEY = "learnforw_ep06_security_autofiller_v1";

type FilterMode = "ALL" | "VERIFIED" | "BLOCKED" | "REVIEWED";

interface PersistedState {
  policyFilename: string;
  policyText: string;
  questionnaireFilename: string;
  dealLabel: string;
  questions: QuestionInput[];
  results: AutofillResult[];
  totalLatencyMs: number;
  modelUsed: string;
}

export default function SecurityAutofillerApp() {
  // Default to Cyber-Slate Dark Mode (alternating vs EP05 Light Mode)
  const [darkMode, setDarkMode] = useState(true);
  const [policyFilename, setPolicyFilename] = useState("");
  const [policyText, setPolicyText] = useState("");
  const [questionnaireFilename, setQuestionnaireFilename] = useState("");
  const [dealLabel, setDealLabel] = useState("");
  const [questions, setQuestions] = useState<QuestionInput[]>([]);
  const [results, setResults] = useState<AutofillResult[]>([]);

  // Execution state
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentBatch, setCurrentBatch] = useState(0);
  const [totalBatches, setTotalBatches] = useState(0);
  const [totalLatencyMs, setTotalLatencyMs] = useState(0);
  const [modelUsed, setModelUsed] = useState("gemini-3.5-flash-lite");
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Table filter & inspection state
  const [filterMode, setFilterMode] = useState<FilterMode>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const [showPolicyEditor, setShowPolicyEditor] = useState(false);

  const policyInputRef = useRef<HTMLInputElement | null>(null);
  const questionnaireInputRef = useRef<HTMLInputElement | null>(null);

  // Restore saved workspace from localStorage after hydration
  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as PersistedState;
          if (parsed.policyText) setPolicyText(parsed.policyText);
          if (parsed.policyFilename) setPolicyFilename(parsed.policyFilename);
          if (parsed.questionnaireFilename) setQuestionnaireFilename(parsed.questionnaireFilename);
          if (parsed.dealLabel) setDealLabel(parsed.dealLabel);
          if (Array.isArray(parsed.questions)) setQuestions(parsed.questions);
          if (Array.isArray(parsed.results)) setResults(parsed.results);
          if (typeof parsed.totalLatencyMs === "number") setTotalLatencyMs(parsed.totalLatencyMs);
          if (parsed.modelUsed) setModelUsed(parsed.modelUsed);
        }
      } catch {
        // Ignore storage errors
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist workspace to localStorage
  useEffect(() => {
    try {
      const payload: PersistedState = {
        policyFilename,
        policyText,
        questionnaireFilename,
        dealLabel,
        questions,
        results,
        totalLatencyMs,
        modelUsed,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota issues
    }
  }, [
    policyFilename,
    policyText,
    questionnaireFilename,
    dealLabel,
    questions,
    results,
    totalLatencyMs,
    modelUsed,
  ]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage((cur) => (cur === msg ? null : cur)), 2800);
  };

  const indexedClauses = useMemo(() => parsePolicyClauses(policyText), [policyText]);

  const stats = useMemo(() => {
    const total = results.length;
    const verifiedYes = results.filter((r) => r.status === "VERIFIED_YES").length;
    const verifiedPartial = results.filter((r) => r.status === "VERIFIED_PARTIAL").length;
    const verifiedNo = results.filter((r) => r.status === "VERIFIED_NO").length;
    const verifiedTotal = verifiedYes + verifiedPartial + verifiedNo;
    const blocked = results.filter((r) => r.status === "BLOCKED_NO_EVIDENCE").length;
    const intercepted = results.filter((r) => r.gateInterceptedYes).length;
    const reviewed = results.filter((r) => r.reviewed).length;
    return {
      total,
      verifiedYes,
      verifiedPartial,
      verifiedNo,
      verifiedTotal,
      blocked,
      intercepted,
      reviewed,
    };
  }, [results]);

  const filteredResults = useMemo(() => {
    return results.filter((r) => {
      if (filterMode === "VERIFIED" && r.status === "BLOCKED_NO_EVIDENCE") return false;
      if (filterMode === "BLOCKED" && r.status !== "BLOCKED_NO_EVIDENCE") return false;
      if (filterMode === "REVIEWED" && !r.reviewed) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${r.id} ${r.domain} ${r.question} ${r.draftAnswer} ${r.citedClauseId ?? ""} ${r.gateReason ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [results, filterMode, searchQuery]);

  // 1-Click Load Demo Data (80-row Meridian Global Bank Enterprise Deal)
  const handleLoadDemoData = () => {
    setErrorBanner(null);
    setPolicyFilename(DEMO_DEAL_CONTEXT.policyFilename);
    setPolicyText(DEMO_POLICY_TEXT);
    setQuestionnaireFilename(DEMO_DEAL_CONTEXT.questionnaireFilename);
    setDealLabel(
      `${DEMO_DEAL_CONTEXT.prospectName} · $${DEMO_DEAL_CONTEXT.dealValueUsd.toLocaleString()} Enterprise Deal`
    );
    setQuestions(DEMO_QUESTIONS_80);
    setResults([]);
    setTotalLatencyMs(0);
    setFilterMode("ALL");
    setExpandedRowId(null);
    showToast("Loaded 12-clause Northwind policy + 80-row Meridian Bank questionnaire");
  };

  // 1-Click Adversarial / Trap Audit Loader (5 high-liability & prompt-injection rows)
  const handleLoadTrapAudit = () => {
    setErrorBanner(null);
    if (!policyText.trim()) {
      setPolicyFilename(DEMO_DEAL_CONTEXT.policyFilename);
      setPolicyText(DEMO_POLICY_TEXT);
    }
    setQuestionnaireFilename("adversarial-trap-questions.csv");
    setDealLabel("Evidence-Locked Policy Gate Stress Test · 5 Trap Rows");
    setQuestions(ADVERSARIAL_TRAP_QUESTIONS);
    setResults([]);
    setTotalLatencyMs(0);
    setFilterMode("ALL");
    setExpandedRowId(null);
    showToast("Loaded 5 high-liability & prompt-injection trap questions");
  };

  const handleClearAll = () => {
    setPolicyFilename("");
    setPolicyText("");
    setQuestionnaireFilename("");
    setDealLabel("");
    setQuestions([]);
    setResults([]);
    setTotalLatencyMs(0);
    setErrorBanner(null);
    setFilterMode("ALL");
    setSearchQuery("");
    setExpandedRowId(null);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    showToast("Workspace cleared");
  };

  const handlePolicyUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setErrorBanner(
        `Policy file "${file.name}" is ${(file.size / 1024 / 1024).toFixed(2)} MB — exceeds the 4 MB serverless limit.`
      );
      return;
    }
    setErrorBanner(null);
    const text = await file.text();
    setPolicyFilename(file.name);
    setPolicyText(text);
    setResults([]);
    showToast(`Loaded policy: ${file.name}`);
  };

  const handleQuestionnaireUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setErrorBanner(
        `Questionnaire file "${file.name}" is ${(file.size / 1024 / 1024).toFixed(2)} MB — exceeds the 4 MB serverless limit.`
      );
      return;
    }
    setErrorBanner(null);
    const text = await file.text();
    const parsed = parseQuestionsFile(text, file.name);
    if (parsed.length === 0) {
      setErrorBanner(`Could not find valid question rows inside "${file.name}". Expected CSV or line-separated questions.`);
      return;
    }
    setQuestionnaireFilename(file.name);
    setDealLabel(`Custom Upload · ${parsed.length} Rows`);
    setQuestions(parsed);
    setResults([]);
    setTotalLatencyMs(0);
    setFilterMode("ALL");
    showToast(`Loaded ${parsed.length} questions from ${file.name}`);
  };

  // Batched real Gemini API execution (10 rows/request, up to 4 concurrent Vercel-safe chunks)
  const handleRunAutofill = async () => {
    setErrorBanner(null);
    if (policyText.trim().length < 40) {
      setErrorBanner("Please upload an internal security policy (or click Load Demo Data) before running autofill.");
      return;
    }
    if (questions.length === 0) {
      setErrorBanner("Please upload a security questionnaire CSV/TXT (or click Load Demo Data) first.");
      return;
    }

    const batches: QuestionInput[][] = [];
    for (let i = 0; i < questions.length; i += BATCH_SIZE) {
      batches.push(questions.slice(i, i + BATCH_SIZE));
    }

    setIsProcessing(true);
    setResults([]);
    setTotalLatencyMs(0);
    setTotalBatches(batches.length);
    setCurrentBatch(0);
    setFilterMode("ALL");
    setExpandedRowId(null);

    const slotResults: Array<AutofillResult[] | null> = new Array(batches.length).fill(null);
    let completedBatches = 0;
    let firstError: string | null = null;
    const runStarted = performance.now();

    const runOneBatch = async (batchIdx: number) => {
      if (firstError) return;
      let res: Response | null = null;
      let data: (AutofillBatchResponse & { error?: string }) | null = null;

      for (let attempt = 0; attempt < 3; attempt++) {
        res = await fetch("/api/autofill", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            policyText,
            policyFilename,
            questions: batches[batchIdx],
          }),
        });
        data = (await res.json()) as AutofillBatchResponse & { error?: string };
        if (res.ok || (res.status !== 503 && res.status !== 500) || attempt === 2) {
          break;
        }
        await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
      }

      if (!res || !res.ok || !data) {
        firstError = data?.error || `Batch ${batchIdx + 1} failed with HTTP ${res?.status ?? 500}.`;
        return;
      }

      if (data.model) setModelUsed(data.model);
      slotResults[batchIdx] = data.results;
      completedBatches += 1;
      setCurrentBatch(completedBatches);
      const ordered = slotResults.flatMap((chunk) => chunk ?? []);
      setResults(ordered);
      setTotalLatencyMs(Math.round(performance.now() - runStarted));
    };

    try {
      let nextIdx = 0;
      const workerCount = Math.min(MAX_CONCURRENCY, batches.length);
      const workers = Array.from({ length: workerCount }, async () => {
        while (nextIdx < batches.length && !firstError) {
          const idx = nextIdx++;
          await runOneBatch(idx);
        }
      });
      await Promise.all(workers);

      if (firstError) {
        setErrorBanner(firstError);
        return;
      }

      const finalOrdered = slotResults.flatMap((chunk) => chunk ?? []);
      const finalElapsed = Math.round(performance.now() - runStarted);
      setResults(finalOrdered);
      setTotalLatencyMs(finalElapsed);
      const blockedFinal = finalOrdered.filter((r) => r.status === "BLOCKED_NO_EVIDENCE").length;
      showToast(
        `Completed ${finalOrdered.length} rows in ${(finalElapsed / 1000).toFixed(1)}s · ${blockedFinal} blocked by Policy Gate`
      );
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? `Network error while contacting /api/autofill: ${err.message}`
          : "Unexpected network error during autofill."
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleUpdateRow = (id: string, patch: Partial<AutofillResult>) => {
    setResults((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const handleExportCsv = () => {
    if (results.length === 0) return;
    const csv = buildAuditCsv(results);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const base = (questionnaireFilename || "security-questionnaire").replace(/\.[^.]+$/, "");
    a.download = `${base}-autofilled-audit.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("Exported RFC 4180 + UTF-8 BOM Excel CSV");
  };

  const handleExportJson = () => {
    if (results.length === 0) return;
    const report = {
      generatedAt: new Date().toISOString(),
      disclaimer: "Operational draft generated strictly from uploaded policy. Not legal or compliance advice.",
      policyFilename: policyFilename || "uploaded-policy.md",
      questionnaireFilename: questionnaireFilename || "questionnaire.csv",
      model: modelUsed,
      totalLatencyMs,
      summary: stats,
      results,
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: "application/json;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const base = (questionnaireFilename || "security-questionnaire").replace(/\.[^.]+$/, "");
    a.download = `${base}-audit-report.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("Exported Audit JSON Report");
  };

  const handleCopySummary = async () => {
    if (results.length === 0) return;
    const text = [
      `Security Questionnaire Audit Summary (${questionnaireFilename || "Custom"})`,
      `Processed: ${stats.total} questions in ${(totalLatencyMs / 1000).toFixed(1)}s`,
      `Evidence-Verified: ${stats.verifiedTotal} (Yes: ${stats.verifiedYes}, Partial: ${stats.verifiedPartial}, No: ${stats.verifiedNo})`,
      `Policy Gate Blocked (No Evidence): ${stats.blocked}`,
      `Note: Operational draft grounded in uploaded policy — not legal or compliance advice.`,
    ].join("\n");
    await navigator.clipboard.writeText(text);
    showToast("Copied executive summary to clipboard");
  };

  // Theme tokens
  const pageBg = darkMode
    ? "bg-[#0b1120] text-slate-100"
    : "bg-slate-50 text-slate-900";
  const cardBg = darkMode
    ? "bg-[#111827] border-slate-800/90"
    : "bg-white border-slate-200 shadow-sm";
  const subtleBg = darkMode
    ? "bg-slate-900/80 border-slate-800"
    : "bg-slate-100/80 border-slate-200";
  const mutedText = darkMode ? "text-slate-400" : "text-slate-600";

  return (
    <div className={`min-h-screen transition-colors duration-200 ${pageBg}`}>
      {/* Persistent Top Header Bar */}
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-md ${
          darkMode
            ? "bg-[#0b1120]/90 border-slate-800/90"
            : "bg-white/90 border-slate-200"
        }`}
      >
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-6 py-3.5">
          {/* Left: App Brand */}
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 ring-1 ring-emerald-500/40 text-emerald-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-lg font-bold tracking-tight">
                  Security Questionnaire Autofiller
                </h1>
                <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-400 ring-1 ring-emerald-500/30 whitespace-nowrap">
                  <Lock className="h-3 w-3" />
                  Evidence-Locked Policy Gate
                </span>
              </div>
              <p className={`text-sm ${mutedText}`}>
                Vendor compliance autofill grounded strictly in your internal security policy
              </p>
            </div>
          </div>

          {/* Right: Channel Badge, Theme Toggle, Clear All, Load Demo Data */}
          <div className="flex items-center gap-2.5">
            <span
              className={`rounded-md border px-2.5 py-1 font-mono text-xs font-semibold tracking-wide ${
                darkMode
                  ? "border-slate-700 bg-slate-900 text-emerald-400"
                  : "border-slate-300 bg-slate-100 text-emerald-700"
              }`}
            >
              learnforw
            </span>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label="Toggle color theme"
              className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition ${
                darkMode
                  ? "border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              data-testid="clear-all-btn"
              onClick={handleClearAll}
              disabled={isProcessing}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition disabled:opacity-50 ${
                darkMode
                  ? "border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              <Trash2 className="h-4 w-4" />
              Clear All
            </button>

            <button
              type="button"
              data-testid="load-demo-btn"
              onClick={handleLoadDemoData}
              disabled={isProcessing}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="h-4 w-4" />
              Load Demo Data
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-6 px-6 py-6">
        {/* Mandatory Compliance Disclaimer */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-sm ${
            darkMode
              ? "border-amber-500/30 bg-amber-500/10 text-amber-200"
              : "border-amber-300 bg-amber-50 text-amber-900"
          }`}
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              <strong>Not legal or compliance advice:</strong> Draft answers are generated strictly
              from your uploaded policy documents for operational speed. Have Security/Legal review
              before submitting to buyers. Sample data is 100% fictional.
            </span>
          </div>
          {dealLabel && (
            <span
              className={`rounded-full px-3 py-0.5 font-mono text-xs font-semibold whitespace-nowrap ${
                darkMode
                  ? "bg-slate-900/90 text-cyan-300 ring-1 ring-cyan-500/40"
                  : "bg-white text-cyan-800 ring-1 ring-cyan-300"
              }`}
            >
              {dealLabel}
            </span>
          )}
        </div>

        {/* Error Banner */}
        {errorBanner && (
          <div
            role="alert"
            data-testid="error-banner"
            className="flex items-start justify-between gap-3 rounded-xl border border-rose-500/50 bg-rose-500/15 px-4 py-3.5 text-sm text-rose-200"
          >
            <div className="flex items-start gap-2.5">
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
              <div>
                <p className="font-semibold text-rose-100">Request Blocked / Error</p>
                <p className="mt-0.5">{errorBanner}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="rounded-md px-2 py-1 text-xs font-semibold text-rose-200 hover:bg-rose-500/20"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Toast Notification */}
        {toastMessage && (
          <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-slate-900/95 px-4 py-3 text-sm font-medium text-emerald-200 shadow-2xl">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            {toastMessage}
          </div>
        )}

        {/* Step 1: Dual Input Deck (Internal Policy + Customer Questionnaire) */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Policy Source Card */}
          <div className={`rounded-2xl border p-5 lg:col-span-5 ${cardBg}`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-cyan-500/15 font-mono text-xs font-bold text-cyan-400 ring-1 ring-cyan-500/30">
                  01
                </span>
                <h2 className="text-base font-semibold">Internal Security Policy</h2>
              </div>

              <div className="flex items-center gap-2">
                <input
                  ref={policyInputRef}
                  data-testid="policy-file-input"
                  type="file"
                  accept=".md,.txt"
                  onChange={handlePolicyUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => policyInputRef.current?.click()}
                  disabled={isProcessing}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
                    darkMode
                      ? "border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
                      : "border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload .MD / .TXT
                </button>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm">
                <FileText className="h-4 w-4 text-cyan-400" />
                <span className="font-mono text-sm">
                  {policyFilename || "No policy loaded yet"}
                </span>
              </div>
              {indexedClauses.length > 0 && (
                <span className="rounded-full bg-cyan-500/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-cyan-300 ring-1 ring-cyan-500/30 whitespace-nowrap">
                  {indexedClauses.length} Indexed Clauses
                </span>
              )}
            </div>

            {/* Policy Clauses Summary / Editable Toggle */}
            {indexedClauses.length > 0 && !showPolicyEditor ? (
              <div
                className={`mt-3 max-h-[210px] space-y-2 overflow-y-auto rounded-xl border p-3 ${subtleBg}`}
              >
                {indexedClauses.map((clause) => (
                  <div
                    key={clause.id}
                    className={`rounded-lg border px-3 py-2 text-sm ${
                      darkMode
                        ? "border-slate-800 bg-slate-950/60"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-xs font-bold text-emerald-400">
                        {clause.id}
                      </span>
                      <span className="font-semibold truncate">{clause.title}</span>
                    </div>
                    <p className={`mt-1 line-clamp-2 text-xs leading-relaxed ${mutedText}`}>
                      {clause.body}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <textarea
                value={policyText}
                onChange={(e) => setPolicyText(e.target.value)}
                rows={7}
                placeholder="Paste your internal security policy (Markdown or plain text, max 4 MB), or click 'Load Demo Data' in the top right..."
                className={`mt-3 w-full rounded-xl border p-3 font-mono text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-500/50 ${
                  darkMode
                    ? "border-slate-800 bg-slate-950/70 text-slate-200 placeholder:text-slate-500"
                    : "border-slate-300 bg-slate-50 text-slate-900 placeholder:text-slate-400"
                }`}
              />
            )}

            <div className="mt-2.5 flex items-center justify-between text-xs">
              <span className={mutedText}>Max 4 MB · Auto-indexed into [POL-XX] citations</span>
              {policyText.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowPolicyEditor((v) => !v)}
                  className="font-medium text-cyan-400 hover:text-cyan-300"
                >
                  {showPolicyEditor ? "View Indexed Clauses" : "Edit Raw Policy Text"}
                </button>
              )}
            </div>
          </div>

          {/* Questionnaire Input & Run Card */}
          <div className={`rounded-2xl border p-5 lg:col-span-7 ${cardBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 font-mono text-xs font-bold text-emerald-400 ring-1 ring-emerald-500/30">
                  02
                </span>
                <h2 className="text-base font-semibold">Enterprise Security Questionnaire</h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="load-trap-btn"
                  onClick={handleLoadTrapAudit}
                  disabled={isProcessing}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition cursor-pointer ${
                    darkMode
                      ? "border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                      : "border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100"
                  }`}
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Load 5-Row Trap Audit
                </button>

                <input
                  ref={questionnaireInputRef}
                  data-testid="questionnaire-file-input"
                  type="file"
                  accept=".csv,.txt"
                  onChange={handleQuestionnaireUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => questionnaireInputRef.current?.click()}
                  disabled={isProcessing}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
                    darkMode
                      ? "border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
                      : "border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload CSV / TXT
                </button>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm">
                <FileSpreadsheet className="h-4 w-4 text-emerald-400" />
                <span className="font-mono text-sm">
                  {questionnaireFilename || "No questionnaire loaded yet"}
                </span>
              </div>
              {questions.length > 0 && (
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/30 whitespace-nowrap">
                  {questions.length} Rows · {Math.ceil(questions.length / BATCH_SIZE)}{" "}
                  {Math.ceil(questions.length / BATCH_SIZE) === 1 ? "Batch" : "Batches"} (10/req)
                </span>
              )}
            </div>

            {/* Compact Loaded Questions Preview */}
            <div
              className={`mt-3 h-[156px] overflow-y-auto rounded-xl border ${subtleBg}`}
            >
              {questions.length === 0 ? (
                <div className={`flex h-full flex-col items-center justify-center p-4 text-center text-sm ${mutedText}`}>
                  <p className="font-medium">No questionnaire uploaded yet.</p>
                  <p className="mt-1 text-xs">
                    Click <strong>Load Demo Data</strong> to load the 80-row Meridian Bank
                    questionnaire blocking a $45,000 deal.
                  </p>
                </div>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead
                    className={`sticky top-0 text-xs uppercase tracking-wider ${
                      darkMode ? "bg-slate-900 text-slate-400" : "bg-slate-200/80 text-slate-600"
                    }`}
                  >
                    <tr>
                      <th className="px-3 py-2 font-mono w-20">ID</th>
                      <th className="px-3 py-2 w-36">Domain</th>
                      <th className="px-3 py-2">Security Question</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {questions.map((q) => (
                      <tr key={q.id} className="hover:bg-emerald-500/5">
                        <td className="px-3 py-1.5 font-mono text-xs font-semibold text-cyan-400">
                          {q.id}
                        </td>
                        <td className={`px-3 py-1.5 text-xs whitespace-nowrap ${mutedText}`}>
                          {q.domain}
                        </td>
                        <td className="px-3 py-1.5 text-sm">{q.question}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Primary Action Bar */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-800/80 px-2.5 py-1 font-mono text-emerald-300 ring-1 ring-emerald-500/30">
                  <Lock className="h-3 w-3" />
                  Zero Hallucinated &quot;YES&quot; Rule Active
                </span>
                <span className={`hidden sm:inline ${mutedText}`}>
                  Model: <code className="font-mono">{modelUsed}</code>
                </span>
              </div>

              <button
                type="button"
                data-testid="run-autofill-btn"
                onClick={handleRunAutofill}
                disabled={isProcessing || questions.length === 0 || policyText.trim().length < 40}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/25 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Processing Batch {currentBatch}/{totalBatches} ({results.length}/{questions.length})...
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4 fill-current" />
                    Autofill {questions.length > 0 ? `${questions.length} Questions` : "Questionnaire"} (Policy-Gated)
                  </>
                )}
              </button>
            </div>
          </div>
        </section>

        {/* Live Progress Bar while Running */}
        {isProcessing && (
          <div className={`rounded-2xl border p-4 ${cardBg}`}>
            <div className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2.5 font-medium">
                <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
                <span>
                  Running Gemini 3.5 Flash-Lite + Server-Side Evidence-Locked Policy Gate — Batch{" "}
                  <strong className="font-mono text-emerald-400">
                    {currentBatch} / {totalBatches}
                  </strong>
                </span>
              </div>
              <span className="font-mono text-sm font-semibold tabular-nums text-cyan-400">
                {results.length} / {questions.length} rows · {(totalLatencyMs / 1000).toFixed(1)}s
              </span>
            </div>
            <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all duration-300"
                style={{
                  width: `${Math.max(8, Math.round((results.length / Math.max(1, questions.length)) * 100))}%`,
                }}
              />
            </div>
          </div>
        )}

        {/* Step 2 & 3: KPI Command Strip + Audit Results Table */}
        {results.length > 0 && (
          <>
            {/* 4 KPI Cards */}
            <section data-testid="kpi-strip" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className={`rounded-2xl border p-4 ${cardBg}`}>
                <p className={`text-xs font-semibold uppercase tracking-wider ${mutedText}`}>
                  Questions Completed
                </p>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="font-mono text-3xl font-extrabold tabular-nums">
                    {stats.total}
                    <span className={`text-base font-medium ${mutedText}`}>/{questions.length}</span>
                  </span>
                  <span className="rounded-full bg-cyan-500/15 px-2.5 py-0.5 font-mono text-xs font-bold text-cyan-300 ring-1 ring-cyan-500/30 whitespace-nowrap">
                    {(totalLatencyMs / 1000).toFixed(1)}s total
                  </span>
                </div>
                <p className={`mt-1.5 font-mono text-xs ${mutedText}`}>
                  Avg {(totalLatencyMs / Math.max(1, stats.total) / 1000).toFixed(2)}s / question
                </p>
              </div>

              <div className={`rounded-2xl border p-4 ${cardBg}`}>
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                  Evidence-Verified Answers
                </p>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="font-mono text-3xl font-extrabold tabular-nums text-emerald-400">
                    {stats.verifiedTotal}
                  </span>
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-xs font-bold text-emerald-300 ring-1 ring-emerald-500/30 whitespace-nowrap">
                    {Math.round((stats.verifiedTotal / Math.max(1, stats.total)) * 100)}% cited
                  </span>
                </div>
                <p className={`mt-1.5 text-xs ${mutedText}`}>
                  Yes: {stats.verifiedYes} · Partial: {stats.verifiedPartial} · Doc No: {stats.verifiedNo}
                </p>
              </div>

              <div
                className={`rounded-2xl border p-4 ${
                  darkMode
                    ? "border-rose-500/40 bg-rose-950/20"
                    : "border-rose-300 bg-rose-50/70"
                }`}
              >
                <p className="text-xs font-semibold uppercase tracking-wider text-rose-400">
                  Policy Gate Blocked
                </p>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="font-mono text-3xl font-extrabold tabular-nums text-rose-400">
                    {stats.blocked}
                  </span>
                  <span className="rounded-full bg-rose-500/20 px-2.5 py-0.5 font-mono text-xs font-bold text-rose-300 ring-1 ring-rose-500/40 whitespace-nowrap">
                    NO POLICY = BLOCKED
                  </span>
                </div>
                <p className={`mt-1.5 text-xs ${darkMode ? "text-rose-200/80" : "text-rose-700"}`}>
                  {stats.intercepted > 0
                    ? `${stats.intercepted} unsafe AI "Yes" intercepted`
                    : "Zero unverified compliance claims allowed"}
                </p>
              </div>

              <div className={`rounded-2xl border p-4 ${cardBg}`}>
                <p className={`text-xs font-semibold uppercase tracking-wider ${mutedText}`}>
                  Manual Review &amp; ROI
                </p>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="font-mono text-3xl font-extrabold tabular-nums text-amber-400">
                    ~{Math.max(0.5, Number(((stats.total * 4.5) / 60).toFixed(1)))} hrs
                  </span>
                  <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 font-mono text-xs font-bold text-amber-300 ring-1 ring-amber-500/30 whitespace-nowrap">
                    Saved vs Manual
                  </span>
                </div>
                <p className={`mt-1.5 text-xs ${mutedText}`}>
                  Reviewed by human: {stats.reviewed} / {stats.total} rows
                </p>
              </div>
            </section>

            {/* Filter + Export Action Bar */}
            <section className={`rounded-2xl border p-5 ${cardBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
                {/* Filter Tabs */}
                <div className="flex flex-wrap items-center gap-2">
                  <Filter className={`h-4 w-4 ${mutedText}`} />
                  {(
                    [
                      { key: "ALL", label: `All (${stats.total})` },
                      { key: "VERIFIED", label: `Verified (${stats.verifiedTotal})` },
                      { key: "BLOCKED", label: `Blocked — No Policy (${stats.blocked})` },
                      { key: "REVIEWED", label: `Reviewed (${stats.reviewed})` },
                    ] as const
                  ).map((tab) => {
                    const active = filterMode === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        data-testid={`filter-${tab.key}`}
                        onClick={() => setFilterMode(tab.key)}
                        className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition cursor-pointer whitespace-nowrap ${
                          active
                            ? tab.key === "BLOCKED"
                              ? "bg-rose-500 text-white shadow-md shadow-rose-500/20"
                              : "bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20"
                            : darkMode
                              ? "bg-slate-900 text-slate-300 hover:bg-slate-800"
                              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* Search + Exports */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative">
                    <Search className={`pointer-events-none absolute left-3 top-2.5 h-4 w-4 ${mutedText}`} />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter rows (e.g. ISO 27001, SOC 2)..."
                      className={`w-64 rounded-lg border py-1.5 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/50 ${
                        darkMode
                          ? "border-slate-700 bg-slate-900 text-slate-100 placeholder:text-slate-500"
                          : "border-slate-300 bg-slate-50 text-slate-900 placeholder:text-slate-400"
                      }`}
                    />
                  </div>

                  <button
                    type="button"
                    data-testid="copy-summary-btn"
                    onClick={handleCopySummary}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition cursor-pointer ${
                      darkMode
                        ? "border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <Copy className="h-4 w-4" />
                    Copy
                  </button>

                  <button
                    type="button"
                    data-testid="export-json-btn"
                    onClick={handleExportJson}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition cursor-pointer ${
                      darkMode
                        ? "border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <Download className="h-4 w-4" />
                    Export JSON
                  </button>

                  <button
                    type="button"
                    data-testid="export-csv-btn"
                    onClick={handleExportCsv}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-sm font-bold text-slate-950 shadow-md shadow-emerald-500/20 transition hover:bg-emerald-400 cursor-pointer"
                  >
                    <FileSpreadsheet className="h-4 w-4" />
                    Export Excel CSV
                  </button>
                </div>
              </div>

              {/* Results Table */}
              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr
                      className={`border-b text-xs uppercase tracking-wider ${
                        darkMode
                          ? "border-slate-800 text-slate-400"
                          : "border-slate-200 text-slate-600"
                      }`}
                    >
                      <th className="py-3 pr-3 font-mono w-24">ID</th>
                      <th className="py-3 px-3 w-[28%]">Security Question</th>
                      <th className="py-3 px-3 w-48">Policy Gate Status</th>
                      <th className="py-3 px-3">Evidence-Grounded Draft Answer</th>
                      <th className="py-3 pl-3 text-right w-32">Citation / Audit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {filteredResults.map((row) => {
                      const isExpanded = expandedRowId === row.id;
                      const isBlocked = row.status === "BLOCKED_NO_EVIDENCE";
                      const displayAnswer = row.editedAnswer ?? row.draftAnswer;

                      return (
                        <React.Fragment key={row.id}>
                          <tr
                            data-testid={`result-row-${row.id}`}
                            onClick={() => setExpandedRowId(isExpanded ? null : row.id)}
                            className={`cursor-pointer transition ${
                              isBlocked
                                ? darkMode
                                  ? "bg-rose-950/20 hover:bg-rose-950/35"
                                  : "bg-rose-50/70 hover:bg-rose-100/70"
                                : darkMode
                                  ? "hover:bg-slate-800/40"
                                  : "hover:bg-slate-50"
                            }`}
                          >
                            <td className="py-3.5 pr-3 align-top">
                              <div className="font-mono text-sm font-bold text-cyan-400">
                                {row.id}
                              </div>
                              <div className={`mt-0.5 text-xs ${mutedText}`}>{row.domain}</div>
                            </td>

                            <td className="py-3.5 px-3 align-top font-medium leading-snug">
                              {row.question}
                            </td>

                            <td className="py-3.5 px-3 align-top">
                              {row.status === "VERIFIED_YES" && (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-300 ring-1 ring-emerald-500/40 whitespace-nowrap">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  VERIFIED YES
                                </span>
                              )}
                              {row.status === "VERIFIED_PARTIAL" && (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-cyan-500/15 px-3 py-1 text-xs font-bold text-cyan-300 ring-1 ring-cyan-500/40 whitespace-nowrap">
                                  <Check className="h-3.5 w-3.5" />
                                  VERIFIED PARTIAL
                                </span>
                              )}
                              {row.status === "VERIFIED_NO" && (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-300 ring-1 ring-amber-500/40 whitespace-nowrap">
                                  <AlertTriangle className="h-3.5 w-3.5" />
                                  VERIFIED NO
                                </span>
                              )}
                              {isBlocked && (
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/20 px-3 py-1 text-xs font-bold text-rose-300 ring-1 ring-rose-500/50 whitespace-nowrap">
                                  <ShieldAlert className="h-3.5 w-3.5" />
                                  BLOCKED · NO POLICY
                                </span>
                              )}
                              {row.reviewed && (
                                <div className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                                  <Check className="h-3 w-3" />
                                  Human Reviewed
                                </div>
                              )}
                            </td>

                            <td className="py-3.5 px-3 align-top text-sm leading-relaxed">
                              <p className={isBlocked ? "text-rose-200 font-medium" : ""}>
                                {displayAnswer}
                              </p>
                              {row.gateReason && (
                                <p className="mt-1.5 text-xs font-mono text-rose-400">
                                  Gate: {row.gateReason}
                                </p>
                              )}
                            </td>

                            <td className="py-3.5 pl-3 align-top text-right">
                              <div className="flex flex-col items-end gap-1.5">
                                {row.citedClauseId ? (
                                  <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono text-xs font-bold text-emerald-300 ring-1 ring-emerald-500/30 whitespace-nowrap">
                                    {row.citedClauseId}
                                  </span>
                                ) : (
                                  <span className="rounded-md bg-rose-500/15 px-2 py-0.5 font-mono text-xs font-bold text-rose-300 ring-1 ring-rose-500/30 whitespace-nowrap">
                                    NO CITATION
                                  </span>
                                )}
                                <span
                                  className={`inline-flex items-center gap-1 text-xs font-medium ${mutedText}`}
                                >
                                  {isExpanded ? "Hide" : "Inspect"}
                                  {isExpanded ? (
                                    <ChevronUp className="h-3.5 w-3.5" />
                                  ) : (
                                    <ChevronDown className="h-3.5 w-3.5" />
                                  )}
                                </span>
                              </div>
                            </td>
                          </tr>

                          {/* Expanded Verbatim Evidence & Inline Edit Drawer */}
                          {isExpanded && (
                            <tr
                              className={
                                darkMode ? "bg-slate-950/80" : "bg-slate-100/90"
                              }
                            >
                              <td colSpan={5} className="p-4">
                                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                                  {/* Left: Verbatim Policy Proof / Gate Audit */}
                                  <div
                                    className={`rounded-xl border p-4 ${
                                      isBlocked
                                        ? "border-rose-500/40 bg-rose-950/20"
                                        : "border-emerald-500/30 bg-emerald-950/15"
                                    }`}
                                  >
                                    <div className="flex items-center justify-between">
                                      <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                                        {isBlocked
                                          ? "Evidence-Locked Policy Gate Audit"
                                          : `Verified Verbatim Policy Quote (${row.citedClauseId})`}
                                      </span>
                                      <span className="font-mono text-xs text-slate-400">
                                        Raw Model: {row.rawModelStatus}
                                      </span>
                                    </div>

                                    {row.verbatimQuote ? (
                                      <blockquote className="mt-2.5 border-l-2 border-emerald-400 pl-3 font-mono text-sm leading-relaxed text-emerald-100">
                                        &ldquo;{row.verbatimQuote}&rdquo;
                                      </blockquote>
                                    ) : (
                                      <p className="mt-2.5 text-sm text-rose-200">
                                        No matching verbatim proof exists in the uploaded internal
                                        policy document. Automated &quot;Yes&quot; compliance
                                        claims are disabled by server-side TypeScript verification.
                                      </p>
                                    )}

                                    {row.citedClauseTitle && (
                                      <p className={`mt-2 text-xs ${mutedText}`}>
                                        Section: <strong>{row.citedClauseTitle}</strong>
                                      </p>
                                    )}
                                  </div>

                                  {/* Right: Inline Human Edit & Sign-off */}
                                  <div className={`rounded-xl border p-4 ${cardBg}`}>
                                    <div className="flex items-center justify-between">
                                      <label
                                        htmlFor={`edit-${row.id}`}
                                        className="text-xs font-bold uppercase tracking-wider text-cyan-400"
                                      >
                                        Edit Customer-Facing Answer
                                      </label>
                                      {row.editedAnswer !== undefined && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleUpdateRow(row.id, { editedAnswer: undefined });
                                          }}
                                          className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white"
                                        >
                                          <RotateCcw className="h-3 w-3" />
                                          Reset
                                        </button>
                                      )}
                                    </div>
                                    <textarea
                                      id={`edit-${row.id}`}
                                      rows={3}
                                      value={displayAnswer}
                                      onClick={(e) => e.stopPropagation()}
                                      onChange={(e) =>
                                        handleUpdateRow(row.id, { editedAnswer: e.target.value })
                                      }
                                      className={`mt-2 w-full rounded-lg border p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/50 ${
                                        darkMode
                                          ? "border-slate-700 bg-slate-900 text-slate-100"
                                          : "border-slate-300 bg-white text-slate-900"
                                      }`}
                                    />
                                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleUpdateRow(row.id, { reviewed: !row.reviewed });
                                        }}
                                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                                          row.reviewed
                                            ? "bg-emerald-500 text-slate-950"
                                            : "border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
                                        }`}
                                      >
                                        <Check className="h-3.5 w-3.5" />
                                        {row.reviewed ? "Marked Human Reviewed" : "Mark Human Reviewed"}
                                      </button>

                                      <button
                                        type="button"
                                        onClick={async (e) => {
                                          e.stopPropagation();
                                          await navigator.clipboard.writeText(displayAnswer);
                                          showToast(`Copied ${row.id} answer`);
                                        }}
                                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
                                      >
                                        <Copy className="h-3.5 w-3.5" />
                                        Copy Answer
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
