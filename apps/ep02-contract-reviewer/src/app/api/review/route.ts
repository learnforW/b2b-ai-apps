import { GoogleGenAI, Type, type Schema } from "@google/genai";
import { NextResponse } from "next/server";
import {
  calculateDeterministicRiskScore,
  verifyQuoteAgainstSource,
} from "@/lib/grounding";
import { extractTextFromPdfBuffer } from "@/lib/pdf-text";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  ALLOWED_MIME_TYPES,
  CLAUSE_CATEGORIES,
  DOCUMENT_TYPES,
  MAX_FILE_SIZE_BYTES,
  MAX_FILE_SIZE_LABEL,
  MAX_TEXT_CHARS,
  RISK_SEVERITIES,
  type AllowedMimeType,
  type ClauseCategory,
  type ContractFinding,
  type ContractReviewData,
  type DocumentType,
  type ReviewApiErrorResponse,
  type ReviewApiSuccessResponse,
  type RiskSeverity,
} from "@/types/contract";

export const runtime = "nodejs";
export const maxDuration = 30;

const contractReviewSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    documentTitle: {
      type: Type.STRING,
      description: "Exact title of the legal agreement (e.g., Master Services Agreement).",
    },
    documentType: {
      type: Type.STRING,
      enum: [...DOCUMENT_TYPES],
      description: "Agreement classification.",
    },
    counterparty: {
      type: Type.STRING,
      description: "Primary counterparty company name sending or enforcing the agreement.",
    },
    effectiveDate: {
      type: Type.STRING,
      description: "Effective date formatted as YYYY-MM-DD or 'Not specified'.",
    },
    governingLaw: {
      type: Type.STRING,
      description: "Governing state/country jurisdiction (e.g., State of Delaware).",
    },
    executiveSummary: {
      type: Type.STRING,
      description:
        "Concise 2-sentence plain-English business summary highlighting the biggest risks.",
    },
    findings: {
      type: Type.ARRAY,
      description:
        "Ordered list of key clauses (High risk first, then Medium, Low, and 1 Safe baseline clause).",
      items: {
        type: Type.OBJECT,
        properties: {
          clauseTitle: {
            type: Type.STRING,
            description: "Short scannable title of the risk or clause (4-8 words).",
          },
          category: {
            type: Type.STRING,
            enum: [...CLAUSE_CATEGORIES],
            description: "Legal risk category.",
          },
          severity: {
            type: Type.STRING,
            enum: [...RISK_SEVERITIES],
            description: "Risk level: High, Medium, Low, or Safe.",
          },
          sectionRef: {
            type: Type.STRING,
            description: "Exact section number from the contract (e.g., Section 7.2).",
          },
          verbatimQuote: {
            type: Type.STRING,
            description:
              "EXACT word-for-word sentence or clause excerpt copied verbatim from the source contract without paraphrasing.",
          },
          whyItMatters: {
            type: Type.STRING,
            description:
              "1-2 crisp sentences explaining the commercial or financial exposure to a small business.",
          },
          suggestedRedline: {
            type: Type.STRING,
            description:
              "Practical, balanced replacement clause language ready to propose in negotiation (or 'No change needed — standard balanced language.' for Safe clauses).",
          },
        },
        required: [
          "clauseTitle",
          "category",
          "severity",
          "sectionRef",
          "verbatimQuote",
          "whyItMatters",
          "suggestedRedline",
        ],
      },
    },
  },
  required: [
    "documentTitle",
    "documentType",
    "counterparty",
    "effectiveDate",
    "governingLaw",
    "executiveSummary",
    "findings",
  ],
};

function jsonError(
  status: number,
  code: ReviewApiErrorResponse["code"],
  error: string,
  headers?: HeadersInit
) {
  return NextResponse.json<ReviewApiErrorResponse>({ error, code }, { status, headers });
}

function isAllowedMimeType(mime: string): mime is AllowedMimeType {
  return (ALLOWED_MIME_TYPES as readonly string[]).includes(mime);
}

function normalizeDocType(value: unknown): DocumentType {
  if (typeof value === "string") {
    const match = DOCUMENT_TYPES.find(
      (t) => t.toLowerCase() === value.trim().toLowerCase()
    );
    if (match) return match;
  }
  return "Other";
}

function normalizeCategory(value: unknown): ClauseCategory {
  if (typeof value === "string") {
    const match = CLAUSE_CATEGORIES.find(
      (c) => c.toLowerCase() === value.trim().toLowerCase()
    );
    if (match) return match;
  }
  return "Other";
}

function normalizeSeverity(value: unknown): RiskSeverity {
  if (typeof value === "string") {
    const match = RISK_SEVERITIES.find(
      (s) => s.toLowerCase() === value.trim().toLowerCase()
    );
    if (match) return match;
  }
  return "Medium";
}

const SEVERITY_ORDER: Record<RiskSeverity, number> = {
  High: 0,
  Medium: 1,
  Low: 2,
  Safe: 3,
};

