import { GoogleGenAI, Type, type Schema } from "@google/genai";
import { NextResponse } from "next/server";
import { parseFlexibleNumber } from "@/lib/invoice-guards";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  ALLOWED_MIME_TYPES,
  INVOICE_CATEGORIES,
  MAX_FILE_SIZE_BYTES,
  MAX_FILE_SIZE_LABEL,
  type AllowedMimeType,
  type ExtractApiErrorResponse,
  type ExtractApiSuccessResponse,
  type ExtractedInvoiceData,
  type InvoiceCategory,
  type LineItem,
} from "@/types/invoice";

export const runtime = "nodejs";
export const maxDuration = 30;

const invoiceResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    vendorName: {
      type: Type.STRING,
      description: "Legal or merchant name of the vendor or supplier on the invoice/receipt.",
    },
    invoiceNumber: {
      type: Type.STRING,
      description:
        "Invoice number, receipt number, or order reference (empty string if not visible).",
    },
    invoiceDate: {
      type: Type.STRING,
      description: "Invoice or receipt date formatted as YYYY-MM-DD.",
    },
    currency: {
      type: Type.STRING,
      description: "Three-letter ISO 4217 currency code, e.g. USD.",
    },
    subtotal: {
      type: Type.NUMBER,
      description: "Pre-tax subtotal amount as a number.",
    },
    tax: {
      type: Type.NUMBER,
      description: "Total sales tax / VAT amount as a number (0 if none).",
    },
    totalAmount: {
      type: Type.NUMBER,
      description: "Final grand total charged on the invoice/receipt.",
    },
    category: {
      type: Type.STRING,
      enum: [...INVOICE_CATEGORIES],
      description: "Best matching US small business bookkeeping expense category.",
    },
    lineItems: {
      type: Type.ARRAY,
      description: "Individual purchased products or services listed on the document.",
      items: {
        type: Type.OBJECT,
        properties: {
          description: {
            type: Type.STRING,
            description: "Item or service description.",
          },
          quantity: {
            type: Type.NUMBER,
            description: "Item quantity (default 1 if omitted).",
          },
          unitPrice: {
            type: Type.NUMBER,
            description: "Price per unit.",
          },
          amount: {
            type: Type.NUMBER,
            description: "Line total (quantity * unitPrice).",
          },
        },
        required: ["description", "quantity", "unitPrice", "amount"],
      },
    },
  },
  required: [
    "vendorName",
    "invoiceNumber",
    "invoiceDate",
    "currency",
    "subtotal",
    "tax",
    "totalAmount",
    "category",
    "lineItems",
  ],
};

function roundMoney(value: unknown): number {
  return parseFlexibleNumber(value);
}

function normalizeCategory(value: unknown): InvoiceCategory {
  if (typeof value === "string") {
    const match = INVOICE_CATEGORIES.find(
      (cat) => cat.toLowerCase() === value.trim().toLowerCase()
    );
    if (match) return match;
  }
  return "Other";
}

function normalizeExtractedData(raw: Record<string, unknown>): ExtractedInvoiceData {
  const rawItems = Array.isArray(raw.lineItems) ? raw.lineItems : [];
  const lineItems: LineItem[] = rawItems
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((item) => {
      const quantity = Number.isFinite(Number(item.quantity)) && Number(item.quantity) > 0
        ? Number(item.quantity)
        : 1;
      const unitPrice = roundMoney(item.unitPrice);
      const amount = roundMoney(item.amount ?? quantity * unitPrice);
      return {
        description: String(item.description ?? "Line item").trim() || "Line item",
        quantity,
        unitPrice,
        amount,
      };
    });

  const subtotal = roundMoney(raw.subtotal);
  const tax = roundMoney(raw.tax);
  const rawTotal = roundMoney(raw.totalAmount);
  const totalAmount = rawTotal > 0 ? rawTotal : roundMoney(subtotal + tax);

  const currencyCandidate = String(raw.currency ?? "USD").trim().toUpperCase();
  const currency = /^[A-Z]{3}$/.test(currencyCandidate) ? currencyCandidate : "USD";

  const dateCandidate = String(raw.invoiceDate ?? "").trim();
  const invoiceDate = /^\d{4}-\d{2}-\d{2}$/.test(dateCandidate)
    ? dateCandidate
    : new Date().toISOString().slice(0, 10);

  return {
    vendorName: String(raw.vendorName ?? "Unknown Vendor").trim() || "Unknown Vendor",
    invoiceNumber: String(raw.invoiceNumber ?? "").trim(),
    invoiceDate,
    currency,
    subtotal,
    tax,
    totalAmount,
    category: normalizeCategory(raw.category),
    lineItems,
  };
}

