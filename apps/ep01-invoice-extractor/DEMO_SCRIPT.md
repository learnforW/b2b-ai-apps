# EP01 OBS Recording & Demo Script — InvoiceAI Extractor (`learnforw`)

**Target Video Length:** ~7–8 minutes | **Resolution:** `1920x1080` (100% browser zoom) | **Recommended Theme:** **Dark Mode** *(crispest contrast, zero white-screen glare, and sharp separation on KPI cards, green latency pills, and expanded line-item tables)*

---

## 0. Pre-Recording Setup Checklist (2 Minutes Before Hitting Record)

- [ ] Confirm `apps/ep01-invoice-extractor/.env.local` has a valid `GEMINI_API_KEY`.
- [ ] Start the local app:
  ```bash
  cd apps/ep01-invoice-extractor
  pnpm dev
  ```
- [ ] Open `http://localhost:3000` in a clean browser profile (hide bookmarks bar, set zoom to `100%` at `1920x1080`).
- [ ] Click the **Moon icon** in the top-right header to switch to **Dark Mode** (recommended for OBS; Light Mode is also verified if you prefer a bright studio look).
- [ ] Click **Clear All** so all 4 KPI cards read `0`, `$0.00`, `$0.00`, `0 min` and the table shows the clean empty state.
- [ ] Open `apps/ep01-invoice-extractor/sample-data/` in a small File Explorer window off-camera (or on a second monitor) containing:
  1. `01-cloudscale-invoice.pdf` (`$199.72` — Software)
  2. `02-metro-office-supply-receipt.png` (`$102.62` — Office Supplies)
  3. `03-harbor-catering-invoice.png` (`$286.86` — Meals)
- [ ] Keep Excel or Google Sheets open in the background to show the exported `.csv` opening cleanly.

---

## 1. Act 1 — 30-Second Intro Hook Demo (`0:00 – 0:30`)

**Goal:** Show the finished working app and tangible bookkeeping ROI immediately before showing a single line of code.

1. **Talking Point:** *"If you run a US small business or freelance, you know the pain of typing dozens of PDF invoices and paper receipts into spreadsheets before tax season. Today we're building a $0/month AI Invoice & Receipt Extractor with Next.js and Gemini Flash."*
2. **Click Action:** Click the top-right **"Load Demo Data"** button.
3. **On-Camera Visual Payoff (~8 seconds total):**
   - Point to the **Live Extraction Queue** as each of the 3 invoices streams sequentially (`~2.6–2.9s` per file):
     - `01-cloudscale-invoice.pdf` → **CloudScale Web Services LLC** (`$199.72`, `Software`)
     - `02-metro-office-supply-receipt.png` → **METRO OFFICE SUPPLY CO.** (`$102.62`, `Office Supplies`)
     - `03-harbor-catering-invoice.png` → **Harbor Bistro & Catering LLC** (`$286.86`, `Meals`)
   - Highlight the 4 top KPI cards updating row-by-row to:
     - **Invoices Processed:** `3` (`Avg ~2.8s / file`)
     - **Total Spend:** `$589.20`
     - **Total Tax Deductible:** `$44.90` (`Sales tax on $544.30 net`)
     - **Est. Manual Time Saved:** `10.5 min`
4. **Click Action:** Click the chevron on **Harbor Bistro & Catering LLC** to reveal all 3 extracted line items, then click **Export CSV**.
5. **Hook Line:** *"Three mixed PDF and image receipts extracted to the penny, categorized for accounting, and exported to Excel in under 9 seconds—at zero hosting cost. Let's walk through how it's engineered."*

---

## 2. Act 2 — Core Architecture & Build Walkthrough (`0:30 – 5:00`)

Switch to the editor and highlight these 4 production engineering decisions that separate a real B2B tool from a toy demo:

1. **Architecture Spec ([`SPEC.md`](./SPEC.md)):**
   - Show the 3-step user flow, strict 4 MB per-file Vercel payload safety limit, and `$0/month` Vercel Hobby + Gemini Flash cost breakdown.
