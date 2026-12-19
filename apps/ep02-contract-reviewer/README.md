# EP02 — AI Contract & NDA Red-Flag Reviewer (`learnforw`)

A production-ready, zero-subscription B2B Contract & NDA Red-Flag Reviewer built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **Google Gemini 3.5 Flash-Lite** (`@google/genai`).

- **Server-Side Verbatim Quote Grounding:** Verifies every AI-extracted quote directly against the source PDF/TXT contract text to flag verified quotes vs paraphrases.
- **Deterministic Risk Scoring:** Computes `0–100` risk scores server-side from structured severity counts instead of relying on LLM arithmetic.
- **Vercel Free-Tier Safe:** Enforces a strict `4 MB` max per file, sequential 1-file-per-request batching (zero `413` errors), and a `15 reviews/hour` per-IP production rate guard (auto-bypassed in dev).
- **Business Exports:** 1-click **Copy Redline Email**, **RFC 4180 + UTF-8 BOM CSV Risk Matrix**, **JSON**, and **Markdown Report**.

> *Not legal advice — for review assistance only.*

---

## Quickstart (3 Steps with `pnpm`)

1. **Install dependencies:**
   ```bash
   pnpm install
   ```
2. **Add your free Gemini API key:**
   Copy `.env.example` to `.env.local` and paste a key from [Google AI Studio](https://aistudio.google.com/):
   ```bash
   cp .env.example .env.local
   # Edit .env.local -> GEMINI_API_KEY=your_key_here
   ```
3. **Run locally:**
   ```bash
   pnpm dev
   ```
   Open `http://localhost:3000` and click **Load Demo Data** in the top right to audit the included fictional Agency MSA and Vendor NDA live.

---

## 1-Click Deploy to Vercel (Free Hobby Tier)

1. Push this folder (or fork [`learnforW/b2b-ai-apps`](https://github.com/learnforW/b2b-ai-apps)) to GitHub.
2. Import the repository in [Vercel](https://vercel.com/new) and set **Root Directory** to `apps/ep02-contract-reviewer`.
3. Add the server-side environment variable `GEMINI_API_KEY` (leave `GEMINI_MODEL` blank to default to `gemini-3.5-flash-lite`) and click **Deploy**.
