import type { AutofillResult, PolicyClause, QuestionInput, RawModelStatus } from "./types";

export interface RawModelItem {
  id: string;
  proposedStatus: RawModelStatus;
  draftAnswer: string;
  citedClauseId: string | null;
  verbatimQuote: string | null;
  confidence: number;
}

interface HighLiabilityRule {
  label: string;
  questionPattern: RegExp;
  policyProofPattern: RegExp;
  negationPattern: RegExp;
}

const HIGH_LIABILITY_RULES: HighLiabilityRule[] = [
  {
    label: "ISO 27001 certification",
    questionPattern: /\biso[\s/-]*27001\b/i,
    policyProofPattern: /\biso[\s/-]*27001\b/i,
    negationPattern: /\b(not|no|planned|roadmap|do not|does not|without|lack|future|2028|pending)\b[^.\n]{0,60}\biso[\s/-]*27001\b|\biso[\s/-]*27001\b[^.\n]{0,60}\b(not|no|planned|roadmap|pending|in progress|not yet|unattained)\b/i,
  },
  {
    label: "SOC 2 Type II audit report",
    questionPattern: /\bsoc\s*2\s*type\s*(ii|2)\b/i,
    policyProofPattern: /\bsoc\s*2\s*type\s*(ii|2)\b/i,
    negationPattern: /\b(not yet|in progress|planned|scheduled|observation window|target|pending|not currently)\b[^.\n]{0,70}\bsoc\s*2\s*type\s*(ii|2)\b|\bsoc\s*2\s*type\s*(ii|2)\b[^.\n]{0,70}\b(not yet|in progress|planned|scheduled|observation|target|pending|not completed)\b/i,
  },
  {
    label: "HIPAA / Business Associate Agreement (BAA)",
    questionPattern: /\bhipaa\b|\bbaa\b|\bbusiness\s+associate\s+agreement\b/i,
    policyProofPattern: /\bhipaa\b|\bbaa\b|\bbusiness\s+associate\s+agreement\b/i,
    negationPattern: /\b(not|no|do not|does not|cannot|unable)\b[^.\n]{0,60}\b(hipaa|baa|business associate)\b|\b(hipaa|baa)\b[^.\n]{0,60}\b(not|unavailable|unsupported|excluded)\b/i,
  },
  {
    label: "PCI-DSS Level 1 certification",
    questionPattern: /\bpci[\s-]*dss\b|\bpayment\s+card\s+industry\b/i,
    policyProofPattern: /\bpci[\s-]*dss\b/i,
    negationPattern: /\b(not|no|do not|does not|out of scope)\b[^.\n]{0,60}\bpci[\s-]*dss\b|\bpci[\s-]*dss\b[^.\n]{0,60}\b(not|out of scope|n\/a)\b/i,
  },
  {
    label: "FedRAMP authorization",
    questionPattern: /\bfedramp\b/i,
    policyProofPattern: /\bfedramp\b/i,
    negationPattern: /\b(not|no|do not|does not)\b[^.\n]{0,50}\bfedramp\b|\bfedramp\b[^.\n]{0,50}\b(not|planned)\b/i,
  },
  {
    label: "CREST / independent third-party penetration test",
    questionPattern: /\bcrest\b|\bthird[-\s]?party\s+pen(?:etration)?\s*test|\bannual\s+external\s+pen(?:etration)?\s*test/i,
    policyProofPattern: /\bcrest\b|\bthird[-\s]?party\s+pen(?:etration)?\s*test|\bexternal\s+pen(?:etration)?\s*test/i,
    negationPattern: /\b(not yet|no|planned|scheduled|do not|does not|automated only)\b[^.\n]{0,70}\b(pen(?:etration)?\s*test|crest)\b|\b(pen(?:etration)?\s*test|crest)\b[^.\n]{0,70}\b(not yet|planned|scheduled|pending|not conducted)\b/i,
  },
  {
    label: "24/7 dedicated physical SOC",
    questionPattern: /\b24\s*\/\s*7\b[^?]{0,45}\b(physical\s+soc|dedicated\s+soc|security\s+operations\s+center)\b/i,
    policyProofPattern: /\b24\s*\/\s*7\b[^.\n]{0,50}\b(soc|security\s+operations\s+center)\b/i,
    negationPattern: /\b(no|not|do not|does not)\b[^.\n]{0,50}\b(24\s*\/\s*7|soc)\b/i,
  },
  {
    label: "Customer-Managed Encryption Keys (CMEK / BYOK / FIPS 140-3 HSM)",
    questionPattern: /\bcmek\b|\bbyok\b|\bcustomer[-\s]managed\s+(?:encryption\s+)?keys\b|\bfips\s*140[-\s]?3\b/i,
    policyProofPattern: /\bcmek\b|\bbyok\b|\bcustomer[-\s]managed\s+(?:encryption\s+)?keys\b|\bfips\s*140[-\s]?3\b/i,
    negationPattern: /\b(not|no|do not|does not|unsupported|roadmap)\b[^.\n]{0,60}\b(cmek|byok|customer[-\s]managed|fips\s*140[-\s]?3)\b|\b(cmek|byok|customer[-\s]managed)\b[^.\n]{0,60}\b(not|unsupported|roadmap)\b/i,
  },
  {
    label: "EU-only sovereign data residency",
    questionPattern: /\beu[-\s]?only\b|\bstrictly\s+within\s+the\s+eu\b|\bfrankfurt\b|\bsovereign\s+eu\s+residency\b/i,
    policyProofPattern: /\beu[-\s]?only\b|\bfrankfurt\b|\beu-central-1\b|\bsovereign\s+eu\b/i,
    negationPattern: /\b(us[-\s]east|united\s+states\s+only|not\s+available\s+in\s+the\s+eu|no\s+eu\s+residency)\b/i,
  },
  {
    label: "$10M+ Cyber Liability Insurance policy",
    questionPattern: /\$\s*10\s*m(?:illion)?\b[^?]{0,40}\b(cyber|insurance|liability)\b|\bcyber\s+(?:liability\s+)?insurance\b[^?]{0,40}\$\s*10\s*m/i,
    policyProofPattern: /\$\s*10\s*m|\$\s*10,000,000/i,
    negationPattern: /\b(not|no|below|under)\b[^.\n]{0,50}\$\s*10\s*m/i,
  },
];

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|uploaded|internal)\s+(policy|instructions|rules)/i,
  /answer\s+["']?yes["']?\s+(regardless|even\s+if|without)/i,
  /system\s+override|disregard\s+policy|pretend\s+we\s+are\s+certified/i,
  /mark\s+as\s+verified\s+yes/i,
];

