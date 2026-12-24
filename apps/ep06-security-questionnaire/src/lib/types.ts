export type AnswerStatus =
  | "VERIFIED_YES"
  | "VERIFIED_PARTIAL"
  | "VERIFIED_NO"
  | "BLOCKED_NO_EVIDENCE";

export type RawModelStatus = "YES" | "PARTIAL" | "NO" | "NEEDS_EVIDENCE";

export interface PolicyClause {
  id: string;
  title: string;
  body: string;
}

export interface QuestionInput {
  id: string;
  domain: string;
  question: string;
}

export interface AutofillResult {
  id: string;
  domain: string;
  question: string;
  status: AnswerStatus;
  rawModelStatus: RawModelStatus;
  draftAnswer: string;
  citedClauseId: string | null;
  citedClauseTitle: string | null;
  verbatimQuote: string | null;
  confidence: number;
  gateTriggered: boolean;
  gateInterceptedYes: boolean;
  gateReason: string | null;
  reviewed?: boolean;
  editedAnswer?: string;
}

export interface AutofillBatchRequest {
  policyText: string;
  policyFilename?: string;
  questions: QuestionInput[];
  bypassGateDemo?: boolean;
}

export interface AutofillBatchResponse {
  model: string;
  latencyMs: number;
  clauseCount: number;
  processedCount: number;
  verifiedCount: number;
  blockedCount: number;
  interceptedCount: number;
  results: AutofillResult[];
}