function normalizeAndGroundReview(
  raw: Record<string, unknown>,
  sourceText: string
): ContractReviewData {
  const rawFindings = Array.isArray(raw.findings) ? raw.findings : [];

  const findings: ContractFinding[] = rawFindings
    .filter((item): item is Record<string, unknown> =>
      Boolean(item && typeof item === "object")
    )
    .map((item, idx) => {
      const severity = normalizeSeverity(item.severity);
      const verbatimQuote = String(item.verbatimQuote ?? "").trim();
      const verification = verifyQuoteAgainstSource(verbatimQuote, sourceText);

      return {
        id: `rf-${idx + 1}`,
        clauseTitle: String(item.clauseTitle ?? "Flagged Clause").trim() || "Flagged Clause",
        category: normalizeCategory(item.category),
        severity,
        sectionRef: String(item.sectionRef ?? "General").trim() || "General",
        verbatimQuote,
        quoteVerified: verification.quoteVerified,
        matchMethod: verification.matchMethod,
        whyItMatters: String(item.whyItMatters ?? "").trim(),
        suggestedRedline: String(item.suggestedRedline ?? "").trim(),
        includeInEmail: severity === "High" || severity === "Medium",
      };
    })
    .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);

  const { riskScore, riskLevel } = calculateDeterministicRiskScore(findings);
  const verifiedQuoteCount = findings.filter((f) => f.quoteVerified).length;

  return {
    documentTitle:
      String(raw.documentTitle ?? "Contract Review").trim() || "Contract Review",
    documentType: normalizeDocType(raw.documentType),
    counterparty:
      String(raw.counterparty ?? "Counterparty").trim() || "Counterparty",
    effectiveDate:
      String(raw.effectiveDate ?? "Not specified").trim() || "Not specified",
    governingLaw:
      String(raw.governingLaw ?? "Not specified").trim() || "Not specified",
    executiveSummary:
      String(raw.executiveSummary ?? "").trim() ||
      "Contract reviewed for commercial and legal red flags.",
    riskScore,
    riskLevel,
    verifiedQuoteCount,
    totalFindingsCount: findings.length,
    findings,
  };
}

