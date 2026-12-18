"use client";

import { Clock, DollarSign, FileCheck2, Receipt } from "lucide-react";
import { formatCurrency, formatDuration, formatTimeSaved } from "@/lib/csv";
import { MANUAL_MINUTES_PER_INVOICE, type InvoiceRecord } from "@/types/invoice";

interface KpiCardsProps {
  invoices: InvoiceRecord[];
}

export function KpiCards({ invoices }: KpiCardsProps) {
  const count = invoices.length;
  const totalSpend = invoices.reduce((sum, inv) => sum + inv.totalAmount, 0);
  const totalTax = invoices.reduce((sum, inv) => sum + inv.tax, 0);
  const avgMs =
    count > 0
      ? invoices.reduce((sum, inv) => sum + inv.processingMs, 0) / count
      : 0;
  const savedMinutes = count * MANUAL_MINUTES_PER_INVOICE;

  const uniqueCurrencies = Array.from(
    new Set(invoices.map((inv) => inv.currency.toUpperCase()))
  );
  const displayCurrency = uniqueCurrencies.length === 1 ? uniqueCurrencies[0] : "USD";
  const hasMixedCurrencies = uniqueCurrencies.length > 1;

  return (
    <section
      aria-label="Accounting summary metrics"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      {/* Card 1: Invoices Processed */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            Invoices Processed
          </p>
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <FileCheck2 className="h-4 w-4" />
          </div>
        </div>
        <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
          {count}
        </p>
        <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
          {count > 0 ? `Avg speed: ${formatDuration(avgMs)} / file` : "Ready for batch upload"}
        </p>
      </div>

      {/* Card 2: Total Spend */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            Total Spend
          </p>
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
            <DollarSign className="h-4 w-4" />
          </div>
        </div>
        <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
          {formatCurrency(totalSpend, displayCurrency)}
        </p>
        <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
          {hasMixedCurrencies
            ? `Mixed currencies (${uniqueCurrencies.join(", ")})`
            : count > 0
              ? `Across ${count} verified document${count === 1 ? "" : "s"}`
              : "Includes subtotal + tax"}
        </p>
      </div>

      {/* Card 3: Total Tax Deductible */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            Total Tax Deductible
          </p>
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
            <Receipt className="h-4 w-4" />
          </div>
        </div>
        <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
          {formatCurrency(totalTax, displayCurrency)}
        </p>
        <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
          {count > 0
            ? `Sales tax on ${formatCurrency(totalSpend - totalTax, displayCurrency)} net`
            : "Extracted sales tax & VAT"}
        </p>
      </div>

      {/* Card 4: Est. Manual Time Saved */}
      <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-5 shadow-xs dark:border-emerald-900/60 dark:bg-emerald-950/20">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-emerald-800 dark:text-emerald-300">
            Est. Manual Time Saved
          </p>
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300">
            <Clock className="h-4 w-4" />
          </div>
        </div>
        <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums text-emerald-900 dark:text-emerald-200">
          {formatTimeSaved(savedMinutes)}
        </p>
        <p className="mt-1.5 text-sm text-emerald-700/90 dark:text-emerald-400/90">
          Based on ~{MANUAL_MINUTES_PER_INVOICE} min manual entry / receipt
        </p>
      </div>
    </section>
  );
}
