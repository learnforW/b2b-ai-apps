import type { ExtractedInvoiceData, InvoiceRecord } from "@/types/invoice";

/**
 * Parses numbers from both US ("1,234.56") and European ("1.234,56" / "199,72")
 * invoice formats into a standard 2-decimal number.
 */
export function parseFlexibleNumber(value: unknown): number {
  if (typeof value === "number") {
    return Number.isFinite(value) ? Math.round(value * 100) / 100 : 0;
  }
  if (typeof value !== "string") return 0;

  // Strip currency symbols, letters, and whitespace
  const cleaned = value.trim().replace(/[^\d.,-]/g, "");
  if (!cleaned || cleaned === "-") return 0;

  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");
  let normalized = cleaned;

  if (lastComma !== -1 && lastDot !== -1) {
    // Whichever separator appears last is the decimal separator
    if (lastComma > lastDot) {
      normalized = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      normalized = cleaned.replace(/,/g, "");
    }
  } else if (lastComma !== -1) {
    const decimals = cleaned.length - lastComma - 1;
    // Treat comma as decimal when followed by 1-2 digits (e.g. "199,72") or multiple commas absent
    normalized = decimals === 3 && /^\d{1,3}(,\d{3})+$/.test(cleaned)
      ? cleaned.replace(/,/g, "")
      : cleaned.replace(",", ".");
  } else if (lastDot !== -1) {
    const decimals = cleaned.length - lastDot - 1;
    if (decimals === 3 && /^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
      normalized = cleaned.replace(/\./g, "");
    }
  }

  const num = Number(normalized);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100) / 100;
}

export interface MathAuditResult {
  expectedTotal: number;
  delta: number;
  hasMismatch: boolean;
}

/**
 * Checks strict accounting parity: subtotal + tax === totalAmount (tolerance 0.01).
 */
export function getInvoiceMathAudit(
  subtotal: number,
  tax: number,
  totalAmount: number
): MathAuditResult {
  const expectedTotal = Math.round((subtotal + tax) * 100) / 100;
  const delta = Math.round((totalAmount - expectedTotal) * 100) / 100;
  return {
    expectedTotal,
    delta,
    hasMismatch: Math.abs(delta) > 0.01,
  };
}

/**
 * Computes a SHA-256 hex digest of an uploaded file in the browser
 * so identical PDFs/receipts emailed twice are caught before calling the API.
 */
export async function computeFileSha256(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Finds an existing invoice matching the same vendor + invoice number + total
 * (catches re-scanned or renamed duplicate vendor invoices).
 */
export function findSemanticDuplicate(
  candidate: Pick<ExtractedInvoiceData, "vendorName" | "invoiceNumber" | "totalAmount">,
  existing: InvoiceRecord[],
  excludeId?: string
): InvoiceRecord | undefined {
  const normVendor = candidate.vendorName.trim().toLowerCase();
  const normNum = candidate.invoiceNumber.trim().toLowerCase();
  if (!normVendor || !normNum) return undefined;

  return existing.find(
    (inv) =>
      inv.id !== excludeId &&
      inv.vendorName.trim().toLowerCase() === normVendor &&
      inv.invoiceNumber.trim().toLowerCase() === normNum &&
      Math.abs(inv.totalAmount - candidate.totalAmount) <= 0.01
  );
}
