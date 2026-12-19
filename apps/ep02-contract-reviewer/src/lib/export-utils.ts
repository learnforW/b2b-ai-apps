import type { ContractQueueItem, ContractReviewData } from "@/types/contract";

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Exports all completed contract findings as an RFC 4180 compliant CSV
 * with a prepended UTF-8 BOM (\uFEFF) so Excel & Google Sheets open cleanly.
 */
export function buildRiskMatrixCsv(items: ContractQueueItem[]): string {
  const headers = [
    "File Name",
    "Document Title",
    "Document Type",
    "Counterparty",
    "Risk Score",
    "Risk Level",
    "Clause Title",
    "Category",
    "Severity",
    "Quote Verification",
    "Section Ref",
    "Verbatim Quote",
    "Business Impact",
    "Suggested Redline",
  ];

  const rows: string[] = [headers.map(escapeCsvCell).join(",")];

  for (const item of items) {
    if (item.status !== "completed" || !item.data) continue;
    const d = item.data;
    for (const f of d.findings) {
      rows.push(
        [
          item.fileName,
          d.documentTitle,
          d.documentType,
          d.counterparty,
          d.riskScore,
          d.riskLevel,
          f.clauseTitle,
          f.category,
          f.severity,
          f.quoteVerified ? "Verified Quote" : "Unverified Paraphrase",
          f.sectionRef,
          f.verbatimQuote,
          f.whyItMatters,
          f.suggestedRedline,
        ]
          .map(escapeCsvCell)
          .join(",")
      );
    }
  }

  return "\uFEFF" + rows.join("\r\n") + "\r\n";
}

export function buildRedlineEmail(data: ContractReviewData): string {
  const selected = data.findings.filter(
    (f) => f.includeInEmail && f.severity !== "Safe"
  );

  const lines: string[] = [
    `Subject: Proposed Redlines — ${data.documentTitle}`,
    "",
    `Hi ${data.counterparty} Team,`,
    "",
    `Thanks for sending over the ${data.documentTitle}. We reviewed the draft and would like to align on ${selected.length} ${selected.length === 1 ? "clause" : "clauses"} before signing:`,
    "",
  ];

  if (selected.length === 0) {
    lines.push("No redline changes selected — ready for final review.");
  } else {
    selected.forEach((f, idx) => {
      lines.push(
        `${idx + 1}. ${f.clauseTitle} (${f.sectionRef} — ${f.severity} Risk)`
      );
      lines.push(`   • Issue: ${f.whyItMatters}`);
      lines.push(`   • Proposed Language: "${f.suggestedRedline}"`);
      lines.push("");
    });
  }

  lines.push(
    "Please let us know if these adjustments work on your side and we can turn around an executed copy right away.",
    "",
    "Best regards,"
  );

  return lines.join("\n");
}

export function buildMarkdownReport(item: ContractQueueItem): string {
  if (!item.data) return "";
  const d = item.data;
  const lines: string[] = [
    `# Contract Risk Audit — ${d.documentTitle}`,
    "",
    `- **File:** \`${item.fileName}\``,
    `- **Counterparty:** ${d.counterparty}`,
    `- **Document Type:** ${d.documentType}`,
    `- **Effective Date:** ${d.effectiveDate}`,
    `- **Governing Law:** ${d.governingLaw}`,
    `- **Deterministic Risk Score:** ${d.riskScore}/100 (${d.riskLevel})`,
    `- **Verified Verbatim Quotes:** ${d.verifiedQuoteCount}/${d.totalFindingsCount}`,
    "",
    "## Executive Summary",
    d.executiveSummary,
    "",
    "## Flagged Clauses",
    "",
  ];

  for (const f of d.findings) {
    lines.push(`### [${f.severity.toUpperCase()}] ${f.clauseTitle} (${f.sectionRef})`);
    lines.push(
      `- **Category:** ${f.category} | **Grounding:** ${
        f.quoteVerified ? "Verified Quote" : "Unverified Paraphrase"
      }`
    );
    lines.push(`- **Quote:** > "${f.verbatimQuote}"`);
    lines.push(`- **Why It Matters:** ${f.whyItMatters}`);
    lines.push(`- **Suggested Redline:** ${f.suggestedRedline}`);
    lines.push("");
  }

  lines.push("---", "*Not legal advice — for review assistance only.*");
  return lines.join("\n");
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
  a.remove();
  URL.revokeObjectURL(url);
}
