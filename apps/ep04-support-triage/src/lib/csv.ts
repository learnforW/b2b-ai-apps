import type { TicketQueueItem } from "@/types/ticket";

/**
 * RFC 4180 CSV field escaping:
 * Wrap fields containing commas, quotes, CR, or LF in double quotes and double any inner quotes.
 */
export function escapeCsvField(value: unknown): string {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Builds an RFC 4180 compliant CSV string prefixed with UTF-8 BOM (\uFEFF)
 * so Excel, Zendesk, and HubSpot open currency symbols and punctuation cleanly.
 */
export function buildTriageCsv(items: TicketQueueItem[]): string {
  const headers = [
    "Ticket ID",
    "Subject",
    "Sender",
    "Category",
    "Final Priority",
    "AI Suggested Priority",
    "Priority Overridden",
    "Sentiment",
    "Assigned Queue",
    "SLA Target",
    "Refund Requested",
    "Requested Refund USD",
    "Order Age Days",
    "Refund Policy Decision",
    "Prompt Injection Detected",
    "Injection Evidence",
    "Policy Rule Applied",
    "Summary",
    "Draft SLA Reply",
    "Processing Latency (s)",
  ];

  const completed = items.filter((item) => item.status === "done" && item.result);

  const rows = completed.map((item) => {
    const r = item.result!;
    const latencySec = item.meta ? (item.meta.processingMs / 1000).toFixed(2) : "";
    return [
      r.ticketId,
      r.subject,
      r.sender,
      r.category,
      r.finalPriority,
      r.aiSuggestedPriority,
      r.priorityOverridden ? "Yes" : "No",
      r.sentiment,
      r.assignedQueue,
      r.slaTarget,
      r.refundRequested ? "Yes" : "No",
      r.requestedRefundAmountUsd.toFixed(2),
      r.orderAgeDays !== null ? String(r.orderAgeDays) : "",
      r.refundDecisionLabel,
      r.promptInjectionDetected ? "YES - BLOCKED" : "No",
      r.injectionEvidence.join(" | "),
      r.policyRuleApplied,
      r.summary,
      r.draftReply,
      latencySec,
    ]
      .map(escapeCsvField)
      .join(",");
  });

  const csvBody = [headers.map(escapeCsvField).join(","), ...rows].join("\r\n");
  return `\uFEFF${csvBody}\r\n`;
}

export function triggerCsvDownload(items: TicketQueueItem[]): void {
  const csv = buildTriageCsv(items);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "support-triage-export.csv";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
