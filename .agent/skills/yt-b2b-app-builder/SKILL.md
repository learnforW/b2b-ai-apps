---
name: yt-b2b-app-builder
description: >-
  Runs the standardized 5-Gate YouTube B2B App Builder pipeline (Spec & Approval -> Scaffold & Build -> Local Verification & Browser QA -> Recording & Lead Magnet Kit -> Deploy & Packaging Checklist) for learnforw episodes. Use whenever the user says "Build Episode [EPXX]" (e.g., "Build Episode EP01") or invokes @yt-b2b-app-builder.
---

# YouTube B2B App Builder (`@yt-b2b-app-builder`)

Use this skill to design, build, QA, script, and package any episode app inside `C:\YT-Antigravity-Apps` in strict compliance with `AGENTS.md` and `.agent/rules/channel-blueprint.md`.

## Pre-Flight Check
1. Read `AGENTS.md` and `CHANNEL_TRACKER.md` to confirm the episode number (`EPXX`), slug (`apps/epXX-short-slug/`), target niche, and ensure no prior episode folders are touched.
2. Confirm `pnpm` is used for all package operations (NEVER `npm install`).

---

## Gate 1 — Spec & Architecture Plan (MANDATORY PAUSE)

**Goal:** Align on scope, user flow, API contract, and cost before writing any application code.

1. Create `apps/epXX-short-slug/SPEC.md` (concise 1-page spec) containing:
   - **Episode & Target SME Pain Point:** Who uses it, what manual workflow it replaces, and the measurable time/cost ROI.
   - **Core User Flow (Max 3 Main Steps):** Step 1 (Input / Load Demo Data) -> Step 2 (Server-Side Gemini Flash Processing) -> Step 3 (Structured Output + Copy/CSV/JSON/Report Export).
   - **API Route Schema:** Next.js Route Handler path (`app/api/.../route.ts`), request payload/content-type, validated JSON response schema, and error response codes (`400`, `429`, `500`, `503` for missing `GEMINI_API_KEY`).
   - **Required Sample Files:** Exact realistic dummy B2B test assets to create in `apps/epXX-short-slug/sample-data/` and what the 1-click "Load Demo Data" button loads.
   - **Estimated Vercel & Gemini API Cost:** Confirm Vercel Free Tier compatibility + Gemini Flash token/cost estimate (zero paid third-party dependencies).
2. Present a concise summary of `SPEC.md` to the user and **STOP**.
3. **Hard Gate Rule:** Wait for the user to reply **`APPROVE`** (or provide revisions) before scaffolding or writing any code.

---

## Gate 2 — Scaffold & Build

**Entry Condition:** User explicitly approved Gate 1 (`APPROVE`).

1. Update the episode row in `CHANNEL_TRACKER.md` status to `Building`.
2. Scaffold the isolated Next.js (App Router + TypeScript + Tailwind CSS) project inside `apps/epXX-short-slug/` using `pnpm` (store deduplicated via `C:\.pnpm-store`). Install `lucide-react` and `@google/genai` via `pnpm add`.
3. Implement the application strictly following `AGENTS.md`:
   - **Server-Side AI Route (`app/api/.../route.ts`):** Uses `@google/genai` with a Gemini Flash model reading `process.env.GEMINI_API_KEY`. Validates inputs, enforces structured output, measures real execution latency, and returns clean JSON errors (missing key, rate limit, invalid file/payload). NEVER fake AI output with hardcoded mock responses.
   - **YouTube-Ready UI (1080p OBS):** Clean Vercel/Linear slate palette (high-contrast Light/Dark support), generous whitespace, minimum `14px–16px` readable body text.
   - **Standard Header Bar:** App title + subtle `learnforw` badge + top-right **"Load Demo Data"** button.
   - **Transparent Status & ROI Outputs:** Clear loading indicator, real processing time display, human-readable error banner, and practical export actions (Copy, Export CSV/JSON, and/or Download Report).