function jsonError(
  status: number,
  code: ExtractApiErrorResponse["code"],
  error: string,
  headers?: HeadersInit
) {
  return NextResponse.json<ExtractApiErrorResponse>({ error, code }, { status, headers });
}

function isAllowedMimeType(mime: string): mime is AllowedMimeType {
  return (ALLOWED_MIME_TYPES as readonly string[]).includes(mime);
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
      `Public demo rate limit reached (15 extractions/hour per IP). Please try again in about ${minutes} minute${minutes === 1 ? "" : "s"}, or clone the repo to run locally with your own Gemini key.`,
      { "Retry-After": String(rateCheck.retryAfterSeconds) }
    );
  }

  // 2. Verify server-side API key
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return jsonError(
      503,
      "MISSING_API_KEY",
      "GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY to apps/ep01-invoice-extractor/.env.local (or Vercel Environment Variables) and restart the server."
    );
  }

  // 3. Parse and validate multipart form upload (1 file per request)
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonError(
      400,
      "INVALID_INPUT",
      "Expected multipart/form-data upload containing an invoice or receipt file."
    );
  }

  const uploaded = formData.get("file");
  if (!(uploaded instanceof File)) {
    return jsonError(400, "INVALID_INPUT", "No file found in upload field 'file'.");
  }

  if (uploaded.size === 0) {
    return jsonError(400, "INVALID_INPUT", `File "${uploaded.name}" is empty (0 bytes).`);
  }

  if (uploaded.size > MAX_FILE_SIZE_BYTES) {
    const sizeMb = (uploaded.size / (1024 * 1024)).toFixed(2);
    return jsonError(
      400,
      "INVALID_INPUT",
      `File "${uploaded.name}" is ${sizeMb} MB, exceeding the ${MAX_FILE_SIZE_LABEL} per-file limit.`
    );
  }

  if (!isAllowedMimeType(uploaded.type)) {
    return jsonError(
      400,
      "INVALID_INPUT",
      `Unsupported file format "${uploaded.type || "unknown"}" for "${uploaded.name}". Please upload PNG, JPG, WEBP, or PDF files.`
    );
  }

  // 4. Execute server-side Gemini Flash structured extraction
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";

  try {
    const bytes = await uploaded.arrayBuffer();
    const base64Data = Buffer.from(bytes).toString("base64");

    const ai = new GoogleGenAI({ apiKey });
    const prompt = [
      "You are an expert US small-business bookkeeping assistant.",
      "Extract all accounting fields from the attached invoice or receipt accurately.",
      "Rules:",
      "- Return exact vendorName, invoiceNumber, invoiceDate (YYYY-MM-DD), 3-letter currency (default USD), subtotal, tax, totalAmount, category, and every visible line item.",
      `- Choose category strictly from: ${INVOICE_CATEGORIES.join(", ")}.`,
      "- Ensure numbers are numeric (no currency symbols). If the document uses European comma decimals (e.g. 1.234,56 EUR), convert them cleanly to standard decimal numbers (e.g. 1234.56).",
      "- Extract the exact printed subtotal, tax, and totalAmount as shown on the document without altering printed totals.",
      "- Never invent line items that are not shown on the document.",
    ].join("\n");

    const response = await ai.models.generateContent({
      model,
      contents: [
        {
          role: "user",
          parts: [
            {
              inlineData: {
                mimeType: uploaded.type,
                data: base64Data,
              },
            },
            { text: prompt },
          ],
        },
      ],
      config: {
        temperature: 0.1,
        responseMimeType: "application/json",
        responseSchema: invoiceResponseSchema,
      },
    });

    const rawText = response.text?.trim();
    if (!rawText) {
      return jsonError(
        502,
        "EXTRACTION_FAILED",
        `Gemini returned an empty response while reading "${uploaded.name}". Please verify the document is legible and try again.`
      );
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      return jsonError(
        502,
        "EXTRACTION_FAILED",
        `Could not parse structured JSON returned for "${uploaded.name}". Please try again.`
      );
    }

    const data = normalizeExtractedData(parsed);
    const processingMs = Date.now() - startedAt;

    return NextResponse.json<ExtractApiSuccessResponse>({
      data,
      meta: {
        fileName: uploaded.name,
        mimeType: uploaded.type,
        model,
        processingMs,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown upstream Gemini API error";
    const lower = message.toLowerCase();

    if (lower.includes("429") || lower.includes("resource_exhausted") || lower.includes("quota")) {
      return jsonError(
        429,
        "RATE_LIMITED",
        "Gemini API rate limit or free-tier quota exceeded. Wait a few seconds and retry."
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

    return jsonError(
      502,
      "EXTRACTION_FAILED",
      `Failed to extract "${uploaded.name}": ${message}`
    );
  }
}
