# EP01 Specification — AI Invoice & Receipt Extractor

- **Episode:** `EP01`
- **Folder:** `apps/ep01-invoice-extractor/`
- **Target Niche:** Small Business Accounting & Bookkeeping (US SMEs, freelancers, and bookkeepers)
- **Stack:** Next.js (App Router) + TypeScript (strict) + Tailwind CSS + `lucide-react` + `@google/genai` (`gemini-3.5-flash-lite`) via `pnpm`
- **Persistence:** Client-side `localStorage` + 1-click CSV & JSON export (zero database cost)

---

## 1. Target SME Pain Point & Measurable ROI

- **Who it serves:** US small business owners, independent contractors, and freelance bookkeepers who receive dozens of PDF vendor invoices and photographed paper receipts every month.
- **Pain point replaced:** Manually opening each PDF/receipt image, squinting at line items, typing vendor names, invoice numbers, dates, subtotals, sales tax, and expense categories into Excel/Google Sheets, and double-checking totals before tax prep.
- **Measurable ROI:**
  - Manual entry averages **~3.5 minutes per receipt/invoice** with frequent typo and miscategorization errors.
  - Gemini Flash extracts structured accounting fields in **~1.5–3 seconds per file**, saving **~3.5 minutes per document** (~98% faster) while keeping a human-in-the-loop editable table before spreadsheet export.

---

## 2. Core User Flow (3 Main Steps)

