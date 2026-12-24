# GEO Visibility Auditor (`ep05-geo-auditor`)

Built for **LearnForWork (`@learnforw`)** — **Episode 05**.  
Audit any B2B landing page for **AI-Search (ChatGPT, Perplexity, Gemini) Citability** using **Next.js App Router + `@google/genai` (`gemini-3.5-flash-lite`)** with **Deterministic Scoring & Evidence-Locked Citation Verification**.

## Why It Matters
Traditional `$99–$299/mo` GEO/AI-SEO audit tools charge recurring fees—and naive LLM prompts often hallucinate scores or invent quotes that don't exist on your page. This `$0`-hosted tool verifies every extracted quote verbatim against the source text on the server before computing the final `0–100` GEO score, and generates ready-to-paste **JSON-LD Schema** + **`llms.txt`**.

## 3-Step Local Setup (`pnpm`)

1. **Install dependencies:**
   ```bash
   pnpm install
   ```
2. **Configure environment variables:**
   ```bash
   cp .env.example .env.local
   ```
   Add your free-tier `GEMINI_API_KEY` from Google AI Studio inside `.env.local`.
3. **Run locally:**
   ```bash
   pnpm dev
   ```
   Open `http://localhost:3000` and click **Load Demo Data** (`Sample: Before` vs `Sample: GEO Ready`).

## 1-Click Vercel Deploy
1. Push this folder to GitHub or import `apps/ep05-geo-auditor` in Vercel.
2. Add `GEMINI_API_KEY` (and optional `GEMINI_MODEL=gemini-3.5-flash-lite`) in **Project Settings → Environment Variables**.
3. Deploy on the **Vercel Hobby Free Tier** (enforces 4 MB max file upload, 1 file per request, and a 15 req/hr production IP rate guard).
