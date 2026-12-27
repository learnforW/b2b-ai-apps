"use client";

import { Fragment, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileSpreadsheet,
  Sparkles,
  Trash2,
} from "lucide-react";
import { formatCurrency, formatDuration } from "@/lib/csv";
import {
  findSemanticDuplicate,
  getInvoiceMathAudit,
  parseFlexibleNumber,
} from "@/lib/invoice-guards";
import {
  INVOICE_CATEGORIES,
  type InvoiceCategory,
  type InvoiceRecord,
} from "@/types/invoice";

interface InvoiceTableProps {
  invoices: InvoiceRecord[];
  onUpdateInvoice: (id: string, patch: Partial<InvoiceRecord>) => void;
  onDeleteInvoice: (id: string) => void;
  onExportCsv: () => void;
  onCopyJson: () => Promise<void>;
  onLoadDemo: () => void;
  isProcessing: boolean;
}

const CATEGORY_BADGE_STYLES: Record<InvoiceCategory, string> = {
  Software:
    "border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800/70 dark:bg-indigo-950/60 dark:text-indigo-200",
  Travel:
    "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800/70 dark:bg-sky-950/60 dark:text-sky-200",
  "Office Supplies":
    "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-200",
  Meals:
    "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-200",
  Utilities:
    "border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-800/70 dark:bg-violet-950/60 dark:text-violet-200",
  Other:
    "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200",
};

function NumericCellInput({
  value,
  ariaLabel,
  onCommit,
  className,
}: {
  value: number;
  ariaLabel: string;
  onCommit: (next: number) => void;
  className: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  return (
    <input
      type="text"
      inputMode="decimal"
      value={editing ? draft : String(value)}
      aria-label={ariaLabel}
      onFocus={() => {
        setDraft(String(value));
        setEditing(true);
      }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        setEditing(false);
        onCommit(parseFlexibleNumber(draft));
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.currentTarget.blur();
        }
      }}
      className={className}
    />
  );
}

