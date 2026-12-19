# EP03 SPEC — AI Resume & Candidate Shortlist Screener (`ep03-resume-screener`)

## 1. Episode & Target SME Pain Point
- **Target Audience:** US/UK/CA/AU hiring managers, startup founders, agencies, and SMB operations leads screening 30–100+ PDF resumes per open role.
- **Manual Workflow Replaced:** Manually skimming resumes for 4–8 minutes each in scattered spreadsheets, or paying **`$149–$350/mo`** (`$1,788–$4,200/yr`) for ATS & AI Recruiting add-ons (e.g., Greenhouse AI, Lever AI).
- **Core Technical Catch (Production Gotcha):** Naive `"score this resume 1–100"` LLM prompts suffer from **score drift, hallucinated arithmetic, and unexplainable rankings**. This app separates **Evidence Extraction** (Gemini 3.5 Flash-Lite returns strict enum match levels `Strong | Partial | Missing` + verbatim quotes) from **Deterministic Server-Side TypeScript Math** (fixed rubric weights, server-verified verbatim quotes, and auditable shortlist tiers — zero LLM arithmetic).
- **Fairness & Privacy Guardrails:** Evaluates strictly on role skills, experience, and job requirements (no protected demographic attributes), uses 100% fictional US sample resumes (`@example.com`, `555-01xx`), and displays a subtle footer disclaimer: *"For screening assistance only — not automated hiring decisions."*

## 2. Core User Flow (3 Main Steps)
1. **Step 1 — Configure Weighted Rubric & Upload Resumes (or Click "Load Demo Data"):** Review or edit the 5-criterion Job Description rubric (100 total weight points, Must-Have flags), then drag-and-drop PDF/TXT/MD resumes (`<= 4 MB` per file, sequential `1 file per API request`) or click **"Load Demo Data"** to screen 3 fictional US engineering candidates through the real server-side API.
2. **Step 2 — Server-Side Gemini Evidence Extraction + Deterministic Scoring:** `POST /api/screen` sends each resume + rubric to `gemini-3.5-flash-lite` (`@google/genai`, strict `responseSchema` enums), deterministically verifies every verbatim quote against the source PDF/TXT text, and calculates weighted points, totals (`0–100`), and Shortlist/Review/Pass tiers in pure TypeScript.
3. **Step 3 — Audit Ranked Shortlist & Export:** Click any candidate row to inspect criterion-by-criterion verbatim evidence and deterministic score math, filter by tier (`All`, `Shortlist`, `Review`, `Pass`), **Copy JSON**, or **Export CSV (RFC 4180 + UTF-8 BOM `\uFEFF`)** ready for Excel/Google Sheets/ATS import.

## 3. API Route Schema (`POST /api/screen`)
- **Runtime:** Node.js (`export const runtime = "nodejs"; export const maxDuration = 30;`)
- **Request Payload:** `multipart/form-data` containing:
  - `file`: Single PDF (`application/pdf`), TXT (`text/plain`), or Markdown (`text/markdown`) resume (`<= 4 MB`)
  - `jobTitle`: String (e.g., `Senior Full-Stack Engineer (TypeScript & Next.js)`)
  - `rubric`: JSON string array of `{ id, label, description, weight, required }`
- **Validated JSON Success Response (`200 OK`):**
  ```json
  {
    "data": {
      "candidateName": "Maya Chen",
      "currentTitle": "Senior Software Engineer",
      "location": "Austin, TX",
      "email": "maya.chen@example.com",
      "yearsExperience": 6,
      "executiveSummary": "2-sentence skills-focused summary grounded in resume evidence.",
      "totalScore": 95,
      "maxScore": 100,
      "tier": "Shortlist",
      "missingMustHaves": [],
      "verifiedEvidenceCount": 5,
      "totalCriteriaCount": 5,
      "criteriaResults": [
        {
          "criterionId": "c1",
          "label": "TypeScript & Next.js Production (4+ yrs)",
          "weight": 30,
          "required": true,
          "matchStatus": "Strong",
          "pointsEarned": 30,
          "verbatimEvidence": "Exact bullet copied verbatim from resume...",
          "quoteVerified": true,
          "matchMethod": "exact",
          "rationale": "Concise 1-sentence skills explanation."
        }
      ],
      "interviewQuestions": [
        "Targeted follow-up question grounded in a gap or architecture bullet."
      ]
    },
    "meta": {
      "fileName": "maya-chen-resume.pdf",
      "mimeType": "application/pdf",
      "model": "gemini-3.5-flash-lite",
      "processingMs": 1950,
      "sourceCharsExtracted": 2640
    }
  }
  ```
- **Error Responses:**
  - `400 INVALID_INPUT` (empty file, `> 4 MB`, unsupported MIME type, or invalid rubric)
  - `429 RATE_LIMITED` (per-IP production rate guard `15 screens/hour`, auto-bypassed in local dev, or upstream Gemini quota)
  - `503 MISSING_API_KEY` / `INVALID_API_KEY`
  - `502 SCREEN_FAILED` (upstream empty/unparseable response)

## 4. Required Sample Files (100% Fictional US Data)
- `public/demo-resumes/maya-chen-resume.pdf` & `sample-data/maya-chen-resume.pdf` — Strong Shortlist candidate
- `public/demo-resumes/derek-patel-resume.pdf` & `sample-data/derek-patel-resume.pdf` — Mid-tier Review candidate
- `public/demo-resumes/jordan-brooks-resume.pdf` & `sample-data/jordan-brooks-resume.pdf` — Pass / non-matching stack candidate
- `sample-data/elena-torres-resume.txt` — Extra plain-text strong candidate for manual drag-and-drop QA

## 5. Estimated Vercel & Gemini API Cost
- **Hosting:** Vercel Hobby Free Tier (`$0/mo`, stateless Route Handler + `localStorage`).
- **Gemini API (`gemini-3.5-flash-lite`):** ~1,200 input tokens + ~700 output tokens per resume ≈ `$0.0004` per resume (~`$0.40` per 1,000 resumes vs `$1,788–$4,200/yr` ATS AI add-ons).
