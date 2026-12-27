"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { AlertTriangle, X } from "lucide-react";
import { HeaderBar } from "@/components/HeaderBar";
import { InvoiceTable } from "@/components/InvoiceTable";
import { KpiCards } from "@/components/KpiCards";
import { UploadZone } from "@/components/UploadZone";
import { invoicesToCsv } from "@/lib/csv";
import { DEMO_INVOICE_ASSETS } from "@/lib/demo-files";
import { computeFileSha256 } from "@/lib/invoice-guards";
import {
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
  MAX_FILE_SIZE_LABEL,
  type ExtractApiErrorResponse,
  type ExtractApiSuccessResponse,
  type InvoiceRecord,
  type QueueFileItem,
} from "@/types/invoice";

const STORAGE_KEY = "learnforw_ep01_invoices_v1";
const THEME_STORAGE_KEY = "learnforw_ep01_theme_v1";

const EMPTY_INVOICES: InvoiceRecord[] = [];
const invoiceListeners = new Set<() => void>();
const themeListeners = new Set<() => void>();

let cachedInvoicesRaw: string | null | undefined;
let cachedInvoicesValue: InvoiceRecord[] = EMPTY_INVOICES;

function subscribeInvoices(callback: () => void): () => void {
  invoiceListeners.add(callback);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    invoiceListeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

function getInvoicesSnapshot(): InvoiceRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedInvoicesRaw) return cachedInvoicesValue;
    cachedInvoicesRaw = raw;
    if (!raw) {
      cachedInvoicesValue = EMPTY_INVOICES;
      return cachedInvoicesValue;
    }
    const parsed = JSON.parse(raw);
    cachedInvoicesValue = Array.isArray(parsed)
      ? (parsed as InvoiceRecord[])
      : EMPTY_INVOICES;
    return cachedInvoicesValue;
  } catch {
    cachedInvoicesValue = EMPTY_INVOICES;
    return cachedInvoicesValue;
  }
}

function getInvoicesServerSnapshot(): InvoiceRecord[] {
  return EMPTY_INVOICES;
}

function writeInvoicesStore(updater: (prev: InvoiceRecord[]) => InvoiceRecord[]): void {
  const current = getInvoicesSnapshot();
  const next = updater(current);
  const serialized = JSON.stringify(next);
  cachedInvoicesRaw = serialized;
  cachedInvoicesValue = next;
  try {
    if (next.length === 0) {
      window.localStorage.removeItem(STORAGE_KEY);
      cachedInvoicesRaw = null;
    } else {
      window.localStorage.setItem(STORAGE_KEY, serialized);
    }
  } catch {
    // Ignore storage quota errors
  }
  invoiceListeners.forEach((listener) => listener());
}

function subscribeTheme(callback: () => void): () => void {
  themeListeners.add(callback);
  const onStorage = (e: StorageEvent) => {
    if (e.key === THEME_STORAGE_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    themeListeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

function getThemeSnapshot(): boolean {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === "dark";
  } catch {
    return false;
  }
}

function getThemeServerSnapshot(): boolean {
  return false;
}

function setThemeStore(nextDark: boolean): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, nextDark ? "dark" : "light");
  } catch {
    // Ignore storage errors
  }
  themeListeners.forEach((listener) => listener());
}

