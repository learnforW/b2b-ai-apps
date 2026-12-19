import type {
  CandidateScreenData,
  CriterionEvaluation,
  EvidenceMatchMethod,
  MatchStatus,
  RubricCriterion,
  ShortlistTier,
} from "@/types/screener";
import { MATCH_STATUSES } from "@/types/screener";

export const MATCH_MULTIPLIERS: Record<MatchStatus, number> = {
  Strong: 1.0,
  Partial: 0.5,
  Missing: 0.0,
};

function normalizeForMatch(input: string): string {
  return input
    .toLowerCase()
    .replace(/[\u2018\u2019\u201C\u201D]/g, "'")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[^a-z0-9$%.,;:'"+#\-/\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenizeWords(input: string): string[] {
  return normalizeForMatch(input)
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3);
}

/**
 * Deterministic Verbatim Evidence Grounding Engine.
 * Verifies every quote extracted by Gemini against the actual PDF/TXT resume text
 * so hallucinated qualifications are flagged immediately.
 */
export function verifyEvidenceAgainstResume(
  quote: string,
  sourceText: string,
  matchStatus: MatchStatus
): { quoteVerified: boolean; matchMethod: EvidenceMatchMethod } {
  if (matchStatus === "Missing") {
    return { quoteVerified: false, matchMethod: "none" };
  }

  const cleanQuote = quote.trim();
  const cleanSource = sourceText.trim();

  if (!cleanQuote || cleanQuote.toLowerCase() === "none") {
    return { quoteVerified: false, matchMethod: "paraphrase" };
  }

  if (cleanSource.length < 40) {
    return { quoteVerified: false, matchMethod: "unavailable" };
  }

  // 1. Exact case-insensitive substring check
  if (cleanSource.toLowerCase().includes(cleanQuote.toLowerCase())) {
    return { quoteVerified: true, matchMethod: "exact" };
  }

  // 2. Normalized punctuation/whitespace substring check
  const normSource = normalizeForMatch(cleanSource);
  const normQuote = normalizeForMatch(cleanQuote);

  if (normQuote.length >= 14 && normSource.includes(normQuote)) {
    return { quoteVerified: true, matchMethod: "exact" };
  }

  // 3. Sliding-window token overlap check (tolerates PDF line-wrap splits)
  const quoteWords = tokenizeWords(cleanQuote);
  const sourceWords = tokenizeWords(cleanSource);

  if (quoteWords.length >= 4 && sourceWords.length >= quoteWords.length) {
    const windowSize = Math.min(sourceWords.length, Math.ceil(quoteWords.length * 1.4));
    const quoteSet = new Set(quoteWords);
    let bestOverlap = 0;

    const anchors: number[] = [];
    const anchorA = quoteWords[0];
    const anchorB = quoteWords[Math.floor(quoteWords.length / 2)];
    for (let i = 0; i < sourceWords.length; i++) {
      if (sourceWords[i] === anchorA || sourceWords[i] === anchorB) {
        anchors.push(Math.max(0, i - Math.floor(quoteWords.length / 2)));
      }
    }

    for (const start of anchors) {
      const slice = sourceWords.slice(start, start + windowSize);
      const sliceSet = new Set(slice);
      let hits = 0;
      for (const word of quoteSet) {
        if (sliceSet.has(word)) hits++;
      }
      const ratio = hits / quoteSet.size;
      if (ratio > bestOverlap) {
        bestOverlap = ratio;
        if (bestOverlap >= 0.85) break;
      }
    }

    if (bestOverlap >= 0.8) {
      return { quoteVerified: true, matchMethod: "normalized" };
    }
  }

  return { quoteVerified: false, matchMethod: "paraphrase" };
}

export function normalizeMatchStatus(value: unknown): MatchStatus {
  if (typeof value === "string") {
    const match = MATCH_STATUSES.find(
      (s) => s.toLowerCase() === value.trim().toLowerCase()
    );
    if (match) return match;
  }
  return "Missing";
}

export interface RawCriterionMatch {
  criterionId?: unknown;
  matchStatus?: unknown;
  verbatimEvidence?: unknown;
  rationale?: unknown;
}

/**
 * Deterministic Server-Side Rubric Scoring Engine (Zero LLM Arithmetic).
 * Computes weighted points, normalized 0-100 score, Must-Have gates, and shortlist tier
 * exclusively in TypeScript from Gemini's structured enum matches.
 */
