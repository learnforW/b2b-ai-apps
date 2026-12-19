"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  FileCheck2,
  FileText,
  Filter,
  Loader2,
  Moon,
  Scale,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Users,
  XCircle,
} from "lucide-react";
import { buildShortlistCsv, triggerFileDownload } from "@/lib/export-utils";
import { compareCandidates } from "@/lib/scoring";
import {
  ALLOWED_MIME_TYPES,
  DEFAULT_JOB_TITLE,
  DEFAULT_RUBRIC,
  MAX_FILE_SIZE_BYTES,
  MAX_FILE_SIZE_LABEL,
  type MatchStatus,
  type RubricCriterion,
  type ScreenApiErrorResponse,
  type ScreenApiSuccessResponse,
  type ScreenedCandidateRecord,
  type ShortlistTier,
} from "@/types/screener";

const STORAGE_KEY = "learnforw_ep03_resume_screener_v1";

const DEMO_RESUMES = [
  {
    url: "/demo-resumes/maya-chen-resume.pdf",
    fileName: "maya-chen-resume.pdf",
  },
  {
    url: "/demo-resumes/derek-patel-resume.pdf",
    fileName: "derek-patel-resume.pdf",
  },
  {
    url: "/demo-resumes/jordan-brooks-resume.pdf",
    fileName: "jordan-brooks-resume.pdf",
  },
] as const;

type TierFilter = "All" | ShortlistTier;