1. **Step 1 — Upload Files or Click "Load Demo Data"**
   - **Header Bar:** App title (`InvoiceAI Extractor`), subtle `learnforw` badge, subtle **"Clear All"** button (1-click OBS reset between takes), and prominent top-right **"Load Demo Data"** button.
   - **Drag-and-Drop Zone:** Accepts multiple receipt/invoice files simultaneously (`PNG`, `JPG`, `WEBP`, `PDF`; max **`4 MB`** per file to stay safely below Vercel Free Tier's `4.5 MB` payload limit) with instant client-side type/size validation and clear error banners for unsupported/oversized files.
   - **1-Click Demo Mode:** Clicking **"Load Demo Data"** loads 3 crisp, camera-ready US business sample files into the queue and immediately triggers the real server-side Gemini API pipeline (never mocked AI results).

2. **Step 2 — Server-Side Gemini Flash Extraction (Row-by-Row Streaming Feel)**
   - Multi-file uploads are processed **one file per `POST /api/extract` request** (sequential queue with live per-file status indicator), so each extracted invoice streams into the KPI cards and review table row-by-row for smooth OBS recording while avoiding `413` payload and `429` burst spikes.
   - Displays transparent per-file loading status, real server processing time (e.g., `Processed in 1.6s`), and clean UI error banners if `GEMINI_API_KEY` is missing, rate-limited (`429`), or extraction fails.

3. **Step 3 — KPI Dashboard, Editable Review Table & Export**
   - **Top KPI Cards (4):**
     1. **Invoices Processed** (count of extracted documents)
     2. **Total Spend** (formatted USD sum; flags mixed currencies cleanly if detected)
     3. **Total Tax Deductible** (sum of extracted sales/VAT tax + deductible business expense subtotal summary)
     4. **Est. Manual Time Saved** (`count × 3.5 min`, formatted as minutes/hours)
   - **Editable Review Table (1080p OBS-Ready, `14px–16px` readable body text):**
     - Inline editing for `Vendor Name`, `Invoice #`, `Date`, `Currency`, `Subtotal`, `Tax`, `Total`, and `Category` dropdown (`Software`, `Travel`, `Office Supplies`, `Meals`, `Utilities`, `Other`).
     - Expandable row drawer to inspect extracted **Line Items** (`description`, `quantity`, `unitPrice`, `amount`) plus row deletion and processing latency badge.
     - Auto-saved to `localStorage` with a **"Clear All"** reset button.
   - **1-Click Export Actions:**
     - **Export CSV:** Downloads RFC 4180-compliant `.csv` with proper quoting/escaping of commas, quotes, and newlines plus a UTF-8 BOM (`\uFEFF`) so Excel and Google Sheets open it cleanly.
     - **Copy JSON:** Copies full structured JSON (including line items) to clipboard with instant visual confirmation.

---

## 3. API Route Schema (`POST /api/extract`)

- **Route Handler:** `app/api/extract/route.ts` (server-side only; reads `process.env.GEMINI_API_KEY`; never exposed to client).
- **Request:** `multipart/form-data` (one file per request)
  - `file`: Binary `File` (`image/png`, `image/jpeg`, `image/webp`, or `application/pdf`; max **`4 MB`**).
- **Gemini Configuration & Public Demo Rate Guard:**
  - Model: `const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";` via `@google/genai` (`GEMINI_MODEL` documented as optional in `.env.example`).
  - Structured JSON output (`responseMimeType: "application/json"` + strict `responseSchema`, `temperature: 0.1`).
  - Public Demo Rate Guard: Lightweight per-IP in-memory sliding/fixed-window guard (**max 15 requests/hour per IP**), automatically bypassed when `NODE_ENV === "development"`, returning HTTP `429` with a clean error banner.
- **Success Response (`200 OK`):**

```json
{
  "data": {
    "vendorName": "CloudScale Web Services LLC",
    "invoiceNumber": "INV-2026-8841",
    "invoiceDate": "2026-11-14",
    "currency": "USD",
    "subtotal": 184.50,
    "tax": 15.22,
    "totalAmount": 199.72,
    "category": "Software",
    "lineItems": [
      {
        "description": "Managed Cloud Compute (t3.medium, 720 hrs)",
        "quantity": 1,
        "unitPrice": 124.50,
        "amount": 124.50
      },
      {
        "description": "Object Storage & Automated Backups (500 GB)",
        "quantity": 1,
        "unitPrice": 60.00,
        "amount": 60.00
      }
    ]
  },
  "meta": {
    "fileName": "01-cloudscale-invoice.pdf",
    "mimeType": "application/pdf",
    "model": "gemini-3.5-flash-lite",
    "processingMs": 1540
  }
}
```

- **Allowed `category` Enum:** `"Software" | "Travel" | "Office Supplies" | "Meals" | "Utilities" | "Other"`
- **Error Responses (JSON `{ "error": string, "code": string }`):**
  - `400 Bad Request` (`INVALID_INPUT`): Missing file, unsupported MIME type, or file exceeds `4 MB`.
  - `429 Too Many Requests` (`RATE_LIMITED`): Public demo per-IP rate limit (15 req/hr in production) or upstream Gemini quota limit reached; instructs user to retry shortly.
  - `503 Service Unavailable` (`MISSING_API_KEY`): `GEMINI_API_KEY` not configured in `.env.local` / Vercel Environment Variables.
  - `502 Bad Gateway` / `500 Internal Server Error` (`EXTRACTION_FAILED`): Upstream Gemini API error or unreadable document.

---

## 4. Required Sample Files & 1-Click Demo Kit

Programmatically generated with crisp, print-grade typography and itemized line-item tables inside `apps/ep01-invoice-extractor/sample-data/` (for OBS drag-and-drop & GitHub/Gumroad lead magnet) and mirrored in `public/demo-invoices/` for the 1-click **"Load Demo Data"** button (all strictly fictional US business entities & `.example` emails):

1. `01-cloudscale-invoice.pdf` — US cloud infrastructure invoice (**CloudScale Web Services LLC**, Category: `Software`, 2 line items, Subtotal `$184.50`, Tax `$15.22`, Total `$199.72`).
2. `02-metro-office-supply-receipt.png` — Retail office supply receipt (**Metro Office Supply Co.**, Category: `Office Supplies`, 3 line items, Subtotal `$94.80`, Tax `$7.82`, Total `$102.62`).
3. `03-harbor-catering-invoice.png` — Client meeting catering invoice (**Harbor Bistro & Catering LLC**, Category: `Meals`, 3 line items, Subtotal `$265.00`, Tax `$21.86`, Total `$286.86`).

---

## 5. Estimated Vercel & Gemini API Cost

| Resource | Tier / Model | Estimated Cost |
| :--- | :--- | :--- |
| **Vercel Hosting** | Hobby (Free Tier, `learnforw`) | **$0 / month** (stateless Route Handler + static UI) |
| **Gemini API** | `gemini-3.5-flash-lite` via `@google/genai` | **$0** on Google AI Studio Free Tier for dev/demos; **<$0.001 / invoice** on pay-as-you-go (~1.2k–1.8k input tokens + ~250 output tokens) |
| **Database / Storage** | Browser `localStorage` + local file exports | **$0 / month** (zero paid third-party services) |

---

## 6. Episode Packaging Deliverables (Gates 2–5)

- Isolated Next.js app in `apps/ep01-invoice-extractor/` built exclusively with `pnpm` (`pnpm build` = 0 TS/ESLint errors).
- Packaging files: `.env.example` (`GEMINI_API_KEY=`), `.gitignore`, and viewer-ready `README.md` (3-step `pnpm` setup + 1-click Vercel deploy).
- Recording kit: `DEMO_SCRIPT.md` + `sample-data/` (3 drag-and-drop US business invoices/receipts).
- Zero personal OS paths or corporate emails anywhere in source, docs, or sample files.
