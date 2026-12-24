"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  FileText,
  Globe,
  Loader2,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Sun,
  Upload,
  XCircle,
} from "lucide-react";
import {
  buildGeoCsv,
  buildGeoMarkdownReport,
  GeoAuditResponse,
} from "@/lib/geo-engine";
import { DEMO_AFTER_TEXT, DEMO_BEFORE_TEXT } from "@/lib/demo-samples";

const MAX_FILE_BYTES = 4 * 1024 * 1024;

export default function GeoAuditorPage() {
  const [isDark, setIsDark] = useState(false);
  const [demoMode, setDemoMode] = useState<"before" | "after">("before");
  const [targetUrl, setTargetUrl] = useState("https://northstar-freight.example");
  const [content, setContent] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GeoAuditResponse | null>(null);
  const [activeAssetTab, setActiveAssetTab] = useState<"jsonLd" | "llmsTxt">("jsonLd");
  const [copiedState, setCopiedState] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [isDark]);

  const showCopied = (key: string) => {
    setCopiedState(key);
    setTimeout(() => setCopiedState(null), 1800);
  };

  const handleLoadDemo = (variant: "before" | "after" = demoMode) => {
    setError(null);
    setSelectedFile(null);
    setDemoMode(variant);
    setTargetUrl("https://northstar-freight.example");
    setContent(variant === "before" ? DEMO_BEFORE_TEXT : DEMO_AFTER_TEXT);
  };

  const handleClearAll = () => {
    setContent("");
    setSelectedFile(null);
    setTargetUrl("");
    setResult(null);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_FILE_BYTES) {
      setError(
        `File "${file.name}" is ${(file.size / (1024 * 1024)).toFixed(2)} MB — exceeds the 4 MB serverless upload limit.`
      );
      e.target.value = "";
      return;
    }

    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".md") && !lower.endsWith(".txt") && !lower.endsWith(".html")) {
      setError("Unsupported file format. Please upload a .md, .txt, or .html file.");
      e.target.value = "";
      return;
    }

    setSelectedFile(file);
    const text = await file.text();
    setContent(text);
  };

  const handleRunAudit = async () => {
    setError(null);
    if (!selectedFile && content.trim().length < 40) {
      setError(
        "Please paste at least 40 characters of landing page copy (or click Load Demo Data) before running an audit."
      );
      return;
    }

    setLoading(true);
    try {
      let res: Response;
      if (selectedFile) {
        const formData = new FormData();
        formData.append("file", selectedFile);
        formData.append("targetUrl", targetUrl);
        res = await fetch("/api/audit", { method: "POST", body: formData });
      } else {
        res = await fetch("/api/audit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content, targetUrl }),
        });
      }

      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || `Audit failed with HTTP ${res.status}.`);
        return;
      }

      setResult(data as GeoAuditResponse);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Network error while calling /api/audit."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopyJson = async () => {
    if (!result) return;
    await navigator.clipboard.writeText(JSON.stringify(result, null, 2));
    showCopied("json");
  };

  const handleExportCsv = () => {
    if (!result) return;
    const csv = buildGeoCsv(result);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${result.brandName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-geo-audit.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadReport = () => {
    if (!result) return;
    const md = buildGeoMarkdownReport(result);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${result.brandName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-geo-report.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyAsset = async () => {
    if (!result) return;
    const value =
      activeAssetTab === "jsonLd"
        ? result.generatedAssets.jsonLd
        : result.generatedAssets.llmsTxt;
    await navigator.clipboard.writeText(value);
    showCopied(activeAssetTab);
  };

  const scoreColor = (score: number) => {
    if (score >= 75) return "text-emerald-600 dark:text-emerald-400";
    if (score >= 50) return "text-amber-600 dark:text-amber-400";
    return "text-rose-600 dark:text-rose-400";
  };

  const statusBadge = (status: "strong" | "weak" | "missing") => {
    if (status === "strong") {
      return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800";
    }
    if (status === "weak") {
      return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800";
    }
    return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800";
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Consistent Header Bar */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
              <Globe className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                GEO Visibility Auditor
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                AI-Search Citability &amp; Evidence-Locked Scoring
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold tracking-wide text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              learnforw
            </span>

            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              aria-label="Toggle color theme"
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RotateCcw className="h-4 w-4" />
              Clear All
            </button>

            <button
              type="button"
              onClick={() => handleLoadDemo(demoMode)}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
            >
              <Sparkles className="h-4 w-4" />
              Load Demo Data
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-6">
        {error && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-200"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
            <div className="flex-1">
              <p className="font-semibold">Audit Request Blocked</p>
              <p className="mt-0.5 text-rose-700 dark:text-rose-300">{error}</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Page Input */}
          <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                1. B2B Page Input
              </h2>
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => handleLoadDemo("before")}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                    demoMode === "before"
                      ? "bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                  }`}
                >
                  Sample: Before
                </button>
                <button
                  type="button"
                  onClick={() => handleLoadDemo("after")}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                    demoMode === "after"
                      ? "bg-white text-blue-600 shadow-xs dark:bg-slate-700 dark:text-blue-400"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                  }`}
                >
                  Sample: GEO Ready
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="target-url"
                className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Brand URL (Optional Context)
              </label>
              <input
                id="target-url"
                type="text"
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                placeholder="https://your-b2b-site.example"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="flex flex-1 flex-col">
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="page-copy"
                  className="text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Landing Page Markdown / HTML / Copy
                </label>
                <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                  {content.trim() ? `${content.trim().split(/\s+/).length} words` : "0 words"}
                </span>
              </div>
              <textarea
                id="page-copy"
                value={content}
                onChange={(e) => {
                  setSelectedFile(null);
                  setContent(e.target.value);
                }}
                rows={12}
                placeholder="Paste your B2B homepage, pricing page, or FAQ Markdown/HTML here — or click Load Demo Data..."
                className="w-full flex-1 rounded-xl border border-slate-200 bg-slate-50 p-3.5 font-mono text-sm leading-relaxed text-slate-800 outline-none transition focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2.5 dark:border-slate-700 dark:bg-slate-800/60">
              <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                <Upload className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <span className="truncate max-w-[220px]">
                  {selectedFile ? selectedFile.name : "Upload .md, .txt, or .html (max 4 MB)"}
                </span>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".md,.txt,.html"
                onChange={handleFileChange}
                className="hidden"
                id="geo-file-upload"
              />
              <label
                htmlFor="geo-file-upload"
                className="cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-700 dark:text-slate-200"
              >
                Choose File
              </label>
            </div>

            <button
              type="button"
              onClick={handleRunAudit}
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-base font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Running Evidence-Locked GEO Audit...
                </>
              ) : (
                <>
                  <ShieldCheck className="h-5 w-5" />
                  Run GEO Visibility Audit
                </>
              )}
            </button>
          </section>

          {/* Right Column: Audit Results */}
          <section className="flex flex-col gap-5 lg:col-span-7">
            {!result ? (
              <div className="flex h-full min-h-[480px] flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                  <ShieldCheck className="h-7 w-7" />
                </div>
                <h3 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
                  Ready for Deterministic GEO Audit
                </h3>
                <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  Click <strong className="text-slate-900 dark:text-white">Load Demo Data</strong>{" "}
                  above and run the audit to see how ChatGPT, Perplexity, and Gemini evaluate your
                  page — with every quote verified verbatim against your source text.
                </p>
              </div>
            ) : (
              <>
                {/* Top KPI Strip */}
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      GEO Score
                    </p>
                    <p className={`mt-1 text-3xl font-extrabold tabular-nums ${scoreColor(result.geoScore)}`}>
                      {result.geoScore}
                      <span className="text-base font-semibold text-slate-400">/100</span>
                    </p>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Grade
                    </p>
                    <p className={`mt-1 text-3xl font-extrabold ${scoreColor(result.geoScore)}`}>
                      {result.grade}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Verified Quotes
                    </p>
                    <p className="mt-1 text-3xl font-extrabold text-slate-900 tabular-nums dark:text-white">
                      {result.hallucinationChecks.verifiedQuotes}
                      <span className="text-base font-semibold text-slate-400">
                        /{result.hallucinationChecks.totalClaims}
                      </span>
                    </p>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Processed In
                    </p>
                    <p className="mt-1 text-3xl font-extrabold text-blue-600 tabular-nums dark:text-blue-400">
                      {(result.latencyMs / 1000).toFixed(2)}s
                    </p>
                  </div>
                </div>

                {/* Export Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-200">
                    <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <span>{result.brandName}</span>
                    <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                      · {result.model}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyJson}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <Copy className="h-4 w-4" />
                      {copiedState === "json" ? "Copied JSON" : "Copy JSON"}
                    </button>
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <Download className="h-4 w-4" />
                      Export CSV
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadReport}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
                    >
                      <FileText className="h-4 w-4" />
                      Download Report
                    </button>
                  </div>
                </div>

                {/* 5-Pillar Evidence-Locked Breakdown */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    5-Pillar Evidence-Locked Breakdown
                  </h3>
                  <div className="mt-4 space-y-3">
                    {result.pillars.map((pillar) => (
                      <div
                        key={pillar.id}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/50"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span className="text-sm font-bold text-slate-900 dark:text-white">
                              {pillar.label}
                            </span>
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${statusBadge(
                                pillar.status
                              )}`}
                            >
                              {pillar.score}/{pillar.maxScore}
                            </span>
                          </div>

                          {pillar.evidenceVerified ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 whitespace-nowrap dark:text-emerald-400">
                              <CheckCircle2 className="h-4 w-4" />
                              Verified Quote
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 whitespace-nowrap dark:text-rose-400">
                              <XCircle className="h-4 w-4" />
                              {pillar.deterministicNotes}
                            </span>
                          )}
                        </div>

                        <p className="mt-2 rounded-lg border border-slate-200/80 bg-white px-3 py-2 font-mono text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                          &ldquo;{pillar.evidenceQuote}&rdquo;
                        </p>
                        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                          <span className="font-semibold text-slate-800 dark:text-slate-100">
                            Fix:
                          </span>{" "}
                          {pillar.recommendation}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Generated JSON-LD & llms.txt */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Code2 className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Auto-Generated AI Visibility Assets
                      </h3>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveAssetTab("jsonLd")}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                          activeAssetTab === "jsonLd"
                            ? "bg-blue-600 text-white"
                            : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        JSON-LD Schema
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveAssetTab("llmsTxt")}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                          activeAssetTab === "llmsTxt"
                            ? "bg-blue-600 text-white"
                            : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        llms.txt
                      </button>
                      <button
                        type="button"
                        onClick={handleCopyAsset}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        {copiedState === activeAssetTab ? "Copied!" : "Copy"}
                      </button>
                    </div>
                  </div>

                  <pre className="mt-3 max-h-64 overflow-auto rounded-xl bg-slate-900 p-4 font-mono text-xs leading-relaxed text-slate-100">
                    {activeAssetTab === "jsonLd"
                      ? result.generatedAssets.jsonLd
                      : result.generatedAssets.llmsTxt}
                  </pre>
                </div>
              </>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
