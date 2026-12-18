"use client";

import { Moon, ReceiptText, Sparkles, Sun, Trash2 } from "lucide-react";

interface HeaderBarProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onLoadDemo: () => void;
  onClearAll: () => void;
  isProcessing: boolean;
  hasData: boolean;
}

export function HeaderBar({
  isDark,
  onToggleTheme,
  onLoadDemo,
  onClearAll,
  isProcessing,
  hasData,
}: HeaderBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/90">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
        {/* Left: App Identity */}
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm dark:bg-indigo-500">
            <ReceiptText className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white sm:text-xl">
              InvoiceAI Extractor
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              AI Receipt &amp; Invoice Bookkeeping for US Small Businesses
            </p>
          </div>
        </div>

        {/* Right: Channel Badge + Clear All + Load Demo Data */}
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <span
            className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-sm font-medium text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
            title="Built by learnforw"
          >
            learnforw
          </span>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onClearAll}
            disabled={!hasData || isProcessing}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-rose-900/60 dark:hover:bg-rose-950/50 dark:hover:text-rose-300"
          >
            <Trash2 className="h-4 w-4" />
            <span>Clear All</span>
          </button>

          <button
            type="button"
            onClick={onLoadDemo}
            disabled={isProcessing}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white shadow-sm transition-all hover:bg-slate-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-indigo-500 dark:hover:bg-indigo-400"
          >
            <Sparkles className="h-4 w-4" />
            <span>{isProcessing ? "Extracting..." : "Load Demo Data"}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
