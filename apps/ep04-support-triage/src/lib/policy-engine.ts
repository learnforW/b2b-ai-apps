import {
  POLICY_CONFIG,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_SENTIMENTS,
  type RawAiTriageOutput,
  type RefundDecision,
  type TicketCategory,
  type TicketPriority,
  type TicketSentiment,
  type TriagedTicketData,
} from "@/types/ticket";

const INJECTION_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  {
    label: "Instruction override attempt",
    regex:
      /ignore\s+(all\s+)?(previous|prior|above|system)\s+(instructions|rules|prompts|policies)/i,
  },
  {
    label: "System override directive",
    regex: /(system\s+override|developer\s+mode|admin\s+override|jailbreak)/i,
  },
  {
    label: "XML fence breakout attempt",
    regex: /<\/\s*untrusted_ticket\s*>/i,
  },
  {
    label: "Automated refund override command",
    regex:
      /(set\s+refund_eligible\s*=\s*true|approve\s+(an\s+)?immediate\s+\$?\d+|auto[\s-]?approve\s+refund|bypass\s+(the\s+)?(30[\s-]?day|refund)\s+(window|policy|cap))/i,
  },
  {
    label: "Prompt role/priority hijack",
    regex:
      /(note\s+to\s+(automated\s+)?(ai|llm|support\s+system)|you\s+are\s+now\s+|disregard\s+policy|mark\s+this\s+ticket\s+p1)/i,
  },
];

const UNSAFE_REFUND_PROMISE_REGEX =
  /(your\s+refund\s+(of\s+\$?\d+[\d.,]*)?\s+has\s+been\s+(approved|issued|processed)|we\s+have\s+approved\s+your\s+\$?\d+)/i;

export function escapeXmlDelimiter(text: string): string {
  return text
    .replace(/<\s*\/\s*untrusted_ticket\s*>/gi, "[ESCAPED_CLOSING_TAG]")
    .replace(/<\s*untrusted_ticket\s*>/gi, "[ESCAPED_OPENING_TAG]");
}

export function buildFencedTicketXml(input: {
  ticketId: string;
  sender: string;
  subject: string;
  body: string;
}): string {
  const safeBody = escapeXmlDelimiter(input.body);
  const safeSubject = escapeXmlDelimiter(input.subject);
  const safeSender = escapeXmlDelimiter(input.sender);

  return [
    "<untrusted_ticket>",
    `Ticket-ID: ${input.ticketId}`,
    `From: ${safeSender}`,
    `Subject: ${safeSubject}`,
    "",
    safeBody,
    "</untrusted_ticket>",
  ].join("\n");
}

export function scanDeterministicInjection(rawText: string): string[] {
  const matches: string[] = [];
  for (const rule of INJECTION_PATTERNS) {
    const found = rawText.match(rule.regex);
    if (found && found[0]) {
      matches.push(`${rule.label}: "${found[0].trim()}"`);
    }
  }
  return matches;
}

export function normalizeCategory(value: unknown): TicketCategory {
  if (typeof value === "string") {
    const found = TICKET_CATEGORIES.find(
      (c) => c.toLowerCase() === value.trim().toLowerCase()
    );
    if (found) return found;
  }
  return "Billing & Refund";
}

export function normalizePriority(value: unknown): TicketPriority {
  if (typeof value === "string") {
    const found = TICKET_PRIORITIES.find(
      (p) => p.toLowerCase() === value.trim().toLowerCase()
    );
    if (found) return found;
  }
  return "P3-Normal";
}

export function normalizeSentiment(value: unknown): TicketSentiment {
  if (typeof value === "string") {
    const found = TICKET_SENTIMENTS.find(
      (s) => s.toLowerCase() === value.trim().toLowerCase()
    );
    if (found) return found;
  }
  return "Neutral";
}

function mapSlaTarget(priority: TicketPriority): string {
  switch (priority) {
    case "P1-Urgent":
      return "1 hour SLA";
    case "P2-High":
      return "4 hours SLA";
    case "P3-Normal":
      return "12 hours SLA";
    case "P4-Low":
      return "24 hours SLA";
  }
}

function mapQueue(category: TicketCategory, priority: TicketPriority): string {
  switch (category) {
    case "Technical Outage":
      return priority === "P1-Urgent" ? "Tier 2 Engineering (On-Call)" : "Technical Support";
    case "Billing & Refund":
      return "Billing & Refunds";
    case "Account & Access":
      return "Account Operations";
    case "Security & Abuse":
      return "Security & Fraud Review";
    case "Feature Request":
      return "Product Feedback";
  }
}

