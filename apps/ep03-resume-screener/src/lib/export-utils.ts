import { compareCandidates } from "@/lib/scoring";
import type { ScreenedCandidateRecord } from "@/types/screener";

/**
 * RFC 4180 compliant CSV cell escaping (always double-quotes cells containing
 * commas, quotes, CR, or LF, and doubles internal quotes).
 */
export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Builds an Excel-ready Shortlist CSV with UTF-8 BOM (\uFEFF) and CRLF (\r\n)
 * line endings per RFC 4180 so Excel, Google Sheets, and ATS tools open cleanly.
 */
export function buildShortlistCsv(
  records: ScreenedCandidateRecord[],
  jobTitle: string
): string {
  const ranked = records
    .filter((r) => r.status === "done" && r.result)
    .sort((a, b) => compareCandidates(a.result!, b.result!));

  const headers = [
    "Rank",
    "Job Role",
    "Candidate Name",
    "Current Title",
    "Email",
    "Location",
    "Years Exp",
    "Deterministic Score (0-100)",
    "Shortlist Tier",
    "Missing Must-Haves",
    "Verified Evidence",
    "Criterion Breakdown",
    "Executive Summary",
    "Processing (s)",
    "Source File",
  ];

  const rows: string[][] = [headers];

  ranked.forEach((rec, index) => {
    const res = rec.result!;
    const breakdown = res.criteriaResults
      .map((c) => `${c.label}: ${c.matchStatus} (${c.pointsEarned}/${c.weight})`)
      .join(" | ");

    rows.push([
      String(index + 1),
      jobTitle,
      res.candidateName,
      res.currentTitle,
      res.email,
      res.location,
      String(res.yearsExperience),
      String(res.totalScore),
      res.tier,
      res.missingMustHaves.length > 0 ? res.missingMustHaves.join("; ") : "None",
      `${res.verifiedEvidenceCount}/${res.evidencedCriteriaCount}`,
      breakdown,
      res.executiveSummary,
      rec.meta ? (rec.meta.processingMs / 1000).toFixed(2) : "",
      rec.fileName,
    ]);
  });

  const csvBody = rows
    .map((row) => row.map(escapeCsvCell).join(","))
    .join("\r\n");

  return `\uFEFF${csvBody}\r\n`;
}

export function triggerFileDownload(
  content: string,
  fileName: string,
  mimeType: string
) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
