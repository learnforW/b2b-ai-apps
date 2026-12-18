import type { InvoiceRecord } from "@/types/invoice";

/**
 * RFC 4180 compliant CSV cell escaping.
 * Wraps values containing commas, double quotes, CR, or LF in double quotes
 * and doubles any internal double-quote characters.
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

/**
 * Converts extracted invoice records into an RFC 4180 CSV string prefixed with
 * a UTF-8 BOM (\uFEFF) so Microsoft Excel and Google Sheets render cleanly.
 */
export function invoicesToCsv(invoices: InvoiceRecord[]): string {
  const headers = [
    "Vendor Name",
    "Invoice Number",
    "Invoice Date",
    "Currency",
    "Subtotal",
    "Tax",
    "Total Amount",
    "Category",
    "Line Items Count",
    "Line Items Summary",
    "Source File",
    "Processing Time (ms)",
  ];

  const rows = invoices.map((inv) => {
    const lineSummary = inv.lineItems
      .map(
        (item) =>
          `${item.description} (x${item.quantity} @ ${item.unitPrice.toFixed(2)} = ${item.amount.toFixed(2)})`
      )
      .join("; ");

    return [
      inv.vendorName,
      inv.invoiceNumber,
      inv.invoiceDate,
      inv.currency,
      inv.subtotal.toFixed(2),
      inv.tax.toFixed(2),
      inv.totalAmount.toFixed(2),
      inv.category,
      inv.lineItems.length,
      lineSummary,
      inv.fileName,
      inv.processingMs,
    ]
      .map(escapeCsvCell)
      .join(",");
  });

  const csvBody = [headers.map(escapeCsvCell).join(","), ...rows].join("\r\n");
  return `\uFEFF${csvBody}\r\n`;
}

export function formatCurrency(amount: number, currency = "USD"): string {
  const code = /^[A-Z]{3}$/.test(currency.trim().toUpperCase())
    ? currency.trim().toUpperCase()
    : "USD";
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number.isFinite(amount) ? amount : 0);
  } catch {
    return `$${(Number.isFinite(amount) ? amount : 0).toFixed(2)}`;
  }
}

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "0.0s";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

export function formatTimeSaved(minutes: number): string {
  if (minutes <= 0) return "0 min";
  if (minutes < 60) {
    return Number.isInteger(minutes) ? `${minutes} min` : `${minutes.toFixed(1)} min`;
  }
  const hrs = Math.floor(minutes / 60);
  const rem = Math.round(minutes % 60);
  return rem === 0 ? `${hrs} hr` : `${hrs}h ${rem}m`;
}