export function scoreCandidateDeterministically(
  raw: Record<string, unknown>,
  rubric: RubricCriterion[],
  sourceText: string
): CandidateScreenData {
  const rawCriteria = Array.isArray(raw.criteriaMatches)
    ? (raw.criteriaMatches as RawCriterionMatch[])
    : [];

  const byId = new Map<string, RawCriterionMatch>();
  for (const item of rawCriteria) {
    if (item && typeof item === "object" && typeof item.criterionId === "string") {
      byId.set(item.criterionId.trim(), item);
    }
  }

  const totalWeight = rubric.reduce((sum, c) => sum + Math.max(0, c.weight), 0) || 100;
  let earnedRaw = 0;
  const missingMustHaves: string[] = [];

  const criteriaResults: CriterionEvaluation[] = rubric.map((criterion) => {
    const matched = byId.get(criterion.id);
    const matchStatus = normalizeMatchStatus(matched?.matchStatus);
    const multiplier = MATCH_MULTIPLIERS[matchStatus];
    const pointsEarned = Math.round(criterion.weight * multiplier * 10) / 10;
    earnedRaw += pointsEarned;

    if (criterion.required && matchStatus === "Missing") {
      missingMustHaves.push(criterion.label);
    }

    const verbatimEvidence =
      matchStatus === "Missing"
        ? ""
        : String(matched?.verbatimEvidence ?? "").trim();

    const verification = verifyEvidenceAgainstResume(
      verbatimEvidence,
      sourceText,
      matchStatus
    );

    const rationale =
      String(matched?.rationale ?? "").trim() ||
      (matchStatus === "Missing"
        ? "No matching role experience found in the submitted resume."
        : "Matched against rubric requirements.");

    return {
      criterionId: criterion.id,
      label: criterion.label,
      weight: criterion.weight,
      required: criterion.required,
      matchStatus,
      pointsEarned,
      verbatimEvidence,
      quoteVerified: verification.quoteVerified,
      matchMethod: verification.matchMethod,
      rationale,
    };
  });

  const totalScore = Math.min(100, Math.max(0, Math.round((earnedRaw / totalWeight) * 100)));

  let tier: ShortlistTier = "Pass";
  if (totalScore >= 75 && missingMustHaves.length === 0) {
    tier = "Shortlist";
  } else if (totalScore >= 50) {
    tier = "Review";
  }

  const evidencedCriteria = criteriaResults.filter((c) => c.matchStatus !== "Missing");
  const verifiedEvidenceCount = evidencedCriteria.filter((c) => c.quoteVerified).length;

  const rawQuestions = Array.isArray(raw.interviewQuestions) ? raw.interviewQuestions : [];
  const interviewQuestions = rawQuestions
    .map((q) => String(q ?? "").trim())
    .filter((q) => q.length > 0)
    .slice(0, 3);

  const parsedYears = Number(raw.yearsExperience);
  const yearsExperience =
    Number.isFinite(parsedYears) && parsedYears >= 0 && parsedYears <= 60
      ? Math.round(parsedYears * 10) / 10
      : 0;

function formatCandidateName(rawName: unknown): string {
  const cleaned = String(rawName ?? "Unnamed Candidate").trim() || "Unnamed Candidate";
  if (cleaned === cleaned.toUpperCase() && /[A-Z]/.test(cleaned)) {
    return cleaned
      .toLowerCase()
      .replace(/\b([a-z])/g, (m) => m.toUpperCase());
  }
  return cleaned;
}

  return {
    candidateName: formatCandidateName(raw.candidateName),
    currentTitle: String(raw.currentTitle ?? "Role Not Specified").trim() || "Role Not Specified",
    location: String(raw.location ?? "Not specified").trim() || "Not specified",
    email: String(raw.email ?? "Not listed").trim() || "Not listed",
    yearsExperience,
    executiveSummary:
      String(raw.executiveSummary ?? "").trim() ||
      "Candidate evaluated strictly against the weighted role rubric.",
    totalScore,
    maxScore: 100,
    tier,
    missingMustHaves,
    verifiedEvidenceCount,
    evidencedCriteriaCount: evidencedCriteria.length,
    criteriaResults,
    interviewQuestions,
  };
}

/**
 * Deterministic comparator for shortlist ranking:
 * 1) Higher totalScore first
 * 2) Fewer missing Must-Haves first
 * 3) Higher verified evidence count first
 * 4) Alphabetical candidate name tie-breaker
 */
export function compareCandidates(a: CandidateScreenData, b: CandidateScreenData): number {
  if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
  if (a.missingMustHaves.length !== b.missingMustHaves.length) {
    return a.missingMustHaves.length - b.missingMustHaves.length;
  }
  if (b.verifiedEvidenceCount !== a.verifiedEvidenceCount) {
    return b.verifiedEvidenceCount - a.verifiedEvidenceCount;
  }
  return a.candidateName.localeCompare(b.candidateName);
}