function createId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function InvoiceExtractorApp() {
  const invoices = useSyncExternalStore(
    subscribeInvoices,
    getInvoicesSnapshot,
    getInvoicesServerSnapshot
  );
  const isDark = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getThemeServerSnapshot
  );

  const [queue, setQueue] = useState<QueueFileItem[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Sync dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
  }, [isDark]);

  const handleToggleTheme = () => {
    setThemeStore(!isDark);
  };

  /**
   * Validates files client-side (type + 4 MB limit) and extracts each valid file
   * one-by-one via POST /api/extract so results stream row-by-row into the table.
   */
  const processFiles = useCallback(async (files: File[]) => {
    setErrorBanner(null);

    const validFiles: { file: File; fileHash: string }[] = [];
    const validationErrors: string[] = [];
    const existingInvoices = getInvoicesSnapshot();
    const seenHashes = new Set(
      existingInvoices.map((inv) => inv.fileHash).filter((h): h is string => Boolean(h))
    );

    for (const file of files) {
      if (!(ALLOWED_MIME_TYPES as readonly string[]).includes(file.type)) {
        validationErrors.push(
          `"${file.name}" has unsupported type (${file.type || "unknown"}). Use PNG, JPG, WEBP, or PDF.`
        );
        continue;
      }
      if (file.size === 0) {
        validationErrors.push(`"${file.name}" is empty (0 bytes).`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        const mb = (file.size / (1024 * 1024)).toFixed(2);
        validationErrors.push(
          `"${file.name}" is ${mb} MB (max ${MAX_FILE_SIZE_LABEL} per file for Vercel upload safety).`
        );
        continue;
      }

      const fileHash = await computeFileSha256(file);
      if (seenHashes.has(fileHash)) {
        const existingMatch = existingInvoices.find((inv) => inv.fileHash === fileHash);
        const matchLabel = existingMatch ? ` (already extracted as "${existingMatch.vendorName}")` : "";
        validationErrors.push(
          `Duplicate file skipped: "${file.name}" is identical to a previously uploaded invoice${matchLabel}.`
        );
        continue;
      }
      seenHashes.add(fileHash);
      validFiles.push({ file, fileHash });
    }

    if (validationErrors.length > 0) {
      setErrorBanner(validationErrors.join(" "));
    }

    if (validFiles.length === 0) {
      return;
    }

    const batchItems: { queueId: string; file: File; fileHash: string }[] = validFiles.map(
      ({ file, fileHash }) => ({
        queueId: createId(),
        file,
        fileHash,
      })
    );

    setQueue(
      batchItems.map(({ queueId, file }) => ({
        id: queueId,
        fileName: file.name,
        sizeBytes: file.size,
        status: "queued",
      }))
    );

    setIsProcessing(true);

    try {
      for (const { queueId, file, fileHash } of batchItems) {
        setQueue((prev) =>
          prev.map((item) =>
            item.id === queueId ? { ...item, status: "processing" } : item
          )
        );

        const formData = new FormData();
        formData.append("file", file);

        try {
          const response = await fetch("/api/extract", {
            method: "POST",
            body: formData,
          });

          const payload = (await response.json()) as
            | ExtractApiSuccessResponse
            | ExtractApiErrorResponse;

          if (!response.ok || "error" in payload) {
            const errMsg =
              "error" in payload
                ? payload.error
                : `Server returned HTTP ${response.status} while extracting "${file.name}".`;

            setQueue((prev) =>
              prev.map((item) =>
                item.id === queueId
                  ? { ...item, status: "error", errorMessage: errMsg }
                  : item
              )
            );
            setErrorBanner(errMsg);

            // Stop batch early if server API key is missing/invalid or rate-limited
            if (
              "code" in payload &&
              (payload.code === "MISSING_API_KEY" ||
                payload.code === "INVALID_API_KEY" ||
                payload.code === "RATE_LIMITED")
            ) {
              setQueue((prev) =>
                prev.map((item) =>
                  item.status === "queued"
                    ? { ...item, status: "error", errorMessage: errMsg }
                    : item
                )
              );
              break;
            }
            continue;
          }

          const newRecord: InvoiceRecord = {
            id: createId(),
            ...payload.data,
            fileName: payload.meta.fileName,
            fileHash,
            mimeType: payload.meta.mimeType,
            model: payload.meta.model,
            processingMs: payload.meta.processingMs,
            extractedAt: new Date().toISOString(),
          };

          // Stream each newly extracted row straight into the top of the review table
          writeInvoicesStore((prev) => [newRecord, ...prev]);

          setQueue((prev) =>
            prev.map((item) =>
              item.id === queueId
                ? {
                    ...item,
                    status: "done",
                    processingMs: payload.meta.processingMs,
                  }
                : item
            )
          );
        } catch (err: unknown) {
          const networkError =
            err instanceof Error
              ? `Network error extracting "${file.name}": ${err.message}`
              : `Network error extracting "${file.name}".`;
          setQueue((prev) =>
            prev.map((item) =>
              item.id === queueId
                ? { ...item, status: "error", errorMessage: networkError }
                : item
            )
          );
          setErrorBanner(networkError);
        }
      }
    } finally {
      setIsProcessing(false);
    }
  }, []);

  /**
   * 1-Click "Load Demo Data": fetches the 3 real US business sample invoices
   * from /demo-invoices/ and runs them through the real server-side Gemini pipeline.
   */
  const handleLoadDemo = useCallback(async () => {
    if (isProcessing) return;
    setErrorBanner(null);

    try {
      const demoFiles = await Promise.all(
        DEMO_INVOICE_ASSETS.map(async (asset) => {
          const res = await fetch(asset.url);
          if (!res.ok) {
            throw new Error(
              `Could not load demo asset "${asset.fileName}" (HTTP ${res.status}).`
            );
          }
          const blob = await res.blob();
          return new File([blob], asset.fileName, { type: asset.mimeType });
        })
      );

      await processFiles(demoFiles);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to load demo sample invoices.";
      setErrorBanner(msg);
    }
  }, [isProcessing, processFiles]);

  const handleClearAll = () => {
    writeInvoicesStore(() => EMPTY_INVOICES);
    setQueue([]);
    setErrorBanner(null);
  };

  const handleUpdateInvoice = (id: string, patch: Partial<InvoiceRecord>) => {
    writeInvoicesStore((prev) =>
      prev.map((inv) => (inv.id === id ? { ...inv, ...patch } : inv))
    );
  };

  const handleDeleteInvoice = (id: string) => {
    writeInvoicesStore((prev) => prev.filter((inv) => inv.id !== id));
  };

  const handleExportCsv = () => {
    if (invoices.length === 0) return;
    const csvContent = invoicesToCsv(invoices);
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `invoices-export-${stamp}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleCopyJson = async () => {
    if (invoices.length === 0) return;
    const jsonText = JSON.stringify(invoices, null, 2);
    await navigator.clipboard.writeText(jsonText);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      <HeaderBar
        isDark={isDark}
        onToggleTheme={handleToggleTheme}
        onLoadDemo={handleLoadDemo}
        onClearAll={handleClearAll}
        isProcessing={isProcessing}
        hasData={invoices.length > 0 || queue.length > 0}
      />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* Clean Human-Readable Error Banner */}
        {errorBanner && (
          <div
            role="alert"
            className="flex items-start justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-900 dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-200"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
              <div>
                <p className="font-semibold">Extraction Notice</p>
                <p className="mt-0.5 leading-relaxed">{errorBanner}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              aria-label="Dismiss error message"
              className="rounded-md p-1 text-rose-700 hover:bg-rose-100 dark:text-rose-300 dark:hover:bg-rose-900/50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Top Summary KPI Cards */}
        <KpiCards invoices={invoices} />

        {/* Multi-File Upload Zone & Live Per-File Streaming Queue */}
        <UploadZone
          onFilesSelected={processFiles}
          queue={queue}
          isProcessing={isProcessing}
        />

        {/* Editable Bookkeeping Review Table & Exports */}
        <InvoiceTable
          invoices={invoices}
          onUpdateInvoice={handleUpdateInvoice}
          onDeleteInvoice={handleDeleteInvoice}
          onExportCsv={handleExportCsv}
          onCopyJson={handleCopyJson}
          onLoadDemo={handleLoadDemo}
          isProcessing={isProcessing}
        />
      </main>
    </div>
  );
}
