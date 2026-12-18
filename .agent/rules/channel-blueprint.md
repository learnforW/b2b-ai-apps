---
trigger: always_on
description: Core workspace architecture, YouTube-ready UI/UX, security, privacy, and pnpm standards mirrored from AGENTS.md for all learnforw episodes.
---

# learnforw Channel Blueprint (Mirrored Core Rules)

These rules mirror `AGENTS.md` and apply unconditionally to all work in `C:\YT-Antigravity-Apps`.

## 1. Tech Stack & Cost Discipline
- **Package Manager:** ALWAYS use `pnpm` (deduplicated via `C:\.pnpm-store`). NEVER run `npm install`.
- **Stack:** Next.js (App Router) + TypeScript + Tailwind CSS + `lucide-react`.
- **AI SDK:** Official `@google/genai` SDK defaulting to **`gemini-3.5-flash-lite`** (`process.env.GEMINI_MODEL || "gemini-3.5-flash-lite"`).
- **Deployment:** Vercel Free Tier (`learnforw`). Every app MUST pass `pnpm build` with zero TypeScript or ESLint errors.
- **Persistence:** Default to stateless / client-side (`localStorage`, CSV/JSON export) unless an episode explicitly requires a free-tier DB. No paid dependencies.

## 2. Folder Isolation
- Place every episode in `apps/epXX-short-slug/` (e.g., `apps/ep01-invoice-extractor/`).
- NEVER modify previous episode folders unless explicitly instructed.
- Put shared reusable docs or test assets in `shared-assets/`.

## 3. YouTube-Ready UI/UX (1080p OBS)
- Modern B2B SaaS styling (Vercel/Linear aesthetic): crisp high-contrast Light/Dark slate palette, generous whitespace, minimum `14px–16px` readable body text.
- Consistent Header Bar: App title + subtle `learnforw` badge + top-right **"Load Demo Data"** button.
- Mandatory 1-click **"Load Demo Data"** loader for realistic B2B inputs on camera.
- Transparent feedback: clear loading states, real processing time, and practical exports (Copy, CSV/JSON export, Download Report).

## 4. Security, Privacy & Packaging
- **Zero Leaks:** NEVER include personal OS user paths (`C:\Users\...`), machine usernames, or corporate email addresses in code, docs, sample data, or commits. Confirm commits resolve to `.gitconfig-channel` (`learnforw`).
- **Server-Side AI Only:** Call `@google/genai` exclusively inside Next.js Route Handlers (`app/api/.../route.ts`) using `process.env.GEMINI_API_KEY`. NEVER expose keys to the browser or via `NEXT_PUBLIC_`.
- **Required Episode Files:** Every `apps/epXX-short-slug/` folder MUST contain `.env.example` (blank values), `.gitignore` (blocking `.env*`, `node_modules`, `.next`, `.vercel`), and `README.md` (3-step `pnpm` setup + 1-click Vercel deploy).
- **Honest Error Handling:** Show clean UI error banners for missing API keys, rate limits, or bad uploads. NEVER fabricate AI outputs with hardcoded mock responses when real API execution is requested.

## 5. Standard Build Pipeline
- Whenever building an episode (`"Build Episode EPXX"` or `@yt-b2b-app-builder`), follow `.agent/skills/yt-b2b-app-builder/SKILL.md` strictly (including the Gate 1 pause for `APPROVE`) and keep `CHANNEL_TRACKER.md` up to date.
