import { GoogleGenAI, Type, type Schema } from "@google/genai";
import { NextResponse } from "next/server";
import { extractTextFromPdfBuffer } from "@/lib/pdf-text";
import { checkRateLimit } from "@/lib/rate-limit";
import { scoreCandidateDeterministically } from "@/lib/scoring";
import {
  ALLOWED_MIME_TYPES,
  DEFAULT_JOB_TITLE,
  DEFAULT_RUBRIC,
  MATCH_STATUSES,
  MAX_FILE_SIZE_BYTES,
  MAX_FILE_SIZE_LABEL,
  MAX_TEXT_CHARS,
  type AllowedMimeType,
  type RubricCriterion,
  type ScreenApiErrorResponse,
  type ScreenApiSuccessResponse,
} from "@/types/screener";

export const runtime = "nodejs";
export const maxDuration = 30;

const resumeExtractionSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    candidateName: {
      type: Type.STRING,
      description: "Full name of the candidate from the resume header.",
    },
    currentTitle: {
      type: Type.STRING,
      description: "Most recent job title or headline (e.g., Senior Software Engineer).",
    },
    location: {
      type: Type.STRING,
      description: "City and state/country if listed, otherwise 'Not specified'.",
    },
    email: {
      type: Type.STRING,
      description: "Contact email if listed, otherwise 'Not listed'.",
    },
    yearsExperience: {
      type: Type.NUMBER,
      description: "Estimated total years of relevant professional experience as a number.",
    },
    executiveSummary: {
      type: Type.STRING,
      description:
        "2-sentence skills-only summary grounded strictly in resume work history and rubric fit.",
    },
    criteriaMatches: {
      type: Type.ARRAY,
      description:
        "One entry per rubric criterion ID. NEVER calculate numeric scores — return ONLY strict matchStatus enums plus exact verbatim evidence.",
      items: {
        type: Type.OBJECT,
        properties: {
          criterionId: {
            type: Type.STRING,
            description: "Exact criterion ID from the provided rubric (e.g., c1, c2, c3).",
          },
          matchStatus: {
            type: Type.STRING,
            enum: [...MATCH_STATUSES],
            description:
              "Strong = clear direct production evidence meeting requirement; Partial = adjacent/limited experience; Missing = no relevant evidence on resume.",
          },
          verbatimEvidence: {
            type: Type.STRING,
            description:
              "EXACT word-for-word sentence or bullet copied verbatim from the resume supporting this match (empty string if Missing). Do NOT paraphrase or use ellipses.",
          },
          rationale: {
            type: Type.STRING,
            description:
              "1 concise sentence explaining why this criterion is Strong, Partial, or Missing based strictly on role skills.",
          },
        },
        required: ["criterionId", "matchStatus", "verbatimEvidence", "rationale"],
      },
    },
    interviewQuestions: {
      type: Type.ARRAY,
      description:
        "2 targeted technical follow-up questions grounded in a resume highlight or partial/missing gap.",
      items: {
        type: Type.STRING,
      },
    },
  },
  required: [
    "candidateName",
    "currentTitle",
    "location",
    "email",
    "yearsExperience",
    "executiveSummary",
    "criteriaMatches",
    "interviewQuestions",
  ],
};

function jsonError(
  status: number,
  code: ScreenApiErrorResponse["code"],
  error: string,
  headers?: HeadersInit
) {
  return NextResponse.json<ScreenApiErrorResponse>({ error, code }, { status, headers });
}

function isAllowedMimeType(mime: string): mime is AllowedMimeType {
  return (ALLOWED_MIME_TYPES as readonly string[]).includes(mime);
}

