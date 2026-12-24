# EP05 Specification — AI Brand GEO & AI-Search Visibility Auditor (`ep05-geo-auditor`)

## 1. Episode & Target SME Pain Point
- **Episode:** `EP05` (`ep05-geo-auditor`, Port `3005`)
- **Target Niche:** B2B SaaS, Agencies, and SME Marketing/Growth Teams
- **SaaS Replaced:** `$99–$299/mo` Generative Engine Optimization (GEO) & AI-Search Visibility Audit platforms
- **Pain Point:** B2B buyers increasingly ask ChatGPT, Perplexity, and Gemini for vendor recommendations instead of clicking Google links. Most SME landing pages lack structured entity facts, verifiable pricing/SLA proof, FAQ schema, and machine-readable `llms.txt` / JSON-LD blocks—causing AI engines to skip or misquote them.
- **Measurable ROI:** Replaces `$1,188–$3,588/yr` in recurring GEO audit subscriptions with a `$0`-hosted Vercel app (~`$0.001–$0.003` per audit via Gemini 3.5 Flash-Lite).

## 2. Core User Flow (3 Main Steps)
1. **Step 1 — Input / Load Demo Data:** User pastes a B2B landing page's Markdown/HTML/text (or clicks **Load Demo Data** to load a realistic fictional B2B company page—`Northstar FreightOps`—with a toggleable **Before (Unoptimized)** vs **After (Optimized)** sample, or uploads a `.txt`/`.md`/`.html` file up to `4 MB`).
2. **Step 2 — Server-Side Gemini + Deterministic GEO Engine:** `POST /api/audit` runs Gemini (`gemini-3.5-flash-lite`) with strict JSON schema to extract **verified verbatim quotes** and identify missing GEO signals across 5 pillars (`Entity Clarity`, `Verifiable Stats & Proof`, `Direct Q&A / FAQ Structure`, `Structured Schema / JSON-LD`, `Citability & Comparison Readiness`). **Server-side TypeScript** deterministically verifies every quoted snippet actually exists in the source text (`evidence_verified: true/false`) and computes the final `0–100` GEO Score (AI never invents the final numeric score).
3. **Step 3 — Structured Output & Exports:** Displays the deterministic GEO Score (`0–100`), Evidence-Locked Citation Ledger (highlighting any unverified/hallucinated claims if tested), prioritized Rewrite Fixes, auto-generated **JSON-LD FAQ/Organization Schema** + **`llms.txt` snippet**, real processing latency, and **Copy JSON / Export CSV (RFC 4180 + UTF-8 BOM) / Download GEO Report (.md)**.

## 3. API Route Schema (`app/api/audit/route.ts`)
- **Method:** `POST /api/audit` (`application/json` or `multipart/form-data`, max `4 MB`, 1 file per request)
- **Production Rate Guard:** Lightweight per-IP rate limiter (`15 req/hr` in production, auto-bypassed in `NODE_ENV === "development"`).
- **Response (`200 OK`):**
  ```json
  {
    "brandName": "Northstar FreightOps",
    "geoScore": 38,
    "grade": "D",
    "latencyMs": 1240,
    "model": "gemini-3.5-flash-lite",
    "pillars": [
      {
        "id": "entity_clarity",
        "label": "Entity & Category Clarity",
        "score": 12,
        "maxScore": 20,
        "status": "weak",
        "evidenceQuote": "Northstar FreightOps helps logistics teams...",
        "evidenceVerified": true,
        "recommendation": "State ICP, pricing tier, and deployment model in the first 100 words."
      }
    ],
    "hallucinationChecks": {
      "totalClaims": 5,
      "verifiedQuotes": 5,
      "rejectedQuotes": 0
    },
    "fixes": [
      {
        "priority": "high",
        "section": "Hero & Entity Definition",
        "issue": "No explicit pricing or target company size for AI comparison tables.",
        "rewriteSuggestion": "..."
      }
    ],
    "generatedAssets": {
      "jsonLd": "<script type=\"application/ld+json\">...</script>",
      "llmsTxt": "# Northstar FreightOps\n..."
    }
  }
  ```
- **Error Codes:** `400` (empty/oversized >4MB/invalid type), `429` (rate limit), `503` (missing `GEMINI_API_KEY`), `500` (upstream failure).

## 4. Sample Data & Packaging
- `sample-data/northstar-before.md` (unoptimized B2B SaaS page full of vague buzzwords, missing pricing, no FAQ/schema -> low deterministic score)
- `sample-data/northstar-after.md` (GEO-hardened page with explicit metrics, ICP, FAQ, and schema -> high deterministic score)
- `sample-data/acme-cloud-ops.txt` (extra fictional B2B sample for drag-and-drop testing)
- Mandatory files: `.env.example`, `.gitignore`, `README.md`, `DEMO_SCRIPT.md`.