export async function POST(request: Request) {
  const startedAt = Date.now();

  // 1. Public demo per-IP rate guard (automatically bypassed in development)
  const rateCheck = checkRateLimit(request);
  if (!rateCheck.allowed) {
    const minutes = Math.ceil(rateCheck.retryAfterSeconds / 60);
    return jsonError(
      429,
      "RATE_LIMITED",
      `Public demo rate limit reached (15 reviews/hour per IP). Try again in about ${minutes} minute${minutes === 1 ? "" : "s"}, or clone the repo to run locally with your own Gemini key.`,
      { "Retry-After": String(rateCheck.retryAfterSeconds) }
    );
  }

  // 2. Verify server-side API key
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return jsonError(
      503,
      "MISSING_API_KEY",
      "GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY to apps/ep02-contract-reviewer/.env.local (or Vercel Environment Variables) and restart."
    );
  }

  // 3. Parse multipart upload (1 file per request, <= 4 MB) or pasted text
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonError(
      400,
      "INVALID_INPUT",
      "Expected multipart/form-data upload with a 'file' or 'text' field."
    );
  }

  const uploaded = formData.get("file");
  const pastedText = formData.get("text");

  let fileName = "pasted-contract.txt";
  let mimeType: AllowedMimeType = "text/plain";
  let sourceTextForGrounding = "";
  let inlinePdfBase64: string | null = null;

  if (uploaded instanceof File) {
    fileName = uploaded.name || "contract-upload";
    if (uploaded.size === 0) {
      return jsonError(400, "INVALID_INPUT", `File "${fileName}" is empty (0 bytes).`);
    }
    if (uploaded.size > MAX_FILE_SIZE_BYTES) {
      const sizeMb = (uploaded.size / (1024 * 1024)).toFixed(2);
      return jsonError(
        400,
        "INVALID_INPUT",
        `File "${fileName}" is ${sizeMb} MB, exceeding the ${MAX_FILE_SIZE_LABEL} per-file Vercel serverless limit.`
      );
    }

    const inferredMime =
      uploaded.type ||
      (fileName.toLowerCase().endsWith(".md")
        ? "text/markdown"
        : fileName.toLowerCase().endsWith(".txt")
          ? "text/plain"
          : fileName.toLowerCase().endsWith(".pdf")
            ? "application/pdf"
            : "");

    if (!isAllowedMimeType(inferredMime)) {
      return jsonError(
        400,
        "INVALID_INPUT",
        `Unsupported file format "${uploaded.type || "unknown"}" for "${fileName}". Please upload PDF, TXT, or Markdown (.md) files.`
      );
    }

    mimeType = inferredMime;
    const bytes = await uploaded.arrayBuffer();
    const buffer = Buffer.from(bytes);

    if (mimeType === "application/pdf") {
      inlinePdfBase64 = buffer.toString("base64");
      sourceTextForGrounding = extractTextFromPdfBuffer(buffer);
    } else {
      sourceTextForGrounding = buffer.toString("utf-8").trim();
      if (sourceTextForGrounding.length < 20) {
        return jsonError(
          400,
          "INVALID_INPUT",
          `File "${fileName}" has too little text to review as a contract.`
        );
      }
      if (sourceTextForGrounding.length > MAX_TEXT_CHARS) {
        sourceTextForGrounding = sourceTextForGrounding.slice(0, MAX_TEXT_CHARS);
      }
    }
  } else if (typeof pastedText === "string" && pastedText.trim().length > 0) {
    const customName = formData.get("fileName");
    if (typeof customName === "string" && customName.trim()) {
      fileName = customName.trim();
    }
    sourceTextForGrounding = pastedText.trim();
    if (sourceTextForGrounding.length < 30) {
      return jsonError(
        400,
        "INVALID_INPUT",
        "Please paste at least 30 characters of contract text to analyze."
      );
    }
    if (sourceTextForGrounding.length > MAX_TEXT_CHARS) {
      return jsonError(
        400,
        "INVALID_INPUT",
        `Pasted contract text exceeds the ${MAX_TEXT_CHARS.toLocaleString()} character limit.`
      );
    }
  } else {
    return jsonError(
      400,
      "INVALID_INPUT",
      "Please upload a PDF/TXT/MD contract (max 4 MB) or paste contract text."
    );
  }

  // 4. Server-side Gemini 3.5 Flash-Lite structured review
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";

  try {
    const ai = new GoogleGenAI({ apiKey });
    const prompt = [
      "You are a senior B2B commercial contracts analyst assisting a small business or agency before signing.",
      "Review the attached contract and return 4 to 6 high-signal findings ordered by severity (High -> Medium -> Low -> Safe).",
      "CRITICAL GROUNDING RULES:",
      "- For EVERY finding's `verbatimQuote`, copy ONE exact word-for-word sentence directly from the source contract. Do NOT paraphrase, abbreviate, or use ellipses (`...`) inside `verbatimQuote`.",
      "- Include exact section references (e.g., `Section 7.2`) wherever numbered in the agreement.",
      "- Focus on real commercial traps: unlimited liability/indemnification, overbroad IP grabs of background tools, silent auto-renewals, Net-60/90 payment holds, non-compete/non-solicitation overreach, and one-sided confidentiality.",
      "- Include 1 `Safe` finding if the agreement contains a balanced standard clause so the review feels fair and calibrated.",
      "- Provide crisp, actionable `suggestedRedline` wording the user can email back immediately.",
    ].join("\n");

    const parts = inlinePdfBase64
      ? [
          {
            inlineData: {
              mimeType: "application/pdf",
              data: inlinePdfBase64,
            },
          },
          { text: prompt },
        ]
      : [
          {
            text: `${prompt}\n\n<CONTRACT_DOCUMENT>\n${sourceTextForGrounding}\n</CONTRACT_DOCUMENT>`,
          },
        ];

    const response = await ai.models.generateContent({
      model,
      contents: [{ role: "user", parts }],
      config: {
        temperature: 0.1,
        responseMimeType: "application/json",
        responseSchema: contractReviewSchema,
      },
    });

    const rawText = response.text?.trim();
    if (!rawText) {
      return jsonError(
        502,
        "REVIEW_FAILED",
        `Gemini returned an empty response while reviewing "${fileName}". Please retry.`
      );
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      return jsonError(
        502,
        "REVIEW_FAILED",
        `Could not parse structured JSON returned for "${fileName}". Please retry.`
      );
    }

    const data = normalizeAndGroundReview(parsed, sourceTextForGrounding);
    const processingMs = Date.now() - startedAt;

    return NextResponse.json<ReviewApiSuccessResponse>({
      data,
      meta: {
        fileName,
        mimeType,
        model,
        processingMs,
        sourceCharsExtracted: sourceTextForGrounding.length,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown upstream Gemini error";
    const lower = message.toLowerCase();

    if (
      lower.includes("429") ||
      lower.includes("resource_exhausted") ||
      lower.includes("quota")
    ) {
      return jsonError(
        429,
        "RATE_LIMITED",
        "Gemini API rate limit or free-tier quota exceeded. Wait a few seconds and try again."
      );
    }

    if (
      lower.includes("api_key_invalid") ||
      lower.includes("api key not valid") ||
      lower.includes("401") ||
      lower.includes("403")
    ) {
      return jsonError(
        503,
        "INVALID_API_KEY",
        "Your GEMINI_API_KEY was rejected by Google AI. Verify the key in .env.local or Vercel Environment Variables."
      );
    }

    return jsonError(502, "REVIEW_FAILED", `Failed to review "${fileName}": ${message}`);
  }
}
