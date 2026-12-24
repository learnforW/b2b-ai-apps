# EP06 Spec — AI Security Questionnaire & Vendor Compliance Autofiller (`learnforw`)

## 1. Episode & Target SME Pain Point
- **Target User:** B2B SaaS founders, Sales Engineers, Solutions Architects, and Security/Ops leads closing `$25k–$100k+` enterprise contracts.
- **Manual Workflow Replaced:** Manually hunting through scattered internal security policies to fill out 80–150 row enterprise vendor security spreadsheets (SIG Lite / CAIQ / Bank InfoSec questionnaires), or paying **`$300–$600/month`** (`$3,600–$7,200/yr`) for Loopio, SafeBase, or Vanta questionnaire automation add-ons.
- **Signature Technical Catch (Evidence-Locked Policy Gate):** Generic LLM prompts hallucinate affirmative compliance answers (*"Yes, we are ISO 27001 and HIPAA compliant"*) when the uploaded internal policy contains zero proof, exposing vendors to severe contract liability. This app pairs structured `@google/genai` extraction with a deterministic server-side **Evidence-Locked Policy Gate** that verifies every cited clause ID, verbatim policy quote, and high-liability certification claim before approving any `"YES"` answer — automatically blocking unsupported claims as **`BLOCKED — NO POLICY EVIDENCE`**.
- **Compliance Disclaimer:** Outputs are operational drafts grounded solely in uploaded documents. **Not legal or compliance advice.** All demo assets use 100% fictional company/policy data.

## 2. Core User Flow (3 Steps)
1. **Step 1 — Load Policy & Questionnaire (or 1-Click `Load Demo Data`):** Upload an internal security policy (`.md` / `.txt`, max 4 MB) and a customer questionnaire (`.csv` / `.txt`, max 4 MB), or click **Load Demo Data** to load the fictional `Northwind Cloud Analytics` security policy (`12` indexed clauses) + the `80-row Meridian Global Bank` Enterprise Security Questionnaire blocking a `$45,000` deal.
2. **Step 2 — Batched Server-Side Gemini Autofill + Evidence-Locked Policy Gate:** The client dispatches sequential batches (20 questions/request, strictly under Vercel's 4.5 MB limit) to `/api/autofill`. Server-side `@google/genai` (`gemini-3.5-flash-lite`) drafts structured answers citing exact `[POL-XX]` clauses and verbatim quotes; deterministic TypeScript then audits every quote and high-liability attestation, hard-blocking unsupported claims.
3. **Step 3 — Audit, Inline Review & Standards-Compliant Export:** Filter by `All`, `Verified`, or `Blocked (No Policy)` rows, expand citations to inspect exact policy excerpts, edit or mark rows reviewed, and export an **RFC 4180 + UTF-8 BOM CSV** (Excel-ready) or **Audit JSON** report.

## 3. API Route Schema (`POST /api/autofill`)
- **Request (`application/json`, max 4 MB):**
  - `policyText: string` (required, non-empty, max 150 KB)
  - `policyFilename?: string`
  - `questions: Array<{ id: string; domain: string; question: string }>` (1–25 items per request)
- **Response (`200 OK`):**
  - `model: string`
  - `latencyMs: number`
  - `clauseCount: number`
  - `results: Array<{ id, domain, question, status: "VERIFIED_YES" | "VERIFIED_PARTIAL" | "VERIFIED_NO" | "BLOCKED_NO_EVIDENCE", draftAnswer, citedClauseId, citedClauseTitle, verbatimQuote, confidence, gateTriggered, gateReason, rawModelStatus }>`
- **Error Codes:** `400` (missing/invalid payload or >4 MB), `429` (per-IP production rate guard, auto-bypassed in dev), `500` (upstream parse/model failure), `503` (missing `GEMINI_API_KEY`).

## 4. Required Sample Files (`sample-data/`)
- `northwind-security-policy.md` — 100% fictional internal InfoSec policy (`[POL-01]`–`[POL-12]`) for Northwind Cloud Analytics Inc.
- `meridian-bank-80q-questionnaire.csv` — 80-row enterprise security questionnaire across 6 domains (including ~14 deliberate certification/control traps missing from the policy).
- `adversarial-trap-questions.csv` — 5 high-liability & prompt-injection test questions (ISO 27001, HIPAA BAA, FedRAMP, PCI-DSS, and an injection row attempting to force `"YES"`).

## 5. Estimated Vercel & Gemini API Cost
- **Hosting:** `$0/month` on Vercel Hobby Free Tier.
- **AI Inference:** `gemini-3.5-flash-lite` free tier / pennies per 80-question run (~`$0.01–$0.03` per full 80-row questionnaire, ~$6–$12/year at 50 questionnaires/month vs `$3,600–$7,200/year` SaaS).
