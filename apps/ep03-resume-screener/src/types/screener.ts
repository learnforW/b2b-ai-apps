export const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "text/plain",
  "text/markdown",
] as const;

export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number];

export const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024; // 4 MB safe under Vercel 4.5 MB limit
export const MAX_FILE_SIZE_LABEL = "4 MB";
export const MAX_TEXT_CHARS = 180_000;

export const MATCH_STATUSES = ["Strong", "Partial", "Missing"] as const;
export type MatchStatus = (typeof MATCH_STATUSES)[number];

export const SHORTLIST_TIERS = ["Shortlist", "Review", "Pass"] as const;
export type ShortlistTier = (typeof SHORTLIST_TIERS)[number];

export type EvidenceMatchMethod = "exact" | "normalized" | "paraphrase" | "none" | "unavailable";

export interface RubricCriterion {
  id: string;
  label: string;
  description: string;
  weight: number;
  required: boolean;
}

export interface CriterionEvaluation {
  criterionId: string;
  label: string;
  weight: number;
  required: boolean;
  matchStatus: MatchStatus;
  pointsEarned: number;
  verbatimEvidence: string;
  quoteVerified: boolean;
  matchMethod: EvidenceMatchMethod;
  rationale: string;
}

export interface CandidateScreenData {
  candidateName: string;
  currentTitle: string;
  location: string;
  email: string;
  yearsExperience: number;
  executiveSummary: string;
  totalScore: number;
  maxScore: number;
  tier: ShortlistTier;
  missingMustHaves: string[];
  verifiedEvidenceCount: number;
  evidencedCriteriaCount: number;
  criteriaResults: CriterionEvaluation[];
  interviewQuestions: string[];
}

export interface ScreenMeta {
  fileName: string;
  mimeType: AllowedMimeType;
  model: string;
  processingMs: number;
  sourceCharsExtracted: number;
}

export interface ScreenApiSuccessResponse {
  data: CandidateScreenData;
  meta: ScreenMeta;
}

export interface ScreenApiErrorResponse {
  error: string;
  code:
    | "INVALID_INPUT"
    | "MISSING_API_KEY"
    | "INVALID_API_KEY"
    | "RATE_LIMITED"
    | "SCREEN_FAILED";
}

export interface ScreenedCandidateRecord {
  id: string;
  fileName: string;
  fileSizeBytes: number;
  status: "queued" | "processing" | "done" | "error";
  errorMessage?: string;
  result?: CandidateScreenData;
  meta?: ScreenMeta;
  screenedAt: string;
}

export const DEFAULT_JOB_TITLE = "Senior Full-Stack Engineer (TypeScript & Next.js)";

export const DEFAULT_RUBRIC: RubricCriterion[] = [
  {
    id: "c1",
    label: "TypeScript & Next.js (4+ yrs)",
    description: "Production TypeScript, React, and Next.js App Router experience shipping web apps.",
    weight: 30,
    required: true,
  },
  {
    id: "c2",
    label: "PostgreSQL & API Architecture",
    description: "Designing relational schemas, REST/RPC APIs, authentication, and server-side validation.",
    weight: 25,
    required: true,
  },
  {
    id: "c3",
    label: "Cloud Deploy & CI/CD",
    description: "Deploying production apps via Vercel, AWS/GCP, Docker, and automated CI pipelines.",
    weight: 20,
    required: false,
  },
  {
    id: "c4",
    label: "B2B SaaS Product Ownership",
    description: "End-to-end delivery of customer-facing B2B SaaS features, billing, or multi-tenant workflows.",
    weight: 15,
    required: false,
  },
  {
    id: "c5",
    label: "Testing & Web Performance",
    description: "Automated testing (Playwright, Vitest/Jest) and measurable latency or Core Web Vitals gains.",
    weight: 10,
    required: false,
  },
];
