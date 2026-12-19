import type {
  ContractFinding,
  QuoteMatchMethod,
  RiskLevel,
  RiskSeverity,
} from "@/types/contract";

function normalizeForMatch(input: string): string {
  return input
    .toLowerCase()
    .replace(/[\u2018\u2019\u201C\u201D]/g, "'")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[^a-z0-9$%.,;:'"\-/\s]/g, " ")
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
 * Deterministic Verbatim Clause Grounding Engine.
 * Prevents LLM legal hallucinations by checking every returned quote against
 * the actual source contract text before displaying a "Verified Quote" badge.
 */
export function verifyQuoteAgainstSource(
  quote: string,
  sourceText: string
): { quoteVerified: boolean; matchMethod: QuoteMatchMethod } {
  const cleanQuote = quote.trim();
  const cleanSource = sourceText.trim();

  if (!cleanQuote) {
    return { quoteVerified: false, matchMethod: "paraphrase" };
  }

  if (cleanSource.length < 40) {
    return { quoteVerified: false, matchMethod: "unavailable" };
  }

  // 1. Exact case-insensitive substring check
  if (cleanSource.toLowerCase().includes(cleanQuote.toLowerCase())) {
    return { quoteVerified: true, matchMethod: "exact" };
  }

  // 2. Whitespace & smart-punctuation normalized substring check
  const normSource = normalizeForMatch(cleanSource);
  const normQuote = normalizeForMatch(cleanQuote);

  if (normQuote.length >= 16 && normSource.includes(normQuote)) {
    return { quoteVerified: true, matchMethod: "exact" };
  }

  // 3. Sliding-window contiguous span check (tolerates minor PDF line-break / hyphen splits)
  const quoteWords = tokenizeWords(cleanQuote);
  const sourceWords = tokenizeWords(cleanSource);

  if (quoteWords.length >= 5 && sourceWords.length >= quoteWords.length) {
    const windowSize = Math.min(sourceWords.length, Math.ceil(quoteWords.length * 1.35));
    const quoteSet = new Set(quoteWords);
    let bestOverlap = 0;

    // Fast pre-index of anchor positions where first or second meaningful quote word appears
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

    if (bestOverlap >= 0.82) {
      return { quoteVerified: true, matchMethod: "normalized" };
    }
  }

  return { quoteVerified: false, matchMethod: "paraphrase" };
}

const SEVERITY_WEIGHTS: Record<RiskSeverity, number> = {
  High: 24,
  Medium: 12,
  Low: 4,
  Safe: 0,
};

/**
 * Deterministic server-side Risk Score calculation (never relies on LLM arithmetic).
 */
export function calculateDeterministicRiskScore(findings: ContractFinding[]): {
  riskScore: number;
  riskLevel: RiskLevel;
} {
  let raw = 0;
  for (const item of findings) {
    raw += SEVERITY_WEIGHTS[item.severity] ?? 0;
  }
  const riskScore = Math.min(100, Math.max(0, raw));

  let riskLevel: RiskLevel = "Low";
  if (riskScore >= 70) riskLevel = "Critical";
  else if (riskScore >= 45) riskLevel = "High";
  else if (riskScore >= 20) riskLevel = "Medium";

  return { riskScore, riskLevel };
}
