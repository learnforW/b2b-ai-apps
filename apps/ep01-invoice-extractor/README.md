# InvoiceAI Extractor (EP01 — learnforw)

AI-powered invoice and receipt extractor built for US small business owners, freelancers, and bookkeepers. Drop multiple PDF invoices or receipt photos (`PNG`, `JPG`, `WEBP`, `PDF` up to `4 MB` per file) to extract structured bookkeeping data using Google Gemini Flash, review/edit inline, and export directly to Excel/Google Sheets CSV or JSON.

## Key Features
- **Batch Multi-File Upload:** Processes one file per `POST /api/extract` request so invoices stream into the table row-by-row without hitting Vercel payload limits.
- **Structured Gemini Flash Extraction:** Uses `@google/genai` server-side with strict JSON Schema output (`vendorName`, `invoiceNumber`, `invoiceDate`, `currency`, `subtotal`, `tax`, `totalAmount`, `category`, and itemized `lineItems`).
- **Bookkeeping KPI Dashboard:** Tracks Invoices Processed, Total Spend, Total Tax Deductible, and Estimated Manual Time Saved.
- **Editable Review Table + 1-Click Exports:** Edit any extracted field inline, inspect itemized line items, **Export CSV** (RFC 4180 + UTF-8 BOM), or **Copy JSON**.
- **1-Click "Load Demo Data":** Instantly runs 3 realistic US B2B sample invoices through the real Gemini API pipeline.
- **Built-In Public Demo Guard:** Per-IP in-memory rate limit (15 requests/hour in production; automatically bypassed in local development).

---

## 3-Step Local Setup (`pnpm`)

### 1. Install Dependencies
```bash
pnpm install
```

### 2. Configure Your Gemini API Key
Copy `.env.example` to `.env.local` and paste your free Google AI Studio key:
```bash
cp .env.example .env.local
```
Edit `.env.local`:
```env
GEMINI_API_KEY=your_gemini_api_key_here
# Optional: defaults to gemini-3.5-flash-lite
# GEMINI_MODEL=gemini-3.5-flash-lite
```

### 3. Run Locally
```bash
pnpm dev
```
Open `http://localhost:3000`, click **Load Demo Data** (or drag-and-drop files from `sample-data/`), and watch your invoices extract live.

---

## 1-Click Vercel Deploy

1. Push this repository to GitHub (or import `apps/ep01-invoice-extractor` as the Root Directory in Vercel).
2. Add Environment Variable `GEMINI_API_KEY` in Vercel Project Settings (and optionally `GEMINI_MODEL`).
3. Click **Deploy** — runs at `$0/month` on the Vercel Hobby (Free) tier.

Or deploy directly via CLI from inside `apps/ep01-invoice-extractor`:
```bash
vercel --prod
```

---

## Included Sample Data
Drag-and-drop these realistic fictional US business files from `sample-data/`:
- `01-cloudscale-invoice.pdf` — Cloud infrastructure invoice (`Software`)
- `02-metro-office-supply-receipt.png` — Office supply store receipt (`Office Supplies`)
- `03-harbor-catering-invoice.png` — Client meeting catering invoice (`Meals`)
