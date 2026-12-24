# EP05 Recording & Demo Script — GEO Visibility Auditor

## Pre-Recording Setup
- Open `https://ep05-geo-auditor.vercel.app` (or `http://localhost:3005`) at `1920x1080`, `100%` zoom, **Light Mode** default.
- Keep `apps/ep05-geo-auditor/sample-data/` ready (`northstar-before.md`, `northstar-after.md`, `acme-cloud-ops.txt`).

## 1. Hook Demo (Before vs After)
1. Click **Load Demo Data** (`Sample: Before` — vague buzzword B2B page).
2. Click **Run GEO Visibility Audit** -> show low deterministic score (`~20–30/100`), missing pricing/FAQ/schema flags, and real latency.
3. Switch to **Sample: GEO Ready** -> click **Run GEO Visibility Audit** -> show score jump (`85+/100`), `5/5 Verified Quotes`, and generated **JSON-LD** + **`llms.txt`**.

## 2. Core Engineering Walkthrough
- Open `src/lib/geo-engine.ts` (`verifyQuoteInSource` + `verifyAndScoreGeoAudit`) showing how the server blocks hallucinated quotes and enforces hard structural rules before computing the `0–100` score.
- Open `src/app/api/audit/route.ts` showing `@google/genai` (`gemini-3.5-flash-lite`), `4 MB` limit, and production IP rate guard.

## 3. Exports & CTA
- Click **Export CSV** (RFC 4180 + UTF-8 BOM), **Copy JSON**, and **Download Report**.
- Point viewers to the GitHub repo and live Vercel URL in the description.
