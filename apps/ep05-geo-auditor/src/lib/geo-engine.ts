export type GeoPillarId =
  | "entity_clarity"
  | "verifiable_stats"
  | "faq_structure"
  | "structured_schema"
  | "citability_comparison";

export interface RawGeminiPillar {
  id: GeoPillarId;
  label: string;
  signalStrength: number; // 0..20 raw model assessment before deterministic lock
  status: "strong" | "weak" | "missing";
  evidenceQuote: string;
  recommendation: string;
}

export interface GeoPillarResult {
  id: GeoPillarId;
  label: string;
  score: number;
  maxScore: number;
  status: "strong" | "weak" | "missing";
  evidenceQuote: string;
  evidenceVerified: boolean;
  deterministicNotes: string;
  recommendation: string;
}

export interface GeoFix {
  priority: "high" | "medium" | "low";
  section: string;
  issue: string;
  rewriteSuggestion: string;
}

export interface GeoAuditResponse {
  brandName: string;
  geoScore: number;
  grade: "A" | "B" | "C" | "D" | "F";
  latencyMs: number;
  model: string;
  wordCount: number;
  hasSchemaInSource: boolean;
  hasPricingInSource: boolean;
  hasFaqInSource: boolean;
  pillars: GeoPillarResult[];
  hallucinationChecks: {
    totalClaims: number;
    verifiedQuotes: number;
    rejectedQuotes: number;
  };
  fixes: GeoFix[];
  generatedAssets: {
    jsonLd: string;
    llmsTxt: string;
  };
}

export interface RawGeminiAuditPayload {
  brandName: string;
  pillars: RawGeminiPillar[];
  fixes: GeoFix[];
  generatedAssets: {
    jsonLd: string;
    llmsTxt: string;
  };
}

const PILLAR_ORDER: Array<{ id: GeoPillarId; label: string }> = [
  { id: "entity_clarity", label: "Entity & Category Clarity" },
  { id: "verifiable_stats", label: "Verifiable Stats & Proof" },
  { id: "faq_structure", label: "Direct Q&A / FAQ Structure" },
  { id: "structured_schema", label: "Structured Schema / JSON-LD" },
  { id: "citability_comparison", label: "Pricing & Comparison Citability" },
];

