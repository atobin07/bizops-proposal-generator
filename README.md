# BizOps AI · Proposal Generator

Give it a prospect company and their pain points — get back a full, tailored
**proposal**: executive summary, understanding of their situation, proposed
solution, **three pricing tiers** (one marked recommended), an **ROI estimate**
with stated assumptions, an implementation timeline, differentiators, and next
steps. Copy as text or print to PDF. Powered by the Anthropic Claude API.

Part of the **BizOps** suite (dashboards + AI operator tools).

## How it works

- **Frontend** — a self-contained static page (`index.html` + `assets/`). No build step.
- **Backend** — a single Vercel serverless function, `api/generate.ts`, that calls
  Claude (`claude-opus-4-8`) with **structured outputs**, so the response is always
  valid, typed JSON the UI renders into a proposal document. Adaptive thinking is on;
  the call streams internally and returns once complete.

The API key lives only on the server (Vercel env var) — never exposed to the browser.
Input is sent per-request and is **not stored**.

## Deploy to Vercel

1. Import this repo in Vercel (**Add New → Project → Import Git Repository**). No
   build settings needed.
2. Add an environment variable:

   | Name | Value |
   |------|-------|
   | `ANTHROPIC_API_KEY` | your key from https://console.anthropic.com/ |

3. Deploy. Future pushes auto-deploy.

## Run locally

```bash
npm install
echo "ANTHROPIC_API_KEY=sk-ant-..." > .env
npx vercel dev      # serves the static page + /api/generate
```

Preview the UI without a key: open `index.html` and call `renderProposal(sample)`
in the console with an object matching the schema.

## API

`POST /api/generate`

```jsonc
// request
{ "prospect": "Acme", "pains": "…", "offering": "…", "budget": "~$50k/yr" }

// response.proposal
{
  "title": "…", "prepared_for": "Acme",
  "executive_summary": "…", "situation": "…",
  "objectives": ["…"],
  "solution": [{ "name": "…", "description": "…" }],
  "pricing_tiers": [{ "name": "…", "price": "…", "cadence": "…", "best_for": "…", "features": ["…"], "recommended": true }],
  "roi": { "headline": "…", "annual_value": "…", "payback_period": "…", "assumptions": ["…"] },
  "timeline": [{ "phase": "…", "duration": "…", "detail": "…" }],
  "differentiators": ["…"], "next_steps": ["…"]
}
```

> AI-drafted. Review pricing, ROI, and claims before sending.
