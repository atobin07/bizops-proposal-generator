import type { VercelRequest, VercelResponse } from "@vercel/node";
import Anthropic from "@anthropic-ai/sdk";

/**
 * BizOps AI — Proposal Generator
 * Serverless endpoint: given a prospect company + their pain points (and what
 * you sell), Claude drafts a full, tailored proposal — executive summary,
 * solution, three pricing tiers, an ROI estimate, timeline, and next steps.
 * Uses structured outputs so the response is always valid, renderable JSON.
 */

const MODEL = "claude-opus-4-8";

const OUTPUT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    title: { type: "string", description: "Proposal title, e.g. 'Proposal for Acme Corp'." },
    prepared_for: { type: "string", description: "The prospect company name." },
    executive_summary: { type: "string", description: "2-4 sentence executive summary." },
    situation: {
      type: "string",
      description: "A concise restatement of the prospect's situation and pain, showing you understand it.",
    },
    objectives: {
      type: "array",
      description: "What success looks like for the prospect — outcome-oriented.",
      items: { type: "string" },
    },
    solution: {
      type: "array",
      description: "The proposed solution, broken into components/capabilities that map to the pain.",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          name: { type: "string" },
          description: { type: "string" },
        },
        required: ["name", "description"],
      },
    },
    pricing_tiers: {
      type: "array",
      description: "Exactly three pricing tiers, from entry to premium. Prices are estimates.",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          name: { type: "string", description: "Tier name, e.g. Starter / Growth / Enterprise." },
          price: { type: "string", description: "Price as a string, e.g. '$1,500/mo' or '$45k/yr'." },
          cadence: { type: "string", description: "Billing cadence note, e.g. 'billed annually'." },
          best_for: { type: "string", description: "One line on who this tier fits." },
          features: { type: "array", items: { type: "string" } },
          recommended: { type: "boolean", description: "True for the single recommended tier." },
        },
        required: ["name", "price", "cadence", "best_for", "features", "recommended"],
      },
    },
    roi: {
      type: "object",
      additionalProperties: false,
      properties: {
        headline: { type: "string", description: "One-line ROI headline, e.g. 'Est. 4.2x return in year one'." },
        annual_value: { type: "string", description: "Estimated annual value/savings, e.g. '$180k'." },
        payback_period: { type: "string", description: "Estimated payback, e.g. '~3 months'." },
        assumptions: {
          type: "array",
          description: "The assumptions the estimate rests on — keep honest and explicit.",
          items: { type: "string" },
        },
      },
      required: ["headline", "annual_value", "payback_period", "assumptions"],
    },
    timeline: {
      type: "array",
      description: "Implementation phases.",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          phase: { type: "string" },
          duration: { type: "string", description: "e.g. 'Weeks 1-2'." },
          detail: { type: "string" },
        },
        required: ["phase", "duration", "detail"],
      },
    },
    differentiators: {
      type: "array",
      description: "Why choose us — specific, not generic.",
      items: { type: "string" },
    },
    next_steps: {
      type: "array",
      description: "Clear next steps to move forward.",
      items: { type: "string" },
    },
  },
  required: [
    "title",
    "prepared_for",
    "executive_summary",
    "situation",
    "objectives",
    "solution",
    "pricing_tiers",
    "roi",
    "timeline",
    "differentiators",
    "next_steps",
  ],
} as const;

const SYSTEM_PROMPT = `You are a top-tier B2B solutions consultant and proposal writer. You turn a prospect's situation and pain points into a sharp, tailored, credible proposal that a salesperson can send with light editing.

Rules:
- Ground everything in the information provided. Restate the prospect's pain accurately so they feel understood. Do not invent facts about the prospect you weren't given.
- Map each solution component to a specific pain point — no generic feature dumps.
- Produce exactly three pricing tiers, entry to premium, and mark exactly one as recommended based on the prospect's described size/needs. Prices are reasonable estimates; keep them consistent with any budget signal provided.
- The ROI estimate must be plausible and honest: state the assumptions it rests on explicitly. Never present estimates as guaranteed results.
- Write in confident, plain business English. Specific and concise beats long and vague. No filler, no hype words like "revolutionary" or "cutting-edge".`;

function buildUserContent(input: {
  prospect: string;
  pains: string;
  offering: string;
  budget: string;
}): string {
  const lines: string[] = [];
  lines.push(`Prospect company: ${input.prospect}`);
  if (input.offering) lines.push(`What we sell (our offering): ${input.offering}`);
  if (input.budget) lines.push(`Budget / deal-size signal: ${input.budget}`);
  lines.push("", "Prospect's situation, pain points, and context:", input.pains.trim());
  lines.push("", "Write the proposal now.");
  return lines.join("\n");
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ error: "Method not allowed. Use POST." });
    return;
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    res.status(500).json({
      error:
        "Server is not configured: ANTHROPIC_API_KEY is not set. Add it as an environment variable in your Vercel project settings.",
    });
    return;
  }

  const body = (typeof req.body === "string" ? safeParse(req.body) : req.body) ?? {};
  const prospect = typeof body.prospect === "string" ? body.prospect.trim() : "";
  const pains = typeof body.pains === "string" ? body.pains : "";
  if (!prospect) {
    res.status(400).json({ error: "Please provide the prospect company name." });
    return;
  }
  if (pains.trim().length < 20) {
    res.status(400).json({ error: "Please describe the prospect's pain points — a few sentences to work with." });
    return;
  }

  const input = {
    prospect,
    pains,
    offering: typeof body.offering === "string" ? body.offering.trim() : "",
    budget: typeof body.budget === "string" ? body.budget.trim() : "",
  };

  const client = new Anthropic({ apiKey });

  try {
    const stream = client.messages.stream({
      model: MODEL,
      max_tokens: 12000,
      thinking: { type: "adaptive" },
      output_config: {
        effort: "medium",
        format: { type: "json_schema", schema: OUTPUT_SCHEMA as unknown as Record<string, unknown> },
      },
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: buildUserContent(input) }],
    });

    const message = await stream.finalMessage();

    if (message.stop_reason === "refusal") {
      res.status(422).json({ error: "The model declined to generate a proposal for this input." });
      return;
    }

    const textBlock = message.content.find((b) => b.type === "text");
    const text = textBlock && "text" in textBlock ? textBlock.text : "";
    if (!text) {
      res.status(502).json({ error: "No proposal was returned. Please try again." });
      return;
    }

    let proposal: unknown;
    try {
      proposal = JSON.parse(text);
    } catch {
      res.status(502).json({ error: "The proposal came back malformed. Please try again." });
      return;
    }

    res.status(200).json({
      proposal,
      usage: {
        input_tokens: message.usage.input_tokens,
        output_tokens: message.usage.output_tokens,
      },
      model: message.model,
    });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) {
      res.status(401).json({ error: "Anthropic authentication failed — check ANTHROPIC_API_KEY." });
      return;
    }
    if (err instanceof Anthropic.RateLimitError) {
      res.status(429).json({ error: "Rate limited by the Anthropic API. Please retry in a moment." });
      return;
    }
    if (err instanceof Anthropic.APIError) {
      res.status(502).json({ error: `Anthropic API error (${err.status ?? "?"}). Please try again.` });
      return;
    }
    res.status(500).json({ error: "Unexpected server error while generating the proposal." });
  }
}

function safeParse(s: string): Record<string, unknown> | null {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}