function normalizeForMatch(input: string): string {
  return input
    .toLowerCase()
    .replace(/[`*_#>"'“”‘’]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function verifyQuoteInSource(quote: string, sourceText: string): boolean {
  const cleanQuote = normalizeForMatch(quote);
  if (cleanQuote.length < 10) {
    return false;
  }
  const cleanSource = normalizeForMatch(sourceText);
  if (cleanSource.includes(cleanQuote)) {
    return true;
  }
  // Fallback: check first 40 normalized chars in case of minor trailing punctuation
  const prefix = cleanQuote.slice(0, 40).trim();
  return prefix.length >= 16 && cleanSource.includes(prefix);
}

export function computeDeterministicGrade(score: number): "A" | "B" | "C" | "D" | "F" {
  if (score >= 85) return "A";
  if (score >= 70) return "B";
  if (score >= 50) return "C";
  if (score >= 30) return "D";
  return "F";
}

export function verifyAndScoreGeoAudit(
  raw: RawGeminiAuditPayload,
  sourceText: string,
  latencyMs: number,
  model: string
): GeoAuditResponse {
  const wordCount = sourceText.trim().split(/\s+/).filter(Boolean).length;
  const hasSchemaInSource =
    /application\/ld\+json|"@context"\s*:\s*"https?:\/\/schema\.org"|llms\.txt/i.test(
      sourceText
    );
  const hasPricingInSource =
    /\$\s?\d+|\d+\s?(?:usd|eur)\b|\/\s?(?:mo|month|yr|year)\b|per month/i.test(
      sourceText
    );
  const hasFaqInSource =
    /\bfaq\b|frequently asked questions|(?:^|\n).{8,}\?\s*\r?\n+[^#\-\n]{20,}/i.test(
      sourceText
    );

  let verifiedQuotes = 0;
  let rejectedQuotes = 0;

  const pillars: GeoPillarResult[] = PILLAR_ORDER.map(({ id, label }) => {
    const found = raw.pillars?.find((p) => p.id === id);
    const quote = (found?.evidenceQuote ?? "").trim();
    const hasQuote = quote.length > 0 && quote.toLowerCase() !== "none";
    const evidenceVerified = hasQuote ? verifyQuoteInSource(quote, sourceText) : false;

    if (hasQuote) {
      if (evidenceVerified) verifiedQuotes += 1;
      else rejectedQuotes += 1;
    }

    // Clamp model's signalStrength to 0..20, then apply deterministic guardrails
    const rawStrength = Math.max(0, Math.min(20, Math.round(found?.signalStrength ?? 0)));
    let score = rawStrength;
    let deterministicNotes = "Verified against source text.";

    if (!hasQuote || !evidenceVerified) {
      // If AI claimed a quote that does not exist in source, zero out unverified claim bonus
      score = Math.min(score, hasQuote ? 4 : 6);
      deterministicNotes = hasQuote
        ? "Quote rejected: snippet not found verbatim in source."
        : "No verbatim evidence found in source.";
    }

    // Hard structural checks per pillar so AI cannot hallucinate high scores on empty pages
    if (id === "structured_schema" && !hasSchemaInSource) {
      score = Math.min(score, 4);
      deterministicNotes = "No JSON-LD schema.org or llms.txt block detected.";
    }
    if (id === "faq_structure" && !hasFaqInSource) {
      score = Math.min(score, 6);
      deterministicNotes = "No explicit FAQ or Q&A section detected.";
    }
    if (id === "citability_comparison" && !hasPricingInSource) {
      score = Math.min(score, 6);
      deterministicNotes = "No concrete pricing tiers ($/mo) detected.";
    }

    const status: "strong" | "weak" | "missing" =
      score >= 15 ? "strong" : score >= 8 ? "weak" : "missing";

    return {
      id,
      label,
      score,
      maxScore: 20,
      status,
      evidenceQuote: hasQuote ? quote : "None detected",
      evidenceVerified,
      deterministicNotes,
      recommendation:
        found?.recommendation?.trim() ||
        "Add explicit, verifiable facts and structured markup for this pillar.",
    };
  });

  const geoScore = pillars.reduce((sum, p) => sum + p.score, 0);
  const grade = computeDeterministicGrade(geoScore);

  return {
    brandName: raw.brandName?.trim() || "Unknown Brand",
    geoScore,
    grade,
    latencyMs,
    model,
    wordCount,
    hasSchemaInSource,
    hasPricingInSource,
    hasFaqInSource,
    pillars,
    hallucinationChecks: {
      totalClaims: verifiedQuotes + rejectedQuotes,
      verifiedQuotes,
      rejectedQuotes,
    },
    fixes: Array.isArray(raw.fixes) ? raw.fixes.slice(0, 6) : [],
    generatedAssets: {
      jsonLd: raw.generatedAssets?.jsonLd ?? "{}",
      llmsTxt: raw.generatedAssets?.llmsTxt ?? "",
    },
  };
}

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildGeoCsv(result: GeoAuditResponse): string {
  const header = [
    "Brand",
    "Total_GEO_Score",
    "Grade",
    "Pillar",
    "Score",
    "Max_Score",
    "Status",
    "Evidence_Verified",
    "Evidence_Quote",
    "Deterministic_Notes",
    "Recommendation",
  ];
  const rows = result.pillars.map((p) =>
    [
      result.brandName,
      result.geoScore,
      result.grade,
      p.label,
      p.score,
      p.maxScore,
      p.status,
      p.evidenceVerified ? "VERIFIED" : "UNVERIFIED",
      p.evidenceQuote,
      p.deterministicNotes,
      p.recommendation,
    ]
      .map(escapeCsvCell)
      .join(",")
  );
  // Prepend UTF-8 BOM (\uFEFF) per RFC 4180 + Excel compatibility
  return `\uFEFF${[header.join(","), ...rows].join("\r\n")}\r\n`;
}

export function buildGeoMarkdownReport(result: GeoAuditResponse): string {
  const lines: string[] = [
    `# GEO Visibility Audit — ${result.brandName}`,
    "",
    `- **Deterministic GEO Score:** ${result.geoScore}/100 (Grade ${result.grade})`,
    `- **Model:** ${result.model} (${(result.latencyMs / 1000).toFixed(2)}s)`,
    `- **Citation Verification:** ${result.hallucinationChecks.verifiedQuotes}/${result.hallucinationChecks.totalClaims} quotes verified verbatim`,
    "",
    "## Pillar Breakdown",
    ...result.pillars.map(
      (p) =>
        `### ${p.label} — ${p.score}/${p.maxScore} (${p.status.toUpperCase()})\n- **Evidence:** ${p.evidenceVerified ? "Verified" : "Unverified"} — "${p.evidenceQuote}"\n- **Rule Check:** ${p.deterministicNotes}\n- **Fix:** ${p.recommendation}\n`
    ),
    "## Prioritized Fixes",
    ...result.fixes.map(
      (f, idx) =>
        `${idx + 1}. **[${f.priority.toUpperCase()}] ${f.section}:** ${f.issue}\n   - *Suggested Rewrite:* ${f.rewriteSuggestion}`
    ),
    "",
    "## Generated JSON-LD",
    "```html",
    result.generatedAssets.jsonLd,
    "```",
    "",
    "## Generated llms.txt",
    "```markdown",
    result.generatedAssets.llmsTxt,
    "```",
  ];
  return lines.join("\n");
}
