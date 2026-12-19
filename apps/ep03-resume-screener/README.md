# AI Resume & Candidate Shortlist Screener (EP03 · `learnforw`)

A free, production-ready B2B AI resume screener built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **Gemini 3.5 Flash-Lite** (`@google/genai`) — engineered to replace `$149–$350/mo` ATS AI recruiting add-ons on Vercel's `$0/mo` Hobby tier.

> **Fairness Notice:** For screening assistance only — not automated hiring decisions. Evaluates strictly on role skills, concrete work experience, and weighted job requirements.

## Key Engineering Highlights
- **Zero LLM Score Drift (Deterministic TypeScript Math):** Gemini 3.5 Flash-Lite returns strict enum matches (`Strong`, `Partial`, `Missing`) plus verbatim resume evidence — NEVER arbitrary numeric scores. All weighted points, `0–100` totals, Must-Have gates, and shortlist tiers are computed deterministically on the server in [`src/lib/scoring.ts`](./src/lib/scoring.ts).
- **Server-Side Verbatim Evidence Grounding:** Every extracted quote is verified against the actual uploaded PDF/TXT text before displaying a `Verified Quote` badge.
- **Vercel Free-Tier Safe:** Enforces `4 MB` max per file, sequential `1 file per API request` batching (zero `413` errors), and a per-IP production rate guard (`15 screens/hour`, auto-bypassed in local dev).
- **Excel-Ready Shortlist CSV:** Exports ranked shortlists with **RFC 4180** escaping + **UTF-8 BOM (`\uFEFF`)** + JSON copy.

---

## 3-Step Local Setup (`pnpm`)

1. **Install dependencies:**
   ```bash
   pnpm install
   ```
2. **Configure your free Gemini API key:**
   ```bash
   cp .env.example .env.local
   ```
   Open `.env.local` and paste your key from [Google AI Studio](https://aistudio.google.com/):
   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   GEMINI_MODEL=gemini-3.5-flash-lite
   ```
3. **Run locally:**
   ```bash
   pnpm dev
   ```
   Open `http://localhost:3000` and click **"Load Demo Data"** in the top right to screen 3 fictional US sample resumes immediately.

---

## 1-Click Deploy to Vercel (`$0/mo` Hobby Tier)

1. Push this folder to your GitHub repo (or import `learnforW/b2b-ai-apps` with Root Directory set to `apps/ep03-resume-screener`).
2. Add `GEMINI_API_KEY` under **Project Settings → Environment Variables**.
3. Click **Deploy** — zero database or paid add-ons required.

---

## Sample Data (`sample-data/`)
All included resumes are **100% fictional US candidates** (`@example.com`, `555-01xx` phone numbers, zero real PII):
- `maya-chen-resume.pdf` — Strong Shortlist candidate
- `derek-patel-resume.pdf` — Mid-tier Review candidate
- `jordan-brooks-resume.pdf` — Pass / non-matching stack candidate
- `elena-torres-resume.txt` — Plain-text strong candidate for drag-and-drop testing