function formatLatency(ms?: number): string {
  if (!ms || !Number.isFinite(ms)) return "—";
  return `${(ms / 1000).toFixed(2)}s`;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getTierStyles(tier: ShortlistTier): string {
  if (tier === "Shortlist") {
    return "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";
  }
  if (tier === "Review") {
    return "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300";
  }
  return "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300";
}

function getMatchBadgeStyles(status: MatchStatus): string {
  if (status === "Strong") {
    return "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";
  }
  if (status === "Partial") {
    return "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300";
  }
  return "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300";
}

function getScoreBarColor(score: number): string {
  if (score >= 75) return "bg-emerald-500";
  if (score >= 50) return "bg-amber-400";
  return "bg-rose-500";
}

export default function ResumeScreenerApp() {
  const [darkMode, setDarkMode] = useState(true);
  const [jobTitle, setJobTitle] = useState(DEFAULT_JOB_TITLE);
  const [rubric, setRubric] = useState<RubricCriterion[]>(DEFAULT_RUBRIC);
  const [editingRubric, setEditingRubric] = useState(false);

  const [records, setRecords] = useState<ScreenedCandidateRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tierFilter, setTierFilter] = useState<TierFilter>("All");

  const [isScreening, setIsScreening] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);
  const [exportedCsv, setExportedCsv] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const hasHydratedRef = useRef(false);

  // Hydrate saved shortlist from localStorage after mount (SSR-safe)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as {
            jobTitle?: string;
            rubric?: RubricCriterion[];
            records?: ScreenedCandidateRecord[];
          };
          if (parsed.jobTitle) setJobTitle(parsed.jobTitle);
          if (Array.isArray(parsed.rubric) && parsed.rubric.length > 0) {
            setRubric(parsed.rubric);
          }
          if (Array.isArray(parsed.records) && parsed.records.length > 0) {
            setRecords(parsed.records);
            const firstDone = parsed.records.find((r) => r.status === "done");
            if (firstDone) setSelectedId(firstDone.id);
          }
        }
      } catch {
        // Ignore corrupt local storage
      } finally {
        hasHydratedRef.current = true;
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  // Persist completed records
  useEffect(() => {
    if (!hasHydratedRef.current) return;
    try {
      const doneOnly = records.filter((r) => r.status === "done");
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ jobTitle, rubric, records: doneOnly })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [jobTitle, rubric, records]);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add("dark");
    else root.classList.remove("dark");
  }, [darkMode]);

  const totalRubricWeight = useMemo(
    () => rubric.reduce((sum, c) => sum + c.weight, 0),
    [rubric]
  );

  // Deterministic ranked shortlist
  const rankedRecords = useMemo(() => {
    return records
      .filter((r) => r.status === "done" && r.result)
      .sort((a, b) => compareCandidates(a.result!, b.result!));
  }, [records]);

  const filteredRanked = useMemo(() => {
    if (tierFilter === "All") return rankedRecords;
    return rankedRecords.filter((r) => r.result?.tier === tierFilter);
  }, [rankedRecords, tierFilter]);

  const selectedRecord = useMemo(() => {
    if (!selectedId) return rankedRecords[0] ?? null;
    return (
      rankedRecords.find((r) => r.id === selectedId) ?? rankedRecords[0] ?? null
    );
  }, [rankedRecords, selectedId]);

  // Real KPI summary calculations
  const kpis = useMemo(() => {
    const totalScreened = rankedRecords.length;
    const shortlisted = rankedRecords.filter(
      (r) => r.result?.tier === "Shortlist"
    ).length;
    const totalMs = rankedRecords.reduce(
      (sum, r) => sum + (r.meta?.processingMs ?? 0),
      0
    );
    const avgMs = totalScreened > 0 ? totalMs / totalScreened : 0;
    const verifiedQuotes = rankedRecords.reduce(
      (sum, r) => sum + (r.result?.verifiedEvidenceCount ?? 0),
      0
    );
    const totalQuotes = rankedRecords.reduce(
      (sum, r) => sum + (r.result?.evidencedCriteriaCount ?? 0),
      0
    );
    return {
      totalScreened,
      shortlisted,
      totalMs,
      avgMs,
      verifiedQuotes,
      totalQuotes,
    };
  }, [rankedRecords]);

  // Sequential 1-file-per-request upload queue (Vercel 4.5 MB safe)
  const processFilesSequentially = useCallback(
    async (files: File[], replaceExisting = false) => {
      setErrorBanner(null);

      const validFiles: File[] = [];
      const rejectionMessages: string[] = [];

      for (const file of files) {
        if (file.size === 0) {
          rejectionMessages.push(`"${file.name}" is empty (0 bytes).`);
          continue;
        }
        if (file.size > MAX_FILE_SIZE_BYTES) {
          rejectionMessages.push(
            `"${file.name}" is ${formatFileSize(file.size)}, exceeding the ${MAX_FILE_SIZE_LABEL} per-file Vercel serverless limit.`
          );
          continue;
        }
        const lower = file.name.toLowerCase();
        const mimeOk =
          (ALLOWED_MIME_TYPES as readonly string[]).includes(file.type) ||
          lower.endsWith(".pdf") ||
          lower.endsWith(".txt") ||
          lower.endsWith(".md");
        if (!mimeOk) {
          rejectionMessages.push(
            `"${file.name}" has an unsupported file type (${file.type || "unknown"}). Upload PDF, TXT, or Markdown resumes.`
          );
          continue;
        }
        validFiles.push(file);
      }

      if (rejectionMessages.length > 0) {
        setErrorBanner(rejectionMessages.join(" "));
      }

      if (validFiles.length === 0) return;

      const queuedBatch: ScreenedCandidateRecord[] = validFiles.map(
        (file, idx) => ({
          id: `cand-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
          fileName: file.name,
          fileSizeBytes: file.size,
          status: "queued",
          screenedAt: new Date().toISOString(),
        })
      );

      setRecords((prev) =>
        replaceExisting ? queuedBatch : [...queuedBatch, ...prev]
      );
      setIsScreening(true);

      let firstCompletedId: string | null = null;

      for (let i = 0; i < validFiles.length; i++) {
        const file = validFiles[i];
        const rec = queuedBatch[i];

        setRecords((prev) =>
          prev.map((item) =>
            item.id === rec.id ? { ...item, status: "processing" } : item
          )
        );

        try {
          const formData = new FormData();
          formData.append("file", file);
          formData.append("jobTitle", jobTitle);
          formData.append("rubric", JSON.stringify(rubric));

          const response = await fetch("/api/screen", {
            method: "POST",
            body: formData,
          });

          const payload = (await response.json()) as
            | ScreenApiSuccessResponse
            | ScreenApiErrorResponse;

          if (!response.ok || "error" in payload) {
            const errMsg =
              "error" in payload
                ? payload.error
                : `Screening failed with status ${response.status}.`;
            setErrorBanner(errMsg);
            setRecords((prev) =>
              prev.map((item) =>
                item.id === rec.id
                  ? { ...item, status: "error", errorMessage: errMsg }
                  : item
              )
            );
            continue;
          }

          if (!firstCompletedId) {
            firstCompletedId = rec.id;
            setSelectedId(rec.id);
          }

          setRecords((prev) =>
            prev.map((item) =>
              item.id === rec.id
                ? {
                    ...item,
                    status: "done",
                    result: payload.data,
                    meta: payload.meta,
                    screenedAt: new Date().toISOString(),
                  }
                : item
            )
          );
        } catch (err: unknown) {
          const msg =
            err instanceof Error
              ? err.message
              : "Network error communicating with /api/screen.";
          setErrorBanner(msg);
          setRecords((prev) =>
            prev.map((item) =>
              item.id === rec.id
                ? { ...item, status: "error", errorMessage: msg }
                : item
            )
          );
        }
      }

      setIsScreening(false);
    },
    [jobTitle, rubric]
  );

  const handleLoadDemoData = useCallback(async () => {
    if (isScreening) return;
    setErrorBanner(null);
    setTierFilter("All");
    setJobTitle(DEFAULT_JOB_TITLE);
    setRubric(DEFAULT_RUBRIC);

    try {
      const files: File[] = [];
      for (const demo of DEMO_RESUMES) {
        const res = await fetch(demo.url);
        if (!res.ok) {
          throw new Error(`Could not load demo resume "${demo.fileName}".`);
        }
        const blob = await res.blob();
        files.push(new File([blob], demo.fileName, { type: "application/pdf" }));
      }
      await processFilesSequentially(files, true);
    } catch (err: unknown) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : "Failed to fetch sample demo resumes."
      );
    }
  }, [isScreening, processFilesSequentially]);

  const handleClearAll = useCallback(() => {
    if (isScreening) return;
    setRecords([]);
    setSelectedId(null);
    setTierFilter("All");
    setErrorBanner(null);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  }, [isScreening]);

  const handleFileSelection = useCallback(
    (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0) return;
      void processFilesSequentially(Array.from(fileList), false);
    },
    [processFilesSequentially]
  );

  const handleExportCsv = useCallback(() => {
    if (rankedRecords.length === 0) return;
    const csv = buildShortlistCsv(rankedRecords, jobTitle);
    const slug = jobTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 36);
    triggerFileDownload(
      csv,
      `candidate-shortlist-${slug || "rubric"}.csv`,
      "text/csv;charset=utf-8;"
    );
    setExportedCsv(true);
    setTimeout(() => setExportedCsv(false), 2200);
  }, [rankedRecords, jobTitle]);

  const handleCopyJson = useCallback(async () => {
    if (rankedRecords.length === 0) return;
    const payload = {
      jobTitle,
      rubric,
      shortlist: rankedRecords.map((r, i) => ({
        rank: i + 1,
        fileName: r.fileName,
        processingMs: r.meta?.processingMs ?? null,
        ...r.result,
      })),
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2000);
    } catch {
      setErrorBanner("Clipboard access denied by browser.");
    }
  }, [rankedRecords, jobTitle, rubric]);

  const updateCriterionWeight = (id: string, nextWeight: number) => {
    const safeWeight = Math.max(5, Math.min(60, Math.round(nextWeight || 5)));
    setRubric((prev) =>
      prev.map((c) => (c.id === id ? { ...c, weight: safeWeight } : c))
    );
  };

  const toggleCriterionRequired = (id: string) => {
    setRubric((prev) =>
      prev.map((c) => (c.id === id ? { ...c, required: !c.required } : c))
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0b1120] dark:text-slate-100">
      {/* Header Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur dark:border-slate-800/90 dark:bg-[#0b1120]/90">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white sm:text-xl">
                  AI Resume &amp; Candidate Shortlist Screener
                </h1>
                <span className="hidden rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 md:inline-flex">
                  Deterministic Rubric Math
                </span>
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Verbatim evidence extraction via Gemini 3.5 Flash-Lite · Zero LLM score drift
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-semibold tracking-wide text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              learnforw
            </span>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label="Toggle color theme"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={handleClearAll}
              disabled={isScreening || records.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Trash2 className="h-4 w-4" />
              <span className="hidden sm:inline">Clear All</span>
            </button>

            <button
              type="button"
              data-testid="load-demo-btn"
              onClick={handleLoadDemoData}
              disabled={isScreening}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-emerald-950/30 transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isScreening ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              <span>{isScreening ? "Screening Batch..." : "Load Demo Data"}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-6 py-6">
        {/* KPI Strip */}
        <section className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/75">
            <div className="flex items-center justify-between text-sm font-medium text-slate-500 dark:text-slate-400">
              <span>Candidates Screened</span>
              <Users className="h-4 w-4 text-cyan-500" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span
                data-testid="kpi-screened"
                className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white"
              >
                {kpis.totalScreened}
              </span>
              <span className="text-sm text-slate-500 dark:text-slate-400">
                {records.length > kpis.totalScreened
                  ? `of ${records.length} queued`
                  : "1 file / request"}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/75">
            <div className="flex items-center justify-between text-sm font-medium text-slate-500 dark:text-slate-400">
              <span>Shortlisted (≥ 75 pts)</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span
                data-testid="kpi-shortlisted"
                className="font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400"
              >
                {kpis.shortlisted}
              </span>
              <span className="text-sm text-slate-500 dark:text-slate-400">
                {kpis.totalScreened > 0
                  ? `${Math.round((kpis.shortlisted / kpis.totalScreened) * 100)}% pass rate`
                  : "Must-Have gated"}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/75">
            <div className="flex items-center justify-between text-sm font-medium text-slate-500 dark:text-slate-400">
              <span>Avg Screen Latency</span>
              <Sparkles className="h-4 w-4 text-cyan-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span
                data-testid="kpi-avg-latency"
                className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white"
              >
                {kpis.totalScreened > 0 ? formatLatency(kpis.avgMs) : "—"}
              </span>
              <span className="text-sm text-slate-500 dark:text-slate-400">
                {kpis.totalScreened > 0
                  ? `Total ${formatLatency(kpis.totalMs)}`
                  : "Gemini 3.5 Flash-Lite"}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/75">
            <div className="flex items-center justify-between text-sm font-medium text-slate-500 dark:text-slate-400">
              <span>Verified Evidence</span>
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span
                data-testid="kpi-verified"
                className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white"
              >
                {kpis.totalQuotes > 0
                  ? `${kpis.verifiedQuotes}/${kpis.totalQuotes}`
                  : "—"}
              </span>
              <span className="text-sm text-slate-500 dark:text-slate-400">
                Quotes matched in PDF
              </span>
            </div>
          </div>
        </section>

        {/* Error Banner */}
        {errorBanner && (
          <div
            role="alert"
            data-testid="error-banner"
            className="mb-6 flex items-start justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3.5 text-sm text-rose-700 dark:text-rose-200"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-500" />
              <div>
                <p className="font-semibold text-rose-800 dark:text-rose-100">
                  Upload / Screening Validation Notice
                </p>
                <p className="mt-0.5 text-sm leading-relaxed">{errorBanner}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="rounded-md px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-500/20 dark:text-rose-300"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Main 2-Column Workspace */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Weighted Rubric + Upload Queue */}
          <div className="flex flex-col gap-6 lg:col-span-5">
            {/* Weighted Job Rubric Card */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/75">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    1. Role &amp; Weighted Scoring Rubric
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                    TypeScript calculates points deterministically (Strong 100%, Partial 50%, Missing 0%).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingRubric((v) => !v)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  {editingRubric ? "Done" : "Edit Weights"}
                </button>
              </div>

              <div className="mt-4">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Target Role
                </label>
                <input
                  type="text"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  disabled={isScreening}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950/70 dark:text-white"
                />
              </div>

              <div className="mt-3.5 space-y-2">
                {rubric.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2 dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                          {item.label}
                        </span>
                        {item.required && (
                          <span className="shrink-0 rounded-md border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 text-[11px] font-semibold text-cyan-700 dark:text-cyan-300">
                            Must-Have
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                        {item.description}
                      </p>
                    </div>

                    {editingRubric ? (
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleCriterionRequired(item.id)}
                          className={`rounded-md px-2 py-1 text-xs font-semibold ${
                            item.required
                              ? "bg-cyan-500/20 text-cyan-300"
                              : "bg-slate-800 text-slate-400"
                          }`}
                        >
                          {item.required ? "Req" : "Opt"}
                        </button>
                        <input
                          type="number"
                          min={5}
                          max={60}
                          step={5}
                          value={item.weight}
                          onChange={(e) =>
                            updateCriterionWeight(item.id, Number(e.target.value))
                          }
                          className="w-16 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-right font-mono text-sm font-bold text-emerald-400"
                        />
                      </div>
                    ) : (
                      <span className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-sm font-bold tabular-nums text-emerald-600 dark:border-slate-700 dark:bg-slate-900 dark:text-emerald-400">
                        {item.weight} pts
                      </span>
                    )}
                  </div>
                ))}
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-3 text-xs font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <span>Normalized automatically to 0–100 scale</span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                  Total Weight: {totalRubricWeight} pts
                </span>
              </div>
            </section>

            {/* Upload Resume Dropzone & Sequential Queue */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/75">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  2. Upload Candidate Resumes
                </h2>
                <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  ≤ {MAX_FILE_SIZE_LABEL} · 1 file / req
                </span>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  handleFileSelection(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`mt-3 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-5 py-5 text-center transition ${
                  isDragging
                    ? "border-emerald-400 bg-emerald-500/10"
                    : "border-slate-300 bg-slate-50 hover:border-emerald-500/60 hover:bg-slate-100/70 dark:border-slate-700 dark:bg-slate-950/50 dark:hover:border-emerald-500/60 dark:hover:bg-slate-900/80"
                }`}
              >
                <input
                  ref={fileInputRef}
                  data-testid="resume-file-input"
                  type="file"
                  multiple
                  accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
                  className="hidden"
                  onChange={(e) => {
                    handleFileSelection(e.target.files);
                    e.target.value = "";
                  }}
                />
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
                  <Upload className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                  Drop PDF, TXT, or Markdown resumes here
                </p>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Sequential batch queue prevents Vercel 413 payload errors
                </p>
              </div>

              {/* Processing Queue Status */}
              {records.length > 0 && (
                <div className="mt-4 space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Batch Processing Queue
                  </p>
                  {records.map((rec) => (
                    <div
                      key={rec.id}
                      data-testid={`queue-row-${rec.fileName}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm dark:border-slate-800 dark:bg-slate-950/60"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-slate-800 dark:text-slate-100">
                            {rec.fileName}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {formatFileSize(rec.fileSizeBytes)}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {rec.status === "queued" && (
                          <span className="rounded-full border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-300">
                            Queued
                          </span>
                        )}
                        {rec.status === "processing" && (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 text-xs font-semibold text-cyan-300">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Screening...
                          </span>
                        )}
                        {rec.status === "done" && rec.result && (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                            <Check className="h-3.5 w-3.5" />
                            {rec.result.totalScore}/100 · {formatLatency(rec.meta?.processingMs)}
                          </span>
                        )}
                        {rec.status === "error" && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-xs font-semibold text-rose-400">
                            <XCircle className="h-3.5 w-3.5" />
                            Failed
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Right Column: Ranked Shortlist + Evidence Scorecard */}
          <div className="flex flex-col gap-6 lg:col-span-7">
            {/* Ranked Candidate Shortlist Table */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/75">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    3. Ranked Candidate Shortlist
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                    Click any candidate to audit verbatim PDF evidence and deterministic math.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="copy-json-btn"
                    onClick={handleCopyJson}
                    disabled={rankedRecords.length === 0}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    {copiedJson ? (
                      <ClipboardCheck className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                    <span>{copiedJson ? "Copied JSON" : "Copy JSON"}</span>
                  </button>

                  <button
                    type="button"
                    data-testid="export-csv-btn"
                    onClick={handleExportCsv}
                    disabled={rankedRecords.length === 0}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {exportedCsv ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <Download className="h-4 w-4" />
                    )}
                    <span>{exportedCsv ? "CSV Exported" : "Export CSV"}</span>
                  </button>
                </div>
              </div>

              {/* Tier Filter Pills */}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Filter className="mr-1 h-4 w-4 text-slate-400" />
                {(["All", "Shortlist", "Review", "Pass"] as TierFilter[]).map(
                  (tier) => {
                    const count =
                      tier === "All"
                        ? rankedRecords.length
                        : rankedRecords.filter((r) => r.result?.tier === tier)
                            .length;
                    const active = tierFilter === tier;
                    return (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => setTierFilter(tier)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                          active
                            ? "bg-emerald-600 text-white"
                            : "border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-300 dark:hover:bg-slate-800"
                        }`}
                      >
                        {tier} ({count})
                      </button>
                    );
                  }
                )}
              </div>

              {/* Leaderboard Table */}
              {rankedRecords.length === 0 ? (
                <div className="mt-5 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-12 text-center dark:border-slate-800 dark:bg-slate-950/40">
                  <FileCheck2 className="h-10 w-10 text-slate-400 dark:text-slate-600" />
                  <p className="mt-3 text-base font-semibold text-slate-800 dark:text-slate-200">
                    No candidates screened yet
                  </p>
                  <p className="mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
                    Click <strong className="text-emerald-400">Load Demo Data</strong> in the top right to screen 3 fictional US engineering resumes through Gemini 3.5 Flash-Lite, or drag your own PDFs.
                  </p>
                </div>
              ) : (
                <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/80 dark:text-slate-400">
                        <th className="px-4 py-3">Rank</th>
                        <th className="px-4 py-3">Candidate</th>
                        <th className="px-4 py-3">Score</th>
                        <th className="px-4 py-3">Tier</th>
                        <th className="px-4 py-3">Evidence</th>
                        <th className="px-4 py-3 text-right">Speed</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {filteredRanked.map((rec, idx) => {
                        const res = rec.result!;
                        const isSelected = selectedRecord?.id === rec.id;
                        return (
                          <tr
                            key={rec.id}
                            data-testid={`shortlist-row-${idx + 1}`}
                            onClick={() => setSelectedId(rec.id)}
                            className={`cursor-pointer transition ${
                              isSelected
                                ? "bg-emerald-500/10 dark:bg-emerald-500/12"
                                : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                            }`}
                          >
                            <td className="px-4 py-3.5 font-mono text-sm font-bold text-slate-500 dark:text-slate-400">
                              #{idx + 1}
                            </td>
                            <td className="px-4 py-3.5">
                              <p className="font-semibold text-slate-900 dark:text-white">
                                {res.candidateName}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {res.currentTitle} · {res.yearsExperience} yrs
                              </p>
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex items-center gap-2.5">
                                <span className="w-12 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                                  {res.totalScore}/100
                                </span>
                                <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                                  <div
                                    className={`h-full rounded-full ${getScoreBarColor(
                                      res.totalScore
                                    )}`}
                                    style={{ width: `${res.totalScore}%` }}
                                  />
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3.5">
                              <span
                                className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getTierStyles(
                                  res.tier
                                )}`}
                              >
                                {res.tier}
                              </span>
                            </td>
                            <td className="px-4 py-3.5">
                              <span className="inline-flex items-center gap-1 whitespace-nowrap font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                                <ShieldCheck className="h-3.5 w-3.5" />
                                {res.verifiedEvidenceCount}/{res.evidencedCriteriaCount} Verified
                              </span>
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                              {formatLatency(rec.meta?.processingMs)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Detailed Evidence & Deterministic Math Scorecard */}
            {selectedRecord?.result && (
              <section
                data-testid="evidence-scorecard"
                className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/75"
              >
                <div className="flex flex-col items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800 sm:flex-row">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                        {selectedRecord.result.candidateName}
                      </h3>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getTierStyles(
                          selectedRecord.result.tier
                        )}`}
                      >
                        {selectedRecord.result.tier}
                      </span>
                      <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {selectedRecord.result.location} · {selectedRecord.result.email}
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {selectedRecord.result.executiveSummary}
                    </p>
                  </div>

                  <div className="shrink-0 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-right">
                    <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                      Deterministic Score
                    </p>
                    <p className="font-mono text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {selectedRecord.result.totalScore}
                      <span className="text-sm font-semibold text-slate-400">/100</span>
                    </p>
                  </div>
                </div>

                {/* Formula Audit Strip */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-500/25 bg-cyan-500/5 px-3.5 py-2.5 font-mono text-xs text-cyan-800 dark:text-cyan-200">
                  <span>
                    Formula:{" "}
                    {selectedRecord.result.criteriaResults
                      .map((c) => `${c.pointsEarned}`)
                      .join(" + ")}{" "}
                    = {selectedRecord.result.totalScore} / 100 pts
                  </span>
                  <span className="font-semibold text-cyan-700 dark:text-cyan-300">
                    Computed in Server TypeScript · Zero LLM Arithmetic
                  </span>
                </div>

                {selectedRecord.result.missingMustHaves.length > 0 && (
                  <div className="mt-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-sm text-amber-800 dark:text-amber-200">
                    <strong>Must-Have Gate Notice:</strong> Missing required criterion:{" "}
                    {selectedRecord.result.missingMustHaves.join(", ")}
                  </div>
                )}

                {/* Per-Criterion Evidence Breakdown */}
                <div className="mt-4 space-y-3">
                  {selectedRecord.result.criteriaResults.map((crit) => (
                    <div
                      key={crit.criterionId}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            {crit.label}
                          </span>
                          {crit.required && (
                            <span className="rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 text-[11px] font-semibold text-cyan-700 dark:text-cyan-300">
                              Must-Have
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getMatchBadgeStyles(
                              crit.matchStatus
                            )}`}
                          >
                            {crit.matchStatus}
                          </span>
                          <span className="font-mono text-sm font-bold tabular-nums text-slate-800 dark:text-slate-200">
                            +{crit.pointsEarned} / {crit.weight}
                          </span>
                        </div>
                      </div>

                      <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                        {crit.rationale}
                      </p>

                      {crit.verbatimEvidence && (
                        <div className="mt-2.5 rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900/90">
                          <div className="mb-1 flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              Verbatim Resume Evidence
                            </span>
                            {crit.quoteVerified ? (
                              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                                <ShieldCheck className="h-3 w-3" />
                                Verified Quote ({crit.matchMethod})
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                                AI Paraphrase
                              </span>
                            )}
                          </div>
                          <p className="font-mono text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                            &ldquo;{crit.verbatimEvidence}&rdquo;
                          </p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Suggested Follow-Up Interview Questions */}
                {selectedRecord.result.interviewQuestions.length > 0 && (
                  <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Suggested Skills-Focused Interview Questions
                    </h4>
                    <ul className="mt-2 space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                      {selectedRecord.result.interviewQuestions.map((q, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="font-mono text-xs font-bold text-emerald-500">
                            Q{i + 1}.
                          </span>
                          <span>{q}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      </main>

      {/* Fairness & Privacy Footer */}
      <footer className="mt-8 border-t border-slate-200/80 py-5 dark:border-slate-800/80">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-6 text-xs text-slate-500 dark:text-slate-400">
          <p>
            For screening assistance only — not automated hiring decisions. Evaluates strictly on role skills and job requirements.
          </p>
          <p className="font-medium">
            Built with Next.js + Gemini 3.5 Flash-Lite · <span className="text-emerald-500">learnforw</span>
          </p>
        </div>
      </footer>
    </div>
  );
}
