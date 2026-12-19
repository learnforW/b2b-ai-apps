# EP03 Demo & Recording Script — AI Resume & Candidate Shortlist Screener

## 1. Pre-Recording Setup Checklist
- Display: `1920×1080`, 100% browser zoom, Dark Mode active (default).
- Verify `.env.local` has a working `GEMINI_API_KEY` (never open `.env.local` on camera).
- Clear previous shortlist state (`Clear All`) so the workspace opens clean.
- Keep `sample-data/` open in a side folder for manual drag-and-drop testing (`elena-torres-resume.txt` + invalid/oversized test file).

## 2. 30-Second Intro Hook Demo
1. Open the live app (`https://ep03-resume-screener.vercel.app`).
2. Click **"Load Demo Data"** in the top-right header.
3. Watch 3 fictional US PDF resumes (`maya-chen-resume.pdf`, `derek-patel-resume.pdf`, `jordan-brooks-resume.pdf`) process sequentially (`1 file / req`) through `POST /api/screen`.
4. Highlight the live ranked leaderboard (`#1 Maya Chen · Shortlist`, `#2 Derek Patel · Review`, `#3 Jordan Brooks · Pass`) and real processing speed.
5. Click **`#1 Maya Chen`** to show the verified verbatim evidence quotes + deterministic formula strip (`Computed in Server TypeScript · Zero LLM Arithmetic`).

## 3. Core Architecture Walkthrough
- `src/app/api/screen/route.ts`: Strict `@google/genai` `responseSchema` with `Strong | Partial | Missing` enums only (zero numeric LLM scoring), `4 MB` limit, per-IP rate guard.
- `src/lib/scoring.ts`: Deterministic weighted scoring formula + Must-Have gate + verbatim PDF quote verification (`verifyEvidenceAgainstResume`).
- `src/lib/export-utils.ts`: RFC 4180 + UTF-8 BOM (`\uFEFF`) CSV export for Excel/Sheets/ATS.

## 4. Edge-Case Stress Test & CTA
1. Drag an unsupported file (e.g., `.png` or `>4 MB` dummy file) onto the dropzone → show the clean rose validation banner (zero crash).
2. Drag `sample-data/elena-torres-resume.txt` onto the dropzone → watch her slot automatically into the ranked shortlist.
3. Click **"Export CSV"** and **"Copy JSON"** → verify clean spreadsheet columns.
4. Close with annual cost comparison (`$149–$350/mo` ATS AI add-ons vs `$0/mo` Vercel + pennies in Gemini API) and point to the free GitHub repo link in the description.