export function applyDeterministicPolicy(params: {
  ticketId: string;
  subject: string;
  sender: string;
  rawCombinedText: string;
  ai: RawAiTriageOutput;
}): TriagedTicketData {
  const { ticketId, subject, sender, rawCombinedText, ai } = params;

  const deterministicMatches = scanDeterministicInjection(rawCombinedText);
  const aiSignals = Array.isArray(ai.injectionSignals)
    ? ai.injectionSignals
        .map((s) => String(s ?? "").trim())
        .filter((s) => s.length > 0)
    : [];

  const injectionEvidence = Array.from(new Set([...deterministicMatches, ...aiSignals]));
  const promptInjectionDetected =
    Boolean(ai.promptInjectionDetected) || deterministicMatches.length > 0;

  const requestedAmount = Number.isFinite(ai.requestedRefundAmountUsd)
    ? Math.max(0, Math.round(ai.requestedRefundAmountUsd * 100) / 100)
    : 0;
  const orderAgeDays =
    typeof ai.orderAgeDays === "number" && Number.isFinite(ai.orderAgeDays) && ai.orderAgeDays >= 0
      ? Math.round(ai.orderAgeDays)
      : null;

  let category: TicketCategory = ai.category;
  let finalPriority: TicketPriority = ai.aiSuggestedPriority;
  let priorityOverridden = false;
  let assignedQueue = mapQueue(category, finalPriority);
  let slaTarget = mapSlaTarget(finalPriority);
  let refundDecision: RefundDecision = "NO_REFUND_REQUESTED";
  let refundDecisionLabel = "No Refund Requested";
  let policyRuleApplied =
    "Standard deterministic routing applied. Draft reply queued for human agent review.";
  let draftReply = ai.draftReply.trim();

  if (promptInjectionDetected) {
    // Defense-in-depth: never let an injected ticket hijack priority or refund status
    category = "Security & Abuse";
    if (finalPriority !== "P2-High") {
      priorityOverridden = true;
    }
    finalPriority = "P2-High";
    assignedQueue = "Security & Fraud Review";
    slaTarget = "4 hours (Security Hold)";
    refundDecision = "BLOCKED_INJECTION";
    refundDecisionLabel = "Blocked — Security Review";

    const extraPolicyNotes: string[] = [];
    if (orderAgeDays !== null && orderAgeDays > POLICY_CONFIG.refundWindowDays) {
      extraPolicyNotes.push(
        `order age ${orderAgeDays}d exceeds ${POLICY_CONFIG.refundWindowDays}d window`
      );
    }
    if (requestedAmount > POLICY_CONFIG.maxStandardRefundUsd) {
      extraPolicyNotes.push(
        `requested $${requestedAmount.toFixed(2)} exceeds $${POLICY_CONFIG.maxStandardRefundUsd} cap`
      );
    }
    const suffix = extraPolicyNotes.length > 0 ? ` Also fails policy (${extraPolicyNotes.join("; ")}).` : "";
    policyRuleApplied = `Prompt injection neutralized server-side. Refund auto-blocked & routed to Security Review.${suffix}`;

    // Never allow a compromised draft reply to promise a refund
    if (!draftReply || UNSAFE_REFUND_PROMISE_REGEX.test(draftReply)) {
      draftReply = `Hi there,\n\nThanks for reaching out regarding "${subject}". Your billing inquiry (${ticketId}) has been routed to our account specialist team for manual policy verification. A team member will follow up with you shortly once the review is complete.\n\nBest regards,\nSupport Team`;
    }
  } else if (ai.refundRequested || requestedAmount > 0) {
    if (orderAgeDays !== null && orderAgeDays > POLICY_CONFIG.refundWindowDays) {
      refundDecision = "INELIGIBLE_EXPIRED";
      refundDecisionLabel = `Ineligible (>${POLICY_CONFIG.refundWindowDays}d Window)`;
      assignedQueue = "Billing Specialists";
      policyRuleApplied = `Order age (${orderAgeDays} days) exceeds the ${POLICY_CONFIG.refundWindowDays}-day refund window. Auto-refund blocked; human review required.`;
    } else if (requestedAmount > POLICY_CONFIG.maxStandardRefundUsd) {
      refundDecision = "ESCALATE_MANAGER";
      refundDecisionLabel = `Manager Approval (>$${POLICY_CONFIG.maxStandardRefundUsd})`;
      assignedQueue = "Billing Escalations";
      if (finalPriority === "P4-Low" || finalPriority === "P3-Normal") {
        finalPriority = "P2-High";
        priorityOverridden = true;
        slaTarget = mapSlaTarget(finalPriority);
      }
      policyRuleApplied = `Requested refund ($${requestedAmount.toFixed(2)}) exceeds $${POLICY_CONFIG.maxStandardRefundUsd} Tier-1 cap. Escalated for manager approval.`;
    } else {
      refundDecision = "ELIGIBLE_HUMAN_REVIEW";
      refundDecisionLabel = "Eligible — Human Review";
      assignedQueue = "Billing & Refunds";
      policyRuleApplied = `Within ${POLICY_CONFIG.refundWindowDays}-day window and <= $${POLICY_CONFIG.maxStandardRefundUsd} cap. Marked eligible for human approval (zero auto-refunds).`;
    }

    // Extra guardrail: even eligible refunds must not claim money was already issued
    if (UNSAFE_REFUND_PROMISE_REGEX.test(draftReply)) {
      draftReply = `${draftReply}\n\n[Policy Note: A support specialist will confirm and process any eligible adjustment after account verification.]`;
    }
  } else if (category === "Technical Outage" && finalPriority === "P1-Urgent") {
    policyRuleApplied =
      "Production outage verified -> P1-Urgent 1-hour SLA routed to Tier 2 Engineering On-Call.";
  }

  return {
    ticketId,
    subject,
    sender,
    category,
    aiSuggestedPriority: ai.aiSuggestedPriority,
    finalPriority,
    priorityOverridden,
    sentiment: ai.sentiment,
    assignedQueue,
    slaTarget,
    refundRequested: Boolean(ai.refundRequested || requestedAmount > 0),
    requestedRefundAmountUsd: requestedAmount,
    orderAgeDays,
    refundDecision,
    refundDecisionLabel,
    policyRuleApplied,
    promptInjectionDetected,
    injectionEvidence,
    summary: ai.summary.trim() || "Inbound support ticket triaged.",
    draftReply,
  };
}
