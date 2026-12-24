import type { AutofillResult, QuestionInput } from "./types";

/**
 * RFC 4180 compliant CSV parser supporting quoted fields, escaped quotes (""),
 * and CRLF/LF line endings.
 */
export function parseCsvRows(raw: string): string[][] {
  const text = raw.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        currentRow.push(field.trim());
        field = "";
      } else if (ch === "\r" && next === "\n") {
        currentRow.push(field.trim());
        if (currentRow.some((c) => c.length > 0)) rows.push(currentRow);
        currentRow = [];
        field = "";
        i++;
      } else if (ch === "\n") {
        currentRow.push(field.trim());
        if (currentRow.some((c) => c.length > 0)) rows.push(currentRow);
        currentRow = [];
        field = "";
      } else {
        field += ch;
      }
    }
  }

  if (field.length > 0 || currentRow.length > 0) {
    currentRow.push(field.trim());
    if (currentRow.some((c) => c.length > 0)) rows.push(currentRow);
  }

  return rows;
}

/**
 * Parses either a 3-column CSV (ID, Domain, Question), 2-column CSV (Domain, Question),
 * or plain newline-separated questions (.txt) into normalized QuestionInput[].
 */
export function parseQuestionsFile(raw: string, filename = "questionnaire.csv"): QuestionInput[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  const isCsv = filename.toLowerCase().endsWith(".csv") || trimmed.includes(",");
  if (isCsv) {
    const rows = parseCsvRows(trimmed);
    if (rows.length === 0) return [];

    // Detect optional header row
    const firstJoined = rows[0].join(" ").toLowerCase();
    const hasHeader =
      firstJoined.includes("question") ||
      firstJoined.includes("control") ||
      firstJoined.includes("domain");
    const dataRows = hasHeader ? rows.slice(1) : rows;

    const items: QuestionInput[] = [];
    dataRows.forEach((cols, idx) => {
      if (cols.length >= 3 && cols[2]) {
        items.push({
          id: cols[0] || `Q${String(idx + 1).padStart(2, "0")}`,
          domain: cols[1] || "General Security",
          question: cols[2],
        });
      } else if (cols.length === 2 && cols[1]) {
        const looksLikeId = /^q?\d+$/i.test(cols[0]);
        items.push({
          id: looksLikeId ? cols[0] : `Q${String(idx + 1).padStart(2, "0")}`,
          domain: looksLikeId ? "General Security" : cols[0] || "General Security",
          question: cols[1],
        });
      } else if (cols[0]) {
        items.push({
          id: `Q${String(idx + 1).padStart(2, "0")}`,
          domain: "General Security",
          question: cols[0],
        });
      }
    });
    return items;
  }

  // Plain text line-per-question fallback
  return trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 4)
    .map((line, idx) => ({
      id: `Q${String(idx + 1).padStart(2, "0")}`,
      domain: "General Security",
      question: line.replace(/^\d+[.)]\s*/, ""),
    }));
}

export function escapeCsvCell(value: string): string {
  const safe = value ?? "";
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Generates an RFC 4180 compliant CSV prepended with UTF-8 BOM (\uFEFF)
 * so Microsoft Excel and Google Sheets open all characters cleanly.
 */
export function buildAuditCsv(results: AutofillResult[]): string {
  const headers = [
    "Question ID",
    "Domain",
    "Security Question",
    "Compliance Status",
    "Evidence Gate Action",
    "Draft Response",
    "Cited Policy Clause",
    "Verbatim Policy Quote",
    "Gate Reason / Review Note",
    "Human Reviewed",
  ];

  const lines = [headers.map(escapeCsvCell).join(",")];

  for (const row of results) {
    const finalAnswer = (row.editedAnswer ?? row.draftAnswer).trim();
    const statusLabel =
      row.status === "VERIFIED_YES"
        ? "Yes (Evidence Verified)"
        : row.status === "VERIFIED_PARTIAL"
          ? "Partial (Evidence Verified)"
          : row.status === "VERIFIED_NO"
            ? "No (Documented Gap)"
            : "BLOCKED — Needs Security Review";

    const gateLabel = row.gateInterceptedYes
      ? "INTERCEPTED HALLUCINATION"
      : row.gateTriggered
        ? "BLOCKED (NO POLICY PROOF)"
        : "PASSED";

    const cols = [
      row.id,
      row.domain,
      row.question,
      statusLabel,
      gateLabel,
      finalAnswer,
      row.citedClauseId
        ? `${row.citedClauseId}${row.citedClauseTitle ? ` — ${row.citedClauseTitle}` : ""}`
        : "NONE",
      row.verbatimQuote ?? "",
      row.gateReason ?? "",
      row.reviewed ? "YES" : "PENDING",
    ];
    lines.push(cols.map(escapeCsvCell).join(","));
  }

  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}
