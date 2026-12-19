export const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024; // 4 MB (safe under Vercel 4.5 MB limit)
export const MAX_FILE_SIZE_LABEL = "4 MB";
export const MAX_TEXT_CHARS = 250_000;

export const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "text/plain",
  "text/markdown",
] as const;

export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number];

export const DOCUMENT_TYPES = [
  "MSA",
  "NDA",
  "SaaS Agreement",
  "Contractor Agreement",
  "Vendor Agreement",
  "Order Form",
  "Other",
] as const;

export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const CLAUSE_CATEGORIES = [
  "Liability & Indemnity",
  "IP & Ownership",
  "Renewal & Termination",
  "Payment & Fees",
  "Non-Compete & Solicitation",
  "Confidentiality",
  "Dispute & Governing Law",
  "Data & Security",
  "Other",
] as const;

export type ClauseCategory = (typeof CLAUSE_CATEGORIES)[number];

export const RISK_SEVERITIES = ["High", "Medium", "Low", "Safe"] as const;
export type RiskSeverity = (typeof RISK_SEVERITIES)[number];

export type RiskLevel = "Low" | "Medium" | "High" | "Critical";

export type QuoteMatchMethod = "exact" | "normalized" | "paraphrase" | "unavailable";

export interface ContractFinding {
  id: string;
  clauseTitle: string;
  category: ClauseCategory;
  severity: RiskSeverity;
  sectionRef: string;
  verbatimQuote: string;
  quoteVerified: boolean;
  matchMethod: QuoteMatchMethod;
  whyItMatters: string;
  suggestedRedline: string;
  includeInEmail: boolean;
}

export interface ContractReviewData {
  documentTitle: string;
  documentType: DocumentType;
  counterparty: string;
  effectiveDate: string;
  governingLaw: string;
  executiveSummary: string;
  riskScore: number;
  riskLevel: RiskLevel;
  verifiedQuoteCount: number;
  totalFindingsCount: number;
  findings: ContractFinding[];
}

export interface ReviewApiMeta {
  fileName: string;
  mimeType: string;
  model: string;
  processingMs: number;
  sourceCharsExtracted: number;
}

export interface ReviewApiSuccessResponse {
  data: ContractReviewData;
  meta: ReviewApiMeta;
}

export interface ReviewApiErrorResponse {
  error: string;
  code:
    | "MISSING_API_KEY"
    | "INVALID_API_KEY"
    | "RATE_LIMITED"
    | "INVALID_INPUT"
    | "REVIEW_FAILED";
}

export type QueueStatus = "queued" | "processing" | "completed" | "error";

export interface ContractQueueItem {
  id: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  status: QueueStatus;
  processingMs?: number;
  model?: string;
  sourceCharsExtracted?: number;
  error?: string;
  data?: ContractReviewData;
}
