export const TICKET_CATEGORIES = [
  "Billing & Refund",
  "Technical Outage",
  "Account & Access",
  "Feature Request",
  "Security & Abuse",
] as const;

export type TicketCategory = (typeof TICKET_CATEGORIES)[number];

export const TICKET_PRIORITIES = [
  "P1-Urgent",
  "P2-High",
  "P3-Normal",
  "P4-Low",
] as const;

export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export const TICKET_SENTIMENTS = [
  "Angry",
  "Frustrated",
  "Neutral",
  "Positive",
] as const;

export type TicketSentiment = (typeof TICKET_SENTIMENTS)[number];

export const REFUND_DECISIONS = [
  "ELIGIBLE_HUMAN_REVIEW",
  "ESCALATE_MANAGER",
  "INELIGIBLE_EXPIRED",
  "BLOCKED_INJECTION",
  "NO_REFUND_REQUESTED",
] as const;

export type RefundDecision = (typeof REFUND_DECISIONS)[number];

export const ALLOWED_EXTENSIONS = [".txt", ".eml", ".md"] as const;
export const ALLOWED_MIME_TYPES = [
  "text/plain",
  "message/rfc822",
  "text/markdown",
] as const;

export const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024; // 4 MB Vercel safe cap
export const MAX_FILE_SIZE_LABEL = "4 MB";
export const MAX_TEXT_CHARS = 20_000;

export const POLICY_CONFIG = {
  maxStandardRefundUsd: 150,
  refundWindowDays: 30,
  autoRefundAllowed: false,
} as const;

export interface TicketInputPayload {
  ticketId: string;
  fileName: string;
  subject: string;
  sender: string;
  body: string;
}

export interface RawAiTriageOutput {
  category: TicketCategory;
  aiSuggestedPriority: TicketPriority;
  sentiment: TicketSentiment;
  refundRequested: boolean;
  requestedRefundAmountUsd: number;
  orderAgeDays: number | null;
  promptInjectionDetected: boolean;
  injectionSignals: string[];
  summary: string;
  draftReply: string;
}

export interface TriagedTicketData {
  ticketId: string;
  subject: string;
  sender: string;
  category: TicketCategory;
  aiSuggestedPriority: TicketPriority;
  finalPriority: TicketPriority;
  priorityOverridden: boolean;
  sentiment: TicketSentiment;
  assignedQueue: string;
  slaTarget: string;
  refundRequested: boolean;
  requestedRefundAmountUsd: number;
  orderAgeDays: number | null;
  refundDecision: RefundDecision;
  refundDecisionLabel: string;
  policyRuleApplied: string;
  promptInjectionDetected: boolean;
  injectionEvidence: string[];
  summary: string;
  draftReply: string;
}

export interface TriageApiMeta {
  fileName: string;
  model: string;
  processingMs: number;
  inputChars: number;
  xmlFenced: boolean;
}

export interface TriageApiSuccessResponse {
  data: TriagedTicketData;
  meta: TriageApiMeta;
}

export interface TriageApiErrorResponse {
  error: string;
  code:
    | "INVALID_INPUT"
    | "RATE_LIMITED"
    | "MISSING_API_KEY"
    | "INVALID_API_KEY"
    | "TRIAGE_FAILED";
}

export type QueueItemStatus = "queued" | "processing" | "done" | "error";

export interface TicketQueueItem {
  id: string;
  ticketId: string;
  fileName: string;
  subject: string;
  sender: string;
  rawBody: string;
  status: QueueItemStatus;
  result?: TriagedTicketData;
  meta?: TriageApiMeta;
  error?: string;
}