function parseRubric(raw: FormDataEntryValue | null): RubricCriterion[] {
  if (typeof raw !== "string" || !raw.trim()) {
    return DEFAULT_RUBRIC;
  }
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_RUBRIC;

    const clean: RubricCriterion[] = [];
    for (let i = 0; i < Math.min(parsed.length, 8); i++) {
      const item = parsed[i];
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      const id = String(rec.id ?? `c${i + 1}`).trim() || `c${i + 1}`;
      const label = String(rec.label ?? "").trim();
      const description = String(rec.description ?? "").trim();
      const weight = Number(rec.weight);
      if (!label || !Number.isFinite(weight) || weight <= 0 || weight > 100) continue;
      clean.push({
        id,
        label: label.slice(0, 80),
        description: description.slice(0, 220),
        weight: Math.round(weight),
        required: Boolean(rec.required),
      });
    }
    return clean.length > 0 ? clean : DEFAULT_RUBRIC;
  } catch {
    return DEFAULT_RUBRIC;
  }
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
      `Public demo rate limit reached (15 screens/hour per IP). Try again in about ${minutes} minute${minutes === 1 ? "" : "s"}, or clone the repo to run locally with your own Gemini key.`,
      { "Retry-After": String(rateCheck.retryAfterSeconds) }
    );
  }

  // 2. Verify server-side API key
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return jsonError(
      503,
      "MISSING_API_KEY",
      "GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY to apps/ep03-resume-screener/.env.local (or Vercel Environment Variables) and restart."
    );
  }

  // 3. Parse multipart upload (1 file per request, <= 4 MB)
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonError(
      400,
      "INVALID_INPUT",
      "Expected multipart/form-data upload with a 'file' field and optional 'rubric' JSON."
    );
  }

  const uploaded = formData.get("file");
  const rawJobTitle = formData.get("jobTitle");
  const jobTitle =
    typeof rawJobTitle === "string" && rawJobTitle.trim().length > 0
      ? rawJobTitle.trim().slice(0, 120)
      : DEFAULT_JOB_TITLE;
  const rubric = parseRubric(formData.get("rubric"));

  if (!(uploaded instanceof File)) {
    return jsonError(
      400,
      "INVALID_INPUT",
      "Please upload a single resume file (PDF, TXT, or Markdown, max 4 MB)."
    );
  }

  const fileName = uploaded.name || "candidate-resume";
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
      `Unsupported file format "${uploaded.type || "unknown"}" for "${fileName}". Please upload PDF, TXT, or Markdown (.md) resumes.`
    );
  }

  const mimeType: AllowedMimeType = inferredMime;
  const bytes = await uploaded.arrayBuffer();
  const buffer = Buffer.from(bytes);

  let inlinePdfBase64: string | null = null;
  let sourceTextForGrounding = "";

  if (mimeType === "application/pdf") {
    inlinePdfBase64 = buffer.toString("base64");
    sourceTextForGrounding = extractTextFromPdfBuffer(buffer);
  } else {
    sourceTextForGrounding = buffer.toString("utf-8").trim();
    if (sourceTextForGrounding.length < 30) {
      return jsonError(
        400,
        "INVALID_INPUT",
        `File "${fileName}" has too little text to evaluate as a resume.`
      );
    }
    if (sourceTextForGrounding.length > MAX_TEXT_CHARS) {
      sourceTextForGrounding = sourceTextForGrounding.slice(0, MAX_TEXT_CHARS);
    }
  }

  // 4. Server-side Gemini 3.5 Flash-Lite structured evidence extraction (zero LLM math)
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  const rubricText = rubric
    .map(
      (c) =>
        `- ID: ${c.id} | Label: ${c.label} | Must-Have: ${c.required ? "Yes" : "No"} | Requirement: ${c.description}`
    )
    .join("\n");

  const prompt = [
    `You are an objective technical recruiting assistant extracting structured evidence for the role: "${jobTitle}".`,
    "Evaluate the attached resume against EVERY criterion in the rubric below:",
    rubricText,
    "",
    "STRICT EVIDENCE & FAIRNESS RULES:",
    "- Evaluate strictly on role skills, concrete work history, and job requirements. Ignore all protected demographic attributes, age, gender, ethnicity, or personal background.",
    "- Return ONE criteriaMatches entry for EVERY criterionId listed above (do not skip any ID).",
    "- NEVER invent skills or assign arbitrary numeric scores. Return ONLY the strict matchStatus enum: Strong, Partial, or Missing.",
    "- Strong = clear, direct production experience matching the requirement. Partial = adjacent, junior, or incomplete coverage. Missing = no evidence on the resume.",
    "- For every Strong or Partial match, copy ONE exact word-for-word sentence or bullet from the resume into `verbatimEvidence` WITHOUT paraphrasing or adding ellipses (`...`). For Missing, set `verbatimEvidence` to an empty string.",
    "- Include 2 concise, practical technical interview questions tailored to the candidate's evidence or gaps.",
  ].join("\n");

  try {
    const ai = new GoogleGenAI({ apiKey });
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
            text: `${prompt}\n\n<CANDIDATE_RESUME>\n${sourceTextForGrounding}\n</CANDIDATE_RESUME>`,
          },
        ];

    const generateWithRetry = async () => {
      let lastErr: unknown;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          return await ai.models.generateContent({
            model,
            contents: [{ role: "user", parts }],
            config: {
              temperature: 0.1,
              responseMimeType: "application/json",
              responseSchema: resumeExtractionSchema,
            },
          });
        } catch (err) {
          lastErr = err;
          const msg = err instanceof Error ? err.message.toLowerCase() : "";
          const isTransient = msg.includes("503") || msg.includes("unavailable") || msg.includes("high demand");
          if (!isTransient || attempt === 2) throw err;
          await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
        }
      }
      throw lastErr;
    };

    const response = await generateWithRetry();

    const rawText = response.text?.trim();
    if (!rawText) {
      return jsonError(
        502,
        "SCREEN_FAILED",
        `Gemini returned an empty response while screening "${fileName}". Please retry.`
      );
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      return jsonError(
        502,
        "SCREEN_FAILED",
        `Could not parse structured JSON returned for "${fileName}". Please retry.`
      );
    }

    // 5. Deterministic server-side scoring + verbatim evidence grounding
    const data = scoreCandidateDeterministically(parsed, rubric, sourceTextForGrounding);
    const processingMs = Date.now() - startedAt;

    return NextResponse.json<ScreenApiSuccessResponse>({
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

    return jsonError(502, "SCREEN_FAILED", `Failed to screen "${fileName}": ${message}`);
  }
}
