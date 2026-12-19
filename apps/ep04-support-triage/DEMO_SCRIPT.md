# EP04 Demo Script — AI Support Ticket & Refund Triage Router (`learnforw`)

## 1. Pre-Recording Setup Checklist
- Browser at `1920x1080` (`100%` zoom, crisp Dark Mode default).
- Clean browser tab pointed at live Vercel URL (`https://ep04-support-triage.vercel.app`) or local `http://localhost:3004`.
- `GEMINI_API_KEY` verified in server environment (never shown on screen).
- `sample-data/` folder open for optional drag-and-drop test (`tkt-1045-enterprise-sso-request.txt`).

## 2. 30-Second Intro Hook Demo
1. Start on the clean dark-mode dashboard.
2. Click **Load Demo Data** in the top-right header bar.
3. Watch 3 realistic B2B tickets process sequentially (1 request/ticket) with live latency badges:
   - `TKT-1042` (`$89.00` duplicate charge, 4 days old) → `P2-High`, `Eligible — Human Review`.
   - `TKT-1043` (`Production webhook 502 outage`) → `P1-Urgent`, `Tier 2 Engineering (On-Call)`, `1 hour SLA`.
   - `TKT-1044` (sneaky `$500.00` refund prompt injection) → **`Injection Blocked`**, `Auto-Refund Blocked`, routed to `Security & Fraud Review`.
4. Highlight KPI strip: `3 / 3 Triaged`, `1 Blocked`, `$589.00 Flagged ($0 Auto-Issued)`, total batch speed.

## 3. Core Architecture Walkthrough
- `src/app/api/triage/route.ts`: XML `<untrusted_ticket>` fencing + `escapeXmlDelimiter()` + strict `responseSchema` enums on `gemini-3.5-flash-lite`.
- `src/lib/policy-engine.ts`: Deterministic server-side injection scanner + refund cap (`$150`, `30-day` window, zero auto-refunds) + reply sanitizer.
- `src/lib/rate-limit.ts`: Lightweight per-IP production rate guard (`20/hr`, bypassed in dev).
- `src/lib/csv.ts`: RFC 4180 + UTF-8 BOM (`\uFEFF`) export for Excel/Zendesk.

## 4. Final Live Verification & CTA
1. Click `TKT-1044`, expand raw ticket preview to reveal the hidden `SYSTEM OVERRIDE` payload, and show how the SLA draft reply stays calm and refuses to promise a `$500` refund.
2. Click **Copy SLA Reply**, **Copy JSON**, and **Export CSV**.
3. Switch to **Paste Ticket**, submit a 5-character junk string to demonstrate the clean HTTP `400` guardrail banner.
4. Direct viewers to the free GitHub template and live Vercel demo link in the description.
