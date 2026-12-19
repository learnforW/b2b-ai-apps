# EP02 Recording & Demo Script — AI Contract & NDA Red-Flag Reviewer

## 1. Pre-Recording Setup Checklist
- [ ] Resolution locked to `1920×1080` at `100%` browser zoom in crisp Dark Mode (default).
- [ ] `.env.local` configured with valid `GEMINI_API_KEY` (never open `.env.local` on camera).
- [ ] `sample-data/` folder open for drag-and-drop (`apex-agency-msa-2026.pdf`, `northstar-vendor-nda-2026.pdf`, `harborview-saas-order-form.txt`).
- [ ] Local dev server running on `http://localhost:3002` (`pnpm dev -- -p 3002`) or verified live Vercel URL open.

## 2. 30-Second Intro Hook Demo
1. Open the app in Dark Mode showing the clean header (`Contract Red-Flag Reviewer` + `learnforw` badge + top-right **Load Demo Data**).
2. Click **Load Demo Data** — show the 2-contract sequential queue (`apex-agency-msa-2026.pdf` and `northstar-vendor-nda-2026.pdf`) processing live with real Gemini 3.5 Flash-Lite latency.
3. Highlight the KPI bar: total elapsed speed, Deterministic Risk Score, High-Risk Red Flags, and **Verified Verbatim Quotes** (`X/X` grounded!).
4. Click **Copy Redline Email** and **Export CSV** to prove instant business output.

## 3. Core Build Walkthrough
1. Show `src/lib/grounding.ts` (`verifyQuoteAgainstSource` + `calculateDeterministicRiskScore`) — explain why legal AI tools must verify quotes server-side instead of trusting LLM paraphrases or arbitrary scores.
2. Show `src/app/api/review/route.ts` — highlight `4 MB` per-file limit (safe under Vercel's `4.5 MB` serverless cap), `responseSchema` strict enums, and `checkRateLimit` (`15 reviews/hr` in prod, bypassed in dev).
3. Show `src/lib/export-utils.ts` — RFC 4180 escaping + UTF-8 BOM (`\uFEFF`) for clean Excel/Google Sheets opening.

## 4. Live Edge-Case Test & CTA
1. Switch between the MSA and NDA in the queue; click **Edit** on a Suggested Redline, preview the live Redline Email draft, and copy JSON.
2. Drop an unsupported file or test validation to show the honest red error banner.
3. Point viewers to the live Vercel URL and free GitHub repo in the description (and note: *not legal advice — for review assistance only*).
