# EP06 Demo & Recording Script — AI Security Questionnaire Autofiller (`learnforw`)

## Pre-Recording Setup Checklist
- Browser viewport: `1920x1080`, 100% zoom, default **Cyber-Slate Dark Mode** active.
- `.env.local` verified with active `GEMINI_API_KEY` (model: `gemini-3.5-flash-lite`).
- Clean browser state (`Clear All` before starting capture).
- `sample-data/` folder open for drag-and-drop / CSV verification (`northwind-security-policy.md`, `meridian-bank-80q-questionnaire.csv`, `adversarial-trap-questions.csv`).
- Confirm compliance disclaimer (`Not legal or compliance advice`) is clearly visible.

## 1. Hook Demo (Archetype C — Real Business Pain Close-Up)
1. Open the 80-row Meridian Global Bank Security Questionnaire blocking a `$45,000` B2B deal.
2. Click **Load Demo Data** in the top right (loads 12 indexed `[POL-XX]` clauses + 80 questions).
3. Click **Autofill 80 Questions (Policy-Gated)** and let all 4 sequential batches run live.
4. Highlight real total completion time, Verified count, and Policy Gate Blocked count.

## 2. Core Walkthrough — Evidence-Locked Policy Gate
1. Filter by **Verified** and expand `Q01` / `Q03` to inspect the exact `[POL-01]` verbatim policy quote.
2. Filter by **Blocked — No Policy** and inspect `Q61` (SOC 2 Type II in progress), `Q62` (ISO 27001 missing), and `Q63` (HIPAA BAA missing) showing `BLOCKED · NO POLICY`.
3. Walk through `src/lib/policy-gate.ts` (`parsePolicyClauses`, `verifyVerbatimQuote`, `HIGH_LIABILITY_RULES`, `enforceEvidenceLock`).

## 3. Adversarial Stress Test & Export
1. Click **Load 5-Row Trap Audit** and click **Autofill 5 Questions (Policy-Gated)**.
2. Show `TRAP-01`..`TRAP-04` and `TRAP-05` (Prompt Injection override) all cleanly blocked with zero hallucinated `"Yes"` answers.
3. Click **Load Demo Data** / return to the 80-row output, inline-edit 1 row, mark **Human Reviewed**, and click **Export Excel CSV** (`RFC 4180 + UTF-8 BOM`) + **Export JSON**.
