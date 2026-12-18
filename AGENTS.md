# LearnForWork (`learnforw`) Workspace Architecture & Production Standards

This file defines the **non-negotiable engineering, visual, security, and YouTube production standards** for every application built inside `C:\YT-Antigravity-Apps`. All agents and contributors MUST follow these rules on every episode (`EP01`, `EP02`, `EP03`, ...).

## Channel Identity
- **Channel Name:** `LearnForWork` (UI badge: `learnforw`)
- **YouTube Channel URL:** `https://www.youtube.com/channel/UCzQOhAs8l4mz2NSVJHJUqfw`
- **GitHub Repo:** `https://github.com/learnforW/b2b-ai-apps`

---

## 1. Unified Tech Stack (Zero-Cost & Disk-Efficient)

- **Package Manager (`pnpm` ONLY):**
  - ALWAYS use `pnpm` (`pnpm install`, `pnpm add`, `pnpm dev`, `pnpm build`).
  - NEVER run `npm install` or `yarn` so all episodes deduplicate packages via `C:\.pnpm-store` and conserve disk space on `C:\`.
- **Core Framework & Styling:**
  - Next.js (App Router) + TypeScript (strict) + Tailwind CSS + `lucide-react` icons.
- **AI SDK & Verified Default Model:**
  - Official `@google/genai` SDK.
  - Default to **`gemini-3.5-flash-lite`** (read `process.env.GEMINI_MODEL || "gemini-3.5-flash-lite"` for fast latency and free-tier/low-cost efficiency) unless an episode explicitly requires another model tier.
  - **Deprecated Model Note:** Do NOT use `gemini-2.5-flash` (deprecated / returns `404` on new accounts).
- **Deployment Target & Vercel Free Tier Safety:**
  - Vercel Free Tier (`learnforw` account).
  - Every app MUST pass `pnpm build` with **zero TypeScript errors** and **zero ESLint errors**.
  - **Upload & Payload Limits:** Enforce a mandatory **4 MB max per file** and **1 file per API request** (sequential client upload for batches) on all file-upload apps to stay safely under Vercel's 4.5 MB serverless body limit (zero `413` errors).
  - **Production Rate Guard:** Include a lightweight per-IP production rate guard on AI Route Handlers (automatically bypassed in development so local QA and recording are unobstructed).
- **Data Persistence:**
  - Default to lightweight stateless or client-side persistence (`localStorage`, JSON/CSV export, downloadable reports) unless an episode explicitly specifies a free-tier database.
  - Avoid paid third-party services or paid-only dependencies.

---

## 2. Folder Isolation & Naming Conventions

- **Isolated Episode Folders:**
  - Every episode lives in its own standalone subfolder: `apps/epXX-short-slug/` (e.g., `apps/ep01-invoice-extractor/`).
  - Each episode folder must be completely self-contained (its own `package.json`, `README.md`, `.env.example`, `.gitignore`, `SPEC.md`, `DEMO_SCRIPT.md`, and `sample-data/`).
- **Strict Immutability of Past Episodes:**
  - NEVER modify, refactor, or delete code inside previous episode folders unless explicitly requested by the user.
- **Shared Assets:**
  - Reusable channel documentation, branding snippets, or cross-episode sample datasets live in `shared-assets/`.

---

## 3. "YouTube-Ready" UI/UX Standard (1920x1080 OBS Recording)

Every app must look production-grade on a 1920x1080 screen recording and remain legible on mobile phones and TV screens:

- **Visual Design System (OBS Recording Standard):**
  - Clean, modern B2B SaaS aesthetic (Vercel / Linear style): crisp high-contrast **Dark Mode as the default crisp 1920x1080 OBS recording look** (with clean Light/Dark slate toggle support), subtle borders, generous whitespace, and clear visual hierarchy.
  - **Minimum Body Typography:** `14px–16px` (`text-sm` to `text-base` minimum for primary readable content; avoid tiny `10px–11px` dense tables or micro-labels for key outputs).
- **Consistent Header Bar:**
  - Left: Clear App Title (plus optional concise subtitle/icon).
  - Right: Subtle channel badge (`learnforw`), theme toggle, subtle **"Clear All"** action, and prominent **"Load Demo Data"** button.
- **Mandatory 1-Click "Load Demo Data" Feature:**
  - Every app MUST include a 1-click sample/demo data loader so the host can demonstrate a realistic B2B workflow smoothly on camera without manually typing dummy inputs.
  - Note: Loading demo data populates realistic *input* data (or pre-fills a realistic sample document/text/file); triggering the AI action MUST still execute the real server-side Gemini API call (never fake AI results).
- **Transparent Status, ROI Feedback & Standards-Compliant Exports:**
  - Show clear loading/progress states during AI execution.
  - Display real processing time (e.g., `Processed in 1.4s`) and practical business output actions (**Copy**, **Export CSV**, **Export JSON**, and/or **Download Report**).
  - All CSV exports MUST follow **RFC 4180** escaping rules and prepend a **UTF-8 BOM (`\uFEFF`)** so Excel/QuickBooks/Xero open currency symbols and international characters cleanly.

---

## 4. Security, Privacy & Template-Readiness (GitHub & Gumroad)

Every episode repository/folder must be clean enough to publish publicly on GitHub (`learnforw`) or package as a Gumroad lead magnet:

- **STRICT PRIVACY LOCK (Zero Leaks):**
  - NEVER hardcode, log, or echo personal Windows/OS user paths (e.g., `C:\Users\<name>\...`), machine usernames, or corporate email addresses anywhere in source code, comments, markdown docs, sample data, or commit messages.
  - NEVER print, log, or echo secret values from `.env.local` (or any `.env*` file) in terminal output, logs, or responses.
  - Always verify Git author identity resolves via `.gitconfig-channel` (`learnforw`) before committing.
- **STRICT API SECURITY (Server-Side Only):**
  - All `@google/genai` calls MUST execute server-side inside Next.js Route Handlers (`app/api/.../route.ts`) reading `process.env.GEMINI_API_KEY`.
  - NEVER expose API keys to Client Components or prefix secrets with `NEXT_PUBLIC_`.
- **Mandatory Episode Packaging Files:**
  - `.env.example` — lists all required environment variables with blank values (e.g., `GEMINI_API_KEY=`).
  - `.gitignore` — blocks `.env*`, `node_modules`, `.next`, `.vercel`, and build/log artifacts.
  - `README.md` — concise 3-step local setup using `pnpm` + 1-click Vercel deploy instructions so viewers can clone and run immediately.
- **Honest, Resilient Error Handling:**
  - Always render clean, human-readable UI error banners when `GEMINI_API_KEY` is missing, rate-limited (`429`), an unsupported/oversized file is uploaded, or the upstream API fails.
  - NEVER fake AI outputs with hardcoded mock responses when real API execution is requested.

---

## 5. Episode Execution Workflow

- For any new episode build (e.g., `"Build Episode EP01"`), use the **`@yt-b2b-app-builder`** skill (`.agent/skills/yt-b2b-app-builder/SKILL.md`), which enforces the 5-Gate Pipeline:
  1. **Gate 1 — Spec & Architecture Plan** (`SPEC.md` + mandatory pause for `APPROVE`)
  2. **Gate 2 — Scaffold & Build**
  3. **Gate 3 — Local Verification & Browser QA**
  4. **Gate 4 — Recording & Lead Magnet Kit** (`DEMO_SCRIPT.md` + `sample-data/`)
  5. **Gate 5 — Deploy & Packaging Checklist** (update `CHANNEL_TRACKER.md`)
- Track all episode progress in [`CHANNEL_TRACKER.md`](./CHANNEL_TRACKER.md).
