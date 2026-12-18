"use client";

import { useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  FileText,
  Loader2,
  UploadCloud,
} from "lucide-react";
import { formatDuration } from "@/lib/csv";
import {
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE_LABEL,
  type QueueFileItem,
} from "@/types/invoice";

interface UploadZoneProps {
  onFilesSelected: (files: File[]) => void;
  queue: QueueFileItem[];
  isProcessing: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function UploadZone({
  onFilesSelected,
  queue,
  isProcessing,
}: UploadZoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const dropped = Array.from(event.dataTransfer.files);
    if (dropped.length > 0) {
      onFilesSelected(dropped);
    }
  };

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files ? Array.from(event.target.files) : [];
    if (selected.length > 0) {
      onFilesSelected(selected);
    }
    event.target.value = "";
  };

  return (
    <section className="space-y-4" aria-label="Invoice upload">
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`group relative flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-all ${
          isDragging
            ? "border-indigo-500 bg-indigo-50/70 dark:border-indigo-400 dark:bg-indigo-950/30"
            : "border-slate-300 bg-white hover:border-slate-400 hover:bg-slate-50/80 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600 dark:hover:bg-slate-900/80"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ALLOWED_MIME_TYPES.join(",")}
          onChange={handleInputChange}
          className="hidden"
          aria-label="Upload invoice or receipt files"
        />

        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-700 transition-colors group-hover:bg-slate-900 group-hover:text-white dark:bg-slate-800 dark:text-slate-200 dark:group-hover:bg-indigo-500">
          {isProcessing ? (
            <Loader2 className="h-6 w-6 animate-spin" />
          ) : (
            <UploadCloud className="h-6 w-6" />
          )}
        </div>

        <h2 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
          Drop multiple invoices or receipts here, or click to browse
        </h2>
        <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
          Supports <span className="font-medium text-slate-700 dark:text-slate-300">PNG, JPG, WEBP, and PDF</span>{" "}
          up to <span className="font-medium text-slate-700 dark:text-slate-300">{MAX_FILE_SIZE_LABEL} per file</span>.
          Files extract one-by-one into the table below.
        </p>
      </div>

      {/* Live Per-File Extraction Queue */}
      {queue.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Live Extraction Queue
            </h3>
            <span className="text-sm text-slate-500 dark:text-slate-400">
              {queue.filter((q) => q.status === "done").length} / {queue.length} completed
            </span>
          </div>

          <ul className="space-y-2">
            {queue.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-sm dark:border-slate-800 dark:bg-slate-950/60"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                  <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                    {item.fileName}
                  </span>
                  <span className="shrink-0 text-slate-400">
                    ({formatBytes(item.sizeBytes)})
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {item.status === "queued" && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-200/80 px-2.5 py-0.5 text-sm font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      <Clock3 className="h-3.5 w-3.5" />
                      Queued
                    </span>
                  )}

                  {item.status === "processing" && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-2.5 py-0.5 text-sm font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Extracting with Gemini...
                    </span>
                  )}

                  {item.status === "done" && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-sm font-medium text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Processed in {formatDuration(item.processingMs ?? 0)}
                    </span>
                  )}

                  {item.status === "error" && (
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-2.5 py-0.5 text-sm font-medium text-rose-800 dark:bg-rose-950/80 dark:text-rose-300"
                      title={item.errorMessage}
                    >
                      <AlertCircle className="h-3.5 w-3.5" />
                      Failed
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
