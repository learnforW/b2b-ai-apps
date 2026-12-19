# EP02 SPEC — AI Contract & NDA Red-Flag Reviewer (`ep02-contract-reviewer`)

## 1. Episode & Target SME Pain Point
- **Target Audience:** US/UK/CA/AU agencies, independent consultants, SaaS founders, and SMB operations managers who routinely sign vendor MSAs, client services agreements, and NDAs.
- **Manual Workflow Replaced:** Manually reading 5–20 page legal PDFs (25–45 minutes per contract) or paying `$99–$299/mo` for contract review SaaS (e.g., Spellbook / LegalOn / Juro) or `$350+/hr` for first-pass legal triage.
- **Measurable Business ROI:** Flags predatory clauses (unlimited liability, overbroad IP grabs, silent auto-renewals, one-sided non-competes) in seconds, verifies verbatim quotes server-side to prevent AI legal hallucinations, drafts a ready-to-send redline email, and exports an Excel-ready RFC 4180 Risk Matrix CSV for `$0/mo` hosting on Vercel Free Tier (`~$0.0005` per contract on Gemini 3.5 Flash-Lite).

## 2. Core User Flow (3 Main Steps)
1. **Step 1 — Upload Contracts or Click "Load Demo Data":** Drag-and-drop PDF/TXT/MD agreements (enforcing **4 MB max per file**, **1 file per API request** sequential queue) or paste contract text — or click top-right **"Load Demo Data"** to load 2 realistic B2B agreements (an Agency MSA + a One-Sided Vendor NDA) and execute real server-side Gemini analysis.
2. **Step 2 — Server-Side Gemini 3.5 Flash-Lite Review + Verbatim Grounding:** `POST /api/review` extracts structured red-flag clauses via `@google/genai` (`responseSchema`), verifies every returned `verbatimQuote` deterministically against the actual document text (`Verified Quote` vs `AI Paraphrase`), and computes deterministic server-side Risk Scores (`0–100`).
3. **Step 3 — Triage, Copy Redline Email & Export:** Filter clauses by severity (`High Risk`, `Medium`, `Low`, `Safe`), toggle clauses to include in a 1-click **Copy Redline Email**, or export **CSV Risk Matrix (RFC 4180 + UTF-8 BOM)**, **JSON**, or **Markdown Report**. Footer includes a clean, subtle disclaimer: *"Not legal advice — for review assistance only."*

## 3. API Route Schema (`POST /api/review`)
- **Runtime:** Node.js (`export const runtime = "nodejs"; export const maxDuration = 30;`)
- **Request Payload:**
  - `multipart/form-data` with either:
    - `file`: single PDF (`application/pdf`), plain text (`text/plain`), or Markdown (`text/markdown`) file (`<= 4 MB`), OR
    - `text`: raw pasted contract text (`<= 250,000 chars`) + optional `fileName`.
- **Validated JSON Success Response (`200 OK`):**
  ```json
  {
    "data": {
      "documentTitle": "Master Services Agreement",
      "documentType": "MSA",
      "counterparty": "Meridian Cloud Systems Inc.",
      "effectiveDate": "2026-04-01",
      "governingLaw": "State of Delaware",
      "executiveSummary": "2-sentence plain-English risk overview.",
      "riskScore": 84,
      "riskLevel": "Critical",
      "verifiedQuoteCount": 5,
      "totalFindingsCount": 5,
      "findings": [
        {
          "id": "rf-1",
          "clauseTitle": "Unlimited Indemnification & Consequential Damages",
          "category": "Liability & Indemnity",
          "severity": "High",
          "sectionRef": "Section 7.2",
          "verbatimQuote": "Exact sentence copied verbatim from the contract...",
          "quoteVerified": true,
          "matchMethod": "exact",
          "whyItMatters": "Plain-English business impact explanation.",
          "suggestedRedline": "Proposed balanced replacement wording."
        }
      ],
      "redlineEmailDraft": "Subject: Proposed Redlines — Master Services Agreement..."
    },
    "meta": {
      "fileName": "apex-agency-msa-2026.pdf",
      "mimeType": "application/pdf",
      "model": "gemini-3.5-flash-lite",
      "processingMs": 2840,
      "sourceCharsExtracted": 4820
    }
  }
  ```
- **Error Responses:**
  - `400 INVALID_INPUT` (empty file, `> 4 MB`, unsupported MIME type, or empty text)
  - `429 RATE_LIMITED` (per-IP production rate guard `15 reviews/hour`, bypassed in dev, or upstream Gemini quota)
  - `503 MISSING_API_KEY` / `INVALID_API_KEY`
  - `502 REVIEW_FAILED` (upstream empty/invalid response)

## 4. Required Sample Files
- `public/demo-contracts/apex-agency-msa-2026.pdf` & `sample-data/apex-agency-msa-2026.pdf` (Agency MSA with 3 High Risk + 1 Medium + 1 Safe clause)
- `public/demo-contracts/northstar-vendor-nda-2026.pdf` & `sample-data/northstar-vendor-nda-2026.pdf` (One-Sided Vendor NDA with 2 High Risk + 1 Medium + 1 Safe clause)
- `sample-data/harborview-saas-order-form.txt` (Plain-text SaaS Order Form for manual drag-and-drop testing)
- All parties and emails strictly fictional (`@apex-studio.example`, `@meridian-cloud.example`, `@northstar-logistics.example`, `@beacon-analytics.example`, `@harborview-ops.example`).

## 5. Estimated Vercel & Gemini API Cost
- **Hosting:** Vercel Hobby Free Tier (`$0/mo`, zero paid add-ons, stateless Route Handler + client `localStorage` persistence).
- **Gemini API (`gemini-3.5-flash-lite`):** ~1,500–2,500 input tokens + ~1,000 output tokens per contract ≈ `$0.0005` per contract (~`$0.50` for 1,000 contracts/year vs `$1,188–$3,588/yr` legal SaaS).