export function InvoiceTable({
  invoices,
  onUpdateInvoice,
  onDeleteInvoice,
  onExportCsv,
  onCopyJson,
  onLoadDemo,
  isProcessing,
}: InvoiceTableProps) {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [selectedCategory, setSelectedCategory] = useState<InvoiceCategory | "All">("All");
  const [copiedJson, setCopiedJson] = useState(false);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopyClick = async () => {
    await onCopyJson();
    setCopiedJson(true);
    window.setTimeout(() => setCopiedJson(false), 2000);
  };

  const visibleInvoices =
    selectedCategory === "All"
      ? invoices
      : invoices.filter((inv) => inv.category === selectedCategory);

  const mismatchCount = invoices.filter(
    (inv) => getInvoiceMathAudit(inv.subtotal, inv.tax, inv.totalAmount).hasMismatch
  ).length;
  const duplicateCount = invoices.filter((inv) =>
    Boolean(findSemanticDuplicate(inv, invoices, inv.id))
  ).length;

  return (
    <section
      aria-label="Extracted invoices review table"
      className="rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Editable Bookkeeping Review Table
          </h2>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Click any cell to double-check or edit AI-extracted fields before exporting.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleCopyClick}
            disabled={invoices.length === 0}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {copiedJson ? (
              <>
                <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>Copied JSON</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                <span>Copy JSON</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onExportCsv}
            disabled={invoices.length === 0}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:text-slate-950"
          >
            <Download className="h-4 w-4" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Category Filter Strip + Month-End Guardrails Badge */}
      {invoices.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-5 py-3 dark:border-slate-800/80 dark:bg-slate-950/40">
          <div className="flex flex-wrap items-center gap-2">
            {(["All", ...INVOICE_CATEGORIES] as const).map((cat) => {
              const count =
                cat === "All"
                  ? invoices.length
                  : invoices.filter((inv) => inv.category === cat).length;
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium transition-colors ${
                    active
                      ? "bg-slate-900 text-white dark:bg-indigo-500 dark:text-white"
                      : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  <span>{cat}</span>
                  <span
                    className={`rounded-full px-1.5 text-xs ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mismatchCount > 0 ? (
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-rose-300 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700 dark:border-rose-800/80 dark:bg-rose-950/60 dark:text-rose-300">
                <AlertTriangle className="h-3.5 w-3.5" />
                {mismatchCount} Math Mismatch{mismatchCount === 1 ? "" : "es"}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:border-emerald-800/80 dark:bg-emerald-950/60 dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Subtotal + Tax = Total Verified
              </span>
            )}
            {duplicateCount > 0 && (
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 dark:border-amber-800/80 dark:bg-amber-950/60 dark:text-amber-300">
                <AlertTriangle className="h-3.5 w-3.5" />
                {duplicateCount} Duplicate Invoice{duplicateCount === 1 ? "" : "s"}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Empty State */}
      {invoices.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            <FileSpreadsheet className="h-7 w-7" />
          </div>
          <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
            No extracted invoices yet
          </h3>
          <p className="mt-1.5 max-w-md text-sm text-slate-500 dark:text-slate-400">
            Drop PDF invoices or receipt photos above, or load our 3 realistic US business demo
            documents to test live Gemini Flash extraction in 1 click.
          </p>
          <button
            type="button"
            onClick={onLoadDemo}
            disabled={isProcessing}
            className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400"
          >
            <Sparkles className="h-4 w-4" />
            <span>Load 3 Sample US Invoices</span>
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-sm font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
                <th className="w-9 px-2 py-3.5 text-center" aria-label="Expand line items" />
                <th className="px-2 py-3.5">Vendor Name</th>
                <th className="px-2 py-3.5">Invoice #</th>
                <th className="px-2 py-3.5">Date</th>
                <th className="px-2 py-3.5">Category</th>
                <th className="px-2 py-3.5">Curr.</th>
                <th className="px-2 py-3.5 text-right">Subtotal</th>
                <th className="px-2 py-3.5 text-right">Tax</th>
                <th className="px-2 py-3.5 text-right">Total</th>
                <th className="w-10 px-2 py-3.5 text-center" aria-label="Remove row" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {visibleInvoices.map((inv) => {
                const isExpanded = Boolean(expandedIds[inv.id]);
                const mathAudit = getInvoiceMathAudit(inv.subtotal, inv.tax, inv.totalAmount);
                const isSemanticDup = Boolean(findSemanticDuplicate(inv, invoices, inv.id));
                return (
                  <Fragment key={inv.id}>
                    <tr className="align-middle transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      {/* Expand Line Items Toggle */}
                      <td className="px-2 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => toggleExpand(inv.id)}
                          aria-expanded={isExpanded}
                          aria-label={`Toggle line items for ${inv.vendorName}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                        </button>
                      </td>

                      {/* Vendor Name */}
                      <td className="px-2 py-3">
                        <input
                          type="text"
                          value={inv.vendorName}
                          aria-label="Vendor Name"
                          onChange={(e) =>
                            onUpdateInvoice(inv.id, { vendorName: e.target.value })
                          }
                          className="w-full min-w-[215px] rounded-md border border-transparent bg-transparent px-2 py-1.5 text-sm font-medium text-slate-900 transition-colors hover:border-slate-200 focus:border-indigo-500 focus:bg-white focus:outline-none dark:text-white dark:hover:border-slate-700 dark:focus:bg-slate-950"
                        />
                        <div className="flex flex-wrap items-center gap-2 px-2 text-xs text-slate-500 dark:text-slate-400">
                          <span>
                            {inv.fileName} &bull; {formatDuration(inv.processingMs)} &bull;{" "}
                            {inv.lineItems.length} item{inv.lineItems.length === 1 ? "" : "s"}
                          </span>
                          {mathAudit.hasMismatch && (
                            <span
                              title={`Expected ${formatCurrency(mathAudit.expectedTotal, inv.currency)} (Subtotal + Tax)`}
                              className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-rose-300 bg-rose-50 px-1.5 py-0.5 font-semibold text-rose-700 dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-300"
                            >
                              <AlertTriangle className="h-3 w-3" />
                              Math Mismatch ({mathAudit.delta > 0 ? "+" : ""}
                              {mathAudit.delta.toFixed(2)})
                            </span>
                          )}
                          {isSemanticDup && (
                            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                              <AlertTriangle className="h-3 w-3" />
                              Duplicate Invoice
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Invoice Number */}
                      <td className="px-2 py-3">
                        <input
                          type="text"
                          value={inv.invoiceNumber}
                          aria-label="Invoice Number"
                          placeholder="—"
                          onChange={(e) =>
                            onUpdateInvoice(inv.id, { invoiceNumber: e.target.value })
                          }
                          className="w-32 rounded-md border border-transparent bg-transparent px-1.5 py-1.5 font-mono text-sm text-slate-700 transition-colors hover:border-slate-200 focus:border-indigo-500 focus:bg-white focus:outline-none dark:text-slate-200 dark:hover:border-slate-700 dark:focus:bg-slate-950"
                        />
                      </td>

                      {/* Invoice Date */}
                      <td className="px-2 py-3">
                        <input
                          type="date"
                          value={inv.invoiceDate}
                          aria-label="Invoice Date"
                          onChange={(e) =>
                            onUpdateInvoice(inv.id, { invoiceDate: e.target.value })
                          }
                          className="w-[132px] rounded-md border border-transparent bg-transparent px-1.5 py-1.5 text-sm tabular-nums text-slate-700 transition-colors hover:border-slate-200 focus:border-indigo-500 focus:bg-white focus:outline-none dark:text-slate-200 dark:hover:border-slate-700 dark:focus:bg-slate-950"
                        />
                      </td>

                      {/* Category */}
                      <td className="px-2 py-3">
                        <select
                          value={inv.category}
                          aria-label="Category"
                          onChange={(e) =>
                            onUpdateInvoice(inv.id, {
                              category: e.target.value as InvoiceCategory,
                            })
                          }
                          className={`min-w-[148px] whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${CATEGORY_BADGE_STYLES[inv.category]}`}
                        >
                          {INVOICE_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat} className="bg-white text-slate-900">
                              {cat}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* Currency */}
                      <td className="px-2 py-3">
                        <input
                          type="text"
                          value={inv.currency}
                          maxLength={3}
                          aria-label="Currency"
                          onChange={(e) =>
                            onUpdateInvoice(inv.id, {
                              currency: e.target.value.toUpperCase(),
                            })
                          }
                          className="w-14 rounded-md border border-transparent bg-transparent px-1.5 py-1.5 text-sm font-medium uppercase text-slate-700 transition-colors hover:border-slate-200 focus:border-indigo-500 focus:bg-white focus:outline-none dark:text-slate-200 dark:hover:border-slate-700 dark:focus:bg-slate-950"
                        />
                      </td>

                      {/* Subtotal */}
                      <td className="px-2 py-3 text-right">
                        <NumericCellInput
                          value={inv.subtotal}
                          ariaLabel="Subtotal"
                          onCommit={(next) => onUpdateInvoice(inv.id, { subtotal: next })}
                          className="w-[88px] rounded-md border border-transparent bg-transparent px-1.5 py-1.5 text-right text-sm tabular-nums text-slate-700 transition-colors hover:border-slate-200 focus:border-indigo-500 focus:bg-white focus:outline-none dark:text-slate-200 dark:hover:border-slate-700 dark:focus:bg-slate-950"
                        />
                      </td>

                      {/* Tax */}
                      <td className="px-2 py-3 text-right">
                        <NumericCellInput
                          value={inv.tax}
                          ariaLabel="Tax"
                          onCommit={(next) => onUpdateInvoice(inv.id, { tax: next })}
                          className="w-[78px] rounded-md border border-transparent bg-transparent px-1.5 py-1.5 text-right text-sm tabular-nums text-slate-700 transition-colors hover:border-slate-200 focus:border-indigo-500 focus:bg-white focus:outline-none dark:text-slate-200 dark:hover:border-slate-700 dark:focus:bg-slate-950"
                        />
                      </td>

                      {/* Total Amount */}
                      <td className="px-2 py-3 text-right">
                        <NumericCellInput
                          value={inv.totalAmount}
                          ariaLabel="Total Amount"
                          onCommit={(next) => onUpdateInvoice(inv.id, { totalAmount: next })}
                          className={`w-[92px] rounded-md border bg-transparent px-1.5 py-1.5 text-right text-sm font-semibold tabular-nums transition-colors focus:bg-white focus:outline-none dark:focus:bg-slate-950 ${
                            mathAudit.hasMismatch
                              ? "border-rose-400 text-rose-600 dark:border-rose-700 dark:text-rose-300"
                              : "border-transparent text-slate-900 hover:border-slate-200 dark:text-white dark:hover:border-slate-700"
                          }`}
                        />
                      </td>

                      {/* Delete Row */}
                      <td className="px-2 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => onDeleteInvoice(inv.id)}
                          aria-label={`Delete invoice ${inv.vendorName}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>

                    {/* Expandable Line Items Drawer */}
                    {isExpanded && (
                      <tr className="bg-slate-50/90 dark:bg-slate-950/60">
                        <td colSpan={10} className="px-8 py-4">
                          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                              <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                                Extracted Line Items ({inv.lineItems.length})
                              </h4>
                              <span className="text-sm text-slate-500 dark:text-slate-400">
                                Model: <code className="font-mono">{inv.model}</code> &bull;
                                Processed in {formatDuration(inv.processingMs)}
                              </span>
                            </div>

                            {inv.lineItems.length === 0 ? (
                              <p className="text-sm text-slate-500 dark:text-slate-400">
                                No individual line items were listed on this document.
                              </p>
                            ) : (
                              <table className="w-full border-collapse text-sm">
                                <thead>
                                  <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                                    <th className="py-2 pr-4 text-left font-medium">Description</th>
                                    <th className="px-4 py-2 text-right font-medium">Qty</th>
                                    <th className="px-4 py-2 text-right font-medium">Unit Price</th>
                                    <th className="py-2 pl-4 text-right font-medium">Amount</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                                  {inv.lineItems.map((item, idx) => (
                                    <tr key={`${inv.id}-item-${idx}`}>
                                      <td className="py-2.5 pr-4 text-slate-800 dark:text-slate-200">
                                        {item.description}
                                      </td>
                                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-600 dark:text-slate-300">
                                        {item.quantity}
                                      </td>
                                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-600 dark:text-slate-300">
                                        {formatCurrency(item.unitPrice, inv.currency)}
                                      </td>
                                      <td className="py-2.5 pl-4 text-right font-medium tabular-nums text-slate-900 dark:text-white">
                                        {formatCurrency(item.amount, inv.currency)}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