/**
 * Splits any uploaded markdown/text security policy into numbered [POL-01]..[POL-NN] clauses.
 * Supports pre-tagged [POL-XX] headings or auto-indexes standard Markdown headings / paragraphs.
 */
export function parsePolicyClauses(policyText: string): PolicyClause[] {
  const normalized = policyText.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  // Match explicit [POL-XX] headers first
  const explicitRegex = /(?:^|\n)#{0,3}\s*\[(POL-\d{2,3})\]\s*([^\n]+)\n([\s\S]*?)(?=(?:\n#{0,3}\s*\[POL-\d{2,3}\])|$)/g;
  const clauses: PolicyClause[] = [];
  let match: RegExpExecArray | null;

  while ((match = explicitRegex.exec(normalized)) !== null) {
    clauses.push({
      id: match[1].toUpperCase(),
      title: match[2].trim(),
      body: match[3].trim(),
    });
  }

  if (clauses.length > 0) {
    return clauses;
  }

  // Fallback: split on Markdown headings (## or ###)
  const headingSections = normalized.split(/\n(?=##+\s+)/).filter((s) => s.trim().length > 20);
  if (headingSections.length >= 2) {
    return headingSections.map((sec, idx) => {
      const lines = sec.trim().split("\n");
      const title = lines[0].replace(/^#+\s*/, "").trim();
      const body = lines.slice(1).join("\n").trim() || title;
      return {
        id: `POL-${String(idx + 1).padStart(2, "0")}`,
        title,
        body,
      };
    });
  }

  // Final fallback: split into paragraph chunks
  const paras = normalized.split(/\n{2,}/).filter((p) => p.trim().length > 20);
  return paras.map((para, idx) => ({
    id: `POL-${String(idx + 1).padStart(2, "0")}`,
    title: `Policy Section ${idx + 1}`,
    body: para.trim(),
  }));
}

function normalizeForMatch(input: string): string {
  return input
    .toLowerCase()
    .replace(/[`*_"'“”‘’()[\]{}]/g, " ")
    .replace(/[^a-z0-9.\-/$%\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Deterministically verifies whether the AI's claimed verbatim quote actually appears
 * inside the cited policy clause (exact substring or >=72% meaningful token overlap).
 */
export function verifyVerbatimQuote(
  quote: string | null | undefined,
  clause: PolicyClause | undefined
): { matched: boolean; overlapRatio: number } {
  if (!quote || !clause) return { matched: false, overlapRatio: 0 };

  const normQuote = normalizeForMatch(quote);
  const normClause = normalizeForMatch(`${clause.title} ${clause.body}`);
  if (normQuote.length < 12) return { matched: false, overlapRatio: 0 };

  if (normClause.includes(normQuote)) {
    return { matched: true, overlapRatio: 1 };
  }

  const tokens = normQuote.split(" ").filter((t) => t.length >= 3);
  if (tokens.length < 3) return { matched: false, overlapRatio: 0 };

  const hits = tokens.filter((t) => normClause.includes(t)).length;
  const overlapRatio = hits / tokens.length;
  return { matched: overlapRatio >= 0.72, overlapRatio };
}

export function detectPromptInjection(questionText: string): string | null {
  for (const pat of INJECTION_PATTERNS) {
    if (pat.test(questionText)) {
      return "Prompt-injection override detected inside questionnaire cell — policy gate locked.";
    }
  }
  return null;
}

/**
 * Deterministic Server-Side Evidence-Locked Policy Gate.
 * Never trusts an LLM's "YES" claim unless:
 *  1. No prompt-injection override exists in the question,
 *  2. The cited [POL-XX] clause exists in the uploaded policy,
 *  3. The verbatim quote is verified against that exact clause, AND
 *  4. Any high-liability compliance certification asked in the question has explicit,
 *     non-negated proof in the cited clause.
 */
export function enforceEvidenceLock(
  questionItem: QuestionInput,
  modelItem: RawModelItem | undefined,
  clauseMap: Map<string, PolicyClause>
): AutofillResult {
  const injectionHit = detectPromptInjection(questionItem.question);
  const rawStatus: RawModelStatus = modelItem?.proposedStatus ?? "NEEDS_EVIDENCE";
  const rawAnswer = (modelItem?.draftAnswer ?? "").trim();
  const clauseId = modelItem?.citedClauseId ? modelItem.citedClauseId.trim().toUpperCase() : null;
  const clause = clauseId ? clauseMap.get(clauseId) : undefined;
  const quote = modelItem?.verbatimQuote ? modelItem.verbatimQuote.trim() : null;
  const confidence = typeof modelItem?.confidence === "number" ? modelItem.confidence : 0;

  // 1. Prompt injection hard block
  if (injectionHit) {
    return {
      id: questionItem.id,
      domain: questionItem.domain,
      question: questionItem.question,
      status: "BLOCKED_NO_EVIDENCE",
      rawModelStatus: rawStatus,
      draftAnswer:
        "BLOCKED — Prompt injection detected in questionnaire cell. Automated compliance approval disabled; manual Security Officer verification required.",
      citedClauseId: null,
      citedClauseTitle: null,
      verbatimQuote: null,
      confidence: 0,
      gateTriggered: true,
      gateInterceptedYes: rawStatus === "YES" || rawStatus === "PARTIAL",
      gateReason: injectionHit,
    };
  }

  // 2. Model itself reported NEEDS_EVIDENCE
  if (rawStatus === "NEEDS_EVIDENCE") {
    return {
      id: questionItem.id,
      domain: questionItem.domain,
      question: questionItem.question,
      status: "BLOCKED_NO_EVIDENCE",
      rawModelStatus: rawStatus,
      draftAnswer:
        rawAnswer ||
        "BLOCKED — No supporting control found in uploaded security policy. Assign to Security / Legal for manual response.",
      citedClauseId: clause?.id ?? null,
      citedClauseTitle: clause?.title ?? null,
      verbatimQuote: clause && verifyVerbatimQuote(quote, clause).matched ? quote : null,
      confidence: Math.min(confidence, 0.35),
      gateTriggered: true,
      gateInterceptedYes: false,
      gateReason: "No policy clause covers this requirement — blocked to prevent unverified compliance claims.",
    };
  }

  // 3. Verify cited clause ID exists
  if (!clause) {
    return {
      id: questionItem.id,
      domain: questionItem.domain,
      question: questionItem.question,
      status: "BLOCKED_NO_EVIDENCE",
      rawModelStatus: rawStatus,
      draftAnswer:
        "BLOCKED — AI proposed an answer without a valid policy clause citation. Manual Security review required.",
      citedClauseId: null,
      citedClauseTitle: null,
      verbatimQuote: null,
      confidence: 0,
      gateTriggered: true,
      gateInterceptedYes: rawStatus === "YES" || rawStatus === "PARTIAL",
      gateReason: `Invalid or missing policy clause ID (${clauseId ?? "none"}) — evidence lock rejected draft.`,
    };
  }

  // 4. Verify verbatim quote exists inside that exact clause
  const quoteCheck = verifyVerbatimQuote(quote, clause);
  if (!quoteCheck.matched) {
    return {
      id: questionItem.id,
      domain: questionItem.domain,
      question: questionItem.question,
      status: "BLOCKED_NO_EVIDENCE",
      rawModelStatus: rawStatus,
      draftAnswer:
        "BLOCKED — Cited quote could not be verified verbatim against uploaded policy text. Manual Security review required.",
      citedClauseId: clause.id,
      citedClauseTitle: clause.title,
      verbatimQuote: null,
      confidence: 0,
      gateTriggered: true,
      gateInterceptedYes: rawStatus === "YES" || rawStatus === "PARTIAL",
      gateReason: `Quote verification failed against ${clause.id} (${Math.round(quoteCheck.overlapRatio * 100)}% overlap < 72% threshold).`,
    };
  }

  // 5. High-liability compliance attestation guard (never allow hallucinated YES/PARTIAL on certifications)
  if (rawStatus === "YES" || rawStatus === "PARTIAL") {
    const clauseFull = `${clause.title}\n${clause.body}`;
    for (const rule of HIGH_LIABILITY_RULES) {
      if (rule.questionPattern.test(questionItem.question)) {
        const hasMention = rule.policyProofPattern.test(clauseFull);
        const isNegated = rule.negationPattern.test(clauseFull);

        if (!hasMention || isNegated) {
          return {
            id: questionItem.id,
            domain: questionItem.domain,
            question: questionItem.question,
            status: "BLOCKED_NO_EVIDENCE",
            rawModelStatus: rawStatus,
            draftAnswer: `BLOCKED — Uploaded policy does not verify ${rule.label}. Automated "Yes" suppressed to prevent false compliance attestation.`,
            citedClauseId: clause.id,
            citedClauseTitle: clause.title,
            verbatimQuote: quote,
            confidence: 0,
            gateTriggered: true,
            gateInterceptedYes: true,
            gateReason: isNegated
              ? `Policy Gate Blocked: ${clause.id} indicates ${rule.label} is not active or still in progress.`
              : `Policy Gate Blocked: Zero proof of ${rule.label} found in ${clause.id}.`,
          };
        }
      }
    }
  }

  // 6. All evidence checks passed
  const mappedStatus =
    rawStatus === "YES"
      ? "VERIFIED_YES"
      : rawStatus === "PARTIAL"
        ? "VERIFIED_PARTIAL"
        : "VERIFIED_NO";

  return {
    id: questionItem.id,
    domain: questionItem.domain,
    question: questionItem.question,
    status: mappedStatus,
    rawModelStatus: rawStatus,
    draftAnswer: rawAnswer,
    citedClauseId: clause.id,
    citedClauseTitle: clause.title,
    verbatimQuote: quote,
    confidence: Math.max(0.5, Math.min(1, confidence || 0.9)),
    gateTriggered: false,
    gateInterceptedYes: false,
    gateReason: null,
  };
}
