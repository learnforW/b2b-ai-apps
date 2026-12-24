# AI Security Questionnaire & Vendor Compliance Autofiller (`EP06` — `learnforw`)

Autofill 80-row enterprise vendor security questionnaires in seconds using **Next.js (App Router)**, **Gemini 3.5 Flash-Lite (`@google/genai`)**, and a deterministic server-side **Evidence-Locked Policy Gate** that prevents AI from hallucinating `"Yes"` on unsupported certifications (ISO 27001, SOC 2 Type II, HIPAA BAA, FedRAMP, PCI-DSS).

> **Compliance Disclaimer:** Draft answers are generated solely from your uploaded policy documents for operational speed. **Not legal or compliance advice.** Always have your Security or Legal team review responses before submitting to enterprise buyers. All sample company and policy files are 100% fictional.

---

## Key Features
- **1-Click `Load Demo Data`:** Loads a fictional 12-clause internal InfoSec policy (`Northwind Cloud Analytics Inc.`) + an **80-row Meridian Global Bank Enterprise Security Questionnaire** blocking a `$45,000` B2B deal.
- **Deterministic Evidence-Locked Policy Gate (`src/lib/policy-gate.ts`):**
  1. Indexes any uploaded `.md`/`.txt` security policy into numbered `[POL-XX]` clauses.
  2. Requires Gemini to return both a `citedClauseId` and an exact `verbatimQuote`.
  3. Server-side TypeScript verifies every clause ID, checks verbatim quote substring/token containment (`>= 72%`), blocks prompt-injection overrides inside spreadsheet cells, and suppresses any `"YES"` claim on high-liability certifications (`ISO 27001`, `SOC 2 Type II`, `HIPAA BAA`, `PCI-DSS`, `FedRAMP`, `CREST Pen Test`, `CMEK/BYOK`, `EU-Only Residency`, `$10M+ Cyber Insurance`) unless explicit, non-negated proof exists in the cited policy clause.
- **Vercel Free-Tier Safe:** 4 MB max file limit, sequential 20-question API batching, and a lightweight per-IP production rate guard (auto-bypassed in development).
- **Excel-Ready Exports:** RFC 4180 + UTF-8 BOM (`\uFEFF`) CSV export + Audit JSON export + inline human review sign-off.

---

## 3-Step Local Setup (`pnpm`)

1. **Install dependencies:**
   ```bash
   pnpm install
   ```
2. **Add your free Gemini API key:**
   Copy `.env.example` to `.env.local` and paste a free key from [Google AI Studio](https://aistudio.google.com/):
   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   ```
3. **Run the development server:**
   ```bash
   pnpm dev
   ```
   Open [http://localhost:3000](http://localhost:3000) and click **Load Demo Data** in the top right.

---

## 1-Click Vercel Free-Tier Deploy

1. Push this folder to GitHub or import `apps/ep06-security-questionnaire` in [Vercel](https://vercel.com/new).
2. Set the **Root Directory** to `apps/ep06-security-questionnaire`.
3. Add `GEMINI_API_KEY` under **Project Settings → Environment Variables** and click **Deploy**.

---

## Sample Files Included (`sample-data/`)
- `northwind-security-policy.md` — 100% fictional 12-clause internal security policy.
- `meridian-bank-80q-questionnaire.csv` — 80-row enterprise bank security questionnaire across 6 compliance domains.
- `adversarial-trap-questions.csv` — 5 high-liability certification traps + a prompt-injection cell to stress-test the Evidence-Locked Policy Gate.