4. Add mandatory packaging files inside `apps/epXX-short-slug/`:
   - `.env.example` (required env vars with blank values)
   - `.gitignore` (blocking `.env*`, `node_modules`, `.next`, `.vercel`)
   - `README.md` (concise 3-step `pnpm` local setup + 1-click Vercel deploy instructions)

---

## Gate 3 — Local Verification & Browser QA

**Goal:** Prove the app builds cleanly and works end-to-end in a real browser before recording.

1. Update `CHANNEL_TRACKER.md` status to `QA`.
2. Run `pnpm build` inside `apps/epXX-short-slug/` and confirm **0 TypeScript errors** and **0 ESLint errors**.
3. Start the local Next.js dev server (`pnpm dev`).
4. Run live Browser QA against `http://localhost:3000`:
   - **Layout & 1080p Readability Check:** Verify Header Bar (`learnforw` badge + "Load Demo Data"), crisp contrast, no horizontal overflow, readable typography, and zero browser console errors.
   - **Error State Test:** Test invalid/missing input and verify a clean, human-readable UI error banner appears (no uncaught crashes or fake mock AI responses).
   - **Happy Path Test:** Click **"Load Demo Data"** and run the real end-to-end flow (if `GEMINI_API_KEY` is configured in `.env.local`, verify real Gemini extraction + latency + Copy/CSV/JSON exports; if `.env.local` has no key yet, verify the clean missing-key error banner and inform the user so they can supply `.env.local` for live AI verification).
5. Fix any visual, console, or functional defects and re-verify `pnpm build` passes cleanly.

---

## Gate 4 — Recording & Lead Magnet Kit

**Goal:** Make the episode immediately ready for OBS recording and GitHub/Gumroad distribution.

1. Create realistic, privacy-safe B2B test files inside `apps/epXX-short-slug/sample-data/` (e.g., dummy US business invoices, receipts, CSV datasets — strictly fictional companies/emails like `billing@northstar-supply.example`).
2. Create `apps/epXX-short-slug/DEMO_SCRIPT.md` containing:
   - **Pre-Recording Setup Checklist** (1080p browser zoom, clean tab, `.env.local` verified, `sample-data/` folder open for drag-and-drop).
   - **30-Second Intro Hook Demo:** Exact click path using "Load Demo Data" to show the finished result and ROI immediately.
   - **Core Build Walkthrough:** Key architectural highlights to show on screen (Route Handler + `@google/genai`, structured output schema, export flow).
   - **Final Live Test & CTA:** Drag-and-drop test with `sample-data/`, CSV/JSON export verification, and viewer clone/deploy callout.

---

## Gate 5 — Deploy & Packaging Checklist

**Goal:** Confirm zero leaks and 100% readiness for GitHub (`learnforw`) and Vercel deployment.

Run and verify every item before marking the episode ready:
- [ ] `apps/epXX-short-slug/README.md` has accurate 3-step `pnpm` setup + 1-click Vercel deploy instructions.
- [ ] `apps/epXX-short-slug/.env.example` lists required keys with blank values only.
- [ ] `apps/epXX-short-slug/.gitignore` blocks `.env*`, `node_modules`, `.next`, `.vercel`.
- [ ] **Privacy Audit:** Search `apps/epXX-short-slug/` for personal OS user paths (`C:\Users\`, `/Users/`), real secrets, or corporate email addresses — must return **0 matches**.
- [ ] **Git Identity Check:** Verify `git config user.name` (`learnforw`) and `git config user.email` resolve to `.gitconfig-channel`.
- [ ] **Clean Status & Build:** Confirm `git status` shows no unintended files or edits to previous episodes, and `pnpm build` succeeds.
- [ ] **Tracker Update:** Update `CHANNEL_TRACKER.md` with the latest status (`QA`, `Deployed`, or `Published`), Live Vercel URL, and GitHub Repo URL once deployed/pushed.