2. **Server-Side AI Extraction ([`src/app/api/extract/route.ts`](./src/app/api/extract/route.ts)):**
   - Point out `process.env.GEMINI_API_KEY` runs **100% server-side** (zero `NEXT_PUBLIC_` secret leaks).
   - Highlight `const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";` for instant model upgrades without code changes.
   - Show `responseMimeType: "application/json"` + `invoiceResponseSchema` enforcing strict typed fields (`vendorName`, `invoiceNumber`, `invoiceDate`, `currency`, `subtotal`, `tax`, `totalAmount`, `category` enum, `lineItems[]`).
   - Show honest error mapping (`400`, `429`, `502`, `503` — never faking mock AI responses).
3. **Public Demo Abuse Protection ([`src/lib/rate-limit.ts`](./src/lib/rate-limit.ts)):**
   - Show the lightweight 15 requests/hour per-IP guard (automatically bypassed in local `development`) so linking the live Vercel demo in a YouTube description won't drain API quota.
4. **Row-by-Row Streaming UX & Excel-Safe CSV ([`src/components/InvoiceExtractorApp.tsx`](./src/components/InvoiceExtractorApp.tsx) & [`src/lib/csv.ts`](./src/lib/csv.ts)):**
   - Show why uploading 1 file per `POST /api/extract` request avoids Vercel's `4.5 MB` body limit AND gives a live streaming row-by-row feel on screen.
   - Show RFC 4180 quoting (`escapeCsvCell`) + UTF-8 BOM (`\uFEFF`) so vendor names with commas or itemized descriptions open cleanly in Microsoft Excel and Google Sheets.

---

## 3. Act 3 — Final Live Test on Camera (`5:00 – 7:15`)

Return to `http://localhost:3000` (1920x1080 Dark Mode) for a clean, unedited end-to-end test:

1. **1-Click Reset:** Click **Clear All** in the header bar (table + KPIs reset to zero).
2. **Real Drag-and-Drop:** Select all 3 files in `apps/ep01-invoice-extractor/sample-data/` and drag them directly onto the upload dropzone.
   - Let viewers watch all 3 files stream into the table and verify `$589.20` Total Spend and `$44.90` Total Tax Deductible.
3. **Human-in-the-Loop Inline Editing:**
   - Click the `Total Amount` cell on **CloudScale Web Services LLC** (`199.72`), change it to `209.72`, and point straight up to the **Total Spend** KPI card jumping live to `$599.20`.
   - Change it back to `199.72` (Total Spend returns to `$589.20`).
   - Optionally click a category filter pill (`Software`, `Office Supplies`, `Meals`, then back to `All`).
4. **Line Items Inspection & Exports:**
   - Expand **CloudScale Web Services LLC** or **Harbor Bistro & Catering LLC** to show the itemized breakdown and real latency badge (`Model: gemini-3.5-flash-lite`).
   - Click **Copy JSON** → point out the green `Copied JSON` confirmation.
   - Click **Export CSV** → open the downloaded `invoices-export-YYYY-MM-DD.csv` in Excel/Google Sheets to prove every column aligns cleanly.
5. **Quick Error-Handling Proof (Optional 10s Beat):**
   - Drop any `.txt` file into the dropzone → show the crisp red **Extraction Notice** banner (`unsupported type (text/plain)`) with zero crashes, then click `X` to dismiss.

---

## 4. Act 4 — Viewer CTA & Lead Magnet Callout (`7:15 – 7:45`)

- **Clone & Run CTA:** *"The complete source code—plus all 3 sample US business invoices so you can test it in 60 seconds—is linked in the description on GitHub (`learnforw`). Just run `pnpm install`, drop in your free Gemini API key in `.env.local`, and run `pnpm dev`, or deploy free on Vercel in one click."*
- **Teaser for Next Episode:** *"Comment below which repetitive small-business workflow you want automated next in EP02!"*

---

## Quick Reset Between Takes
Click **Clear All** in the top-right header (resets table, `localStorage`, live queue, and KPI cards in 1 click).
