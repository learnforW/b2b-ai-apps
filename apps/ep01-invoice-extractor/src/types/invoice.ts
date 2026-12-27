export const INVOICE_CATEGORIES = [
  "Software",
  "Travel",
  "Office Supplies",
  "Meals",
  "Utilities",
  "Other",
] as const;

export type InvoiceCategory = (typeof INVOICE_CATEGORIES)[number];

export const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024; // 4 MB (Vercel Free Tier 4.5 MB safe margin)
export const MAX_FILE_SIZE_LABEL = "4 MB";
export const MANUAL_MINUTES_PER_INVOICE = 3.5;

export const ALLOWED_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
] as const;

export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number];

export interface LineItem {
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface ExtractedInvoiceData {
  vendorName: string;
  invoiceNumber: string;
  invoiceDate: string;
  currency: string;
  subtotal: number;
  tax: number;
  totalAmount: number;
  category: InvoiceCategory;
  lineItems: LineItem[];
}

export interface InvoiceRecord extends ExtractedInvoiceData {
  id: string;
  fileName: string;
  fileHash?: string;
  mimeType: string;
  model: string;
  processingMs: number;
  extractedAt: string;
}

export interface ExtractApiSuccessResponse {
  data: ExtractedInvoiceData;
  meta: {
    fileName: string;
    mimeType: string;
    model: string;
    processingMs: number;
  };
}

export interface ExtractApiErrorResponse {
  error: string;
  code:
    | "INVALID_INPUT"
    | "MISSING_API_KEY"
    | "INVALID_API_KEY"
    | "RATE_LIMITED"
    | "EXTRACTION_FAILED";
}

export interface QueueFileItem {
  id: string;
  fileName: string;
  sizeBytes: number;
  status: "queued" | "processing" | "done" | "error";
  processingMs?: number;
  errorMessage?: string;
}
