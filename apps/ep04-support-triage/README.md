# AI Support Ticket & Refund Triage Router (`EP04` — `learnforw`)

A free, production-hardened B2B support ticket and refund triage router built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **Gemini 3.5 Flash-Lite** (`@google/genai`), deployable for `$0/mo` on the Vercel Hobby tier.

> **Disclaimer:** Draft triage only — human review required before sending replies or issuing refunds.

## Key Production Features
- **Prompt Injection Defense (XML Fencing):** Wraps every inbound ticket inside escaped `<untrusted_ticket>...</untrusted_ticket>` delimiters and combines LLM detection with a server-side heuristic scanner.
- **Deterministic Server-Side Refund Policy Engine:** Code — never the LLM — enforces your `$150` Tier-1 cap, `30-day` refund window, security holds, and zero auto-refund guardrails.
- **Strict `responseSchema` Enums:** Enforces validated JSON enums for category, priority, sentiment, and injection flags via `gemini-3.5-flash-lite`.
- **Vercel Free-Tier Guardrails:** `4 MB` max per file, `20,000` char cap, sequential 1-ticket-per-request queue, and a lightweight per-IP production rate guard (`20 tickets/hour`, auto-bypassed in local dev).
- **1-Click Exports:** Editable SLA-ready draft replies (`Copy SLA Reply`), `Copy JSON`, and **RFC 4180 + UTF-8 BOM (`\uFEFF`) CSV** ready for Excel, Zendesk, or HubSpot.

---

## 3-Step Local Setup (`pnpm`)

1. **Install dependencies:**
   ```bash
   cd apps/ep04-support-triage
   pnpm install
   ```
2. **Add your free Gemini API key** (get one at [Google AI Studio](https://aistudio.google.com/)):
   ```bash
   cp .env.example .env.local
   # Paste your key into GEMINI_API_KEY=... inside .env.local
   ```
3. **Run the local dev server:**
   ```bash
   pnpm dev
   ```
   Open `http://localhost:3000` and click **Load Demo Data** in the top-right corner to run 3 fictional B2B support tickets (including 1 live prompt-injection refund attack).

---

## 1-Click Vercel Free-Tier Deploy

1. Push this repo (or fork `learnforW/b2b-ai-apps`) to GitHub.
2. Import the project in [Vercel](https://vercel.com/new) and set **Root Directory** to `apps/ep04-support-triage`.
3. Add `GEMINI_API_KEY` under **Environment Variables** (server-side only — never use `NEXT_PUBLIC_`) and click **Deploy**.
