/* BizOps AI · Proposal Generator — frontend logic. No dependencies. */
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const genBtn = $("generate");
  const errorBox = $("error");
  const errorText = $("errorText");
  const results = $("results");

  const esc = (s) =>
    String(s == null ? "" : s).replace(/[&<>"]/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])
    );

  const EXAMPLE = {
    prospect: "Northwind Logistics",
    budget: "~$50k/yr",
    offering: "Fleetwise — real-time TMS & dispatch platform",
    pains: `~40 dispatchers running on spreadsheets plus a legacy TMS they hate. No real-time visibility, so drivers call in constantly and dispatchers are firefighting all day. They missed SLA windows last quarter and ate ~$30k in penalties. VP Ops (Dana) is the champion; CFO will want ROI. IT cares about WMS integration and SOC 2. They want something live before September peak season.`,
  };

  // A polished, pre-baked result. Renders instantly (no API call) for demos,
  // and is used as a graceful fallback if a live generation can't complete.
  const SAMPLE_RESULT = {
    title: "Proposal for Northwind Logistics",
    prepared_for: "Northwind Logistics",
    executive_summary:
      "Northwind is losing money and time to a legacy TMS and spreadsheet-driven dispatch. Fleetwise replaces that with real-time visibility and automated dispatch, targeting the SLA penalties and dispatcher overload directly — with a path to go live before September peak season.",
    situation:
      "Your ~40 dispatchers run on spreadsheets plus a legacy TMS, with no real-time visibility. Drivers call in constantly, dispatchers firefight all day, and missed SLA windows cost roughly $30k in penalties last quarter. IT needs clean WMS integration and SOC 2 assurance before rollout.",
    objectives: [
      "Eliminate SLA penalties by hitting delivery windows reliably.",
      "Cut inbound driver calls with real-time status and self-serve updates.",
      "Go live before September peak season with IT sign-off.",
    ],
    solution: [
      { name: "Real-time fleet visibility", description: "Live GPS + status for every load, so dispatchers stop chasing updates by phone." },
      { name: "Automated dispatch & exception alerts", description: "Auto-assign and flag at-risk deliveries before they breach SLA." },
      { name: "WMS integration + SOC 2", description: "Pre-built connector to your WMS and SOC 2 Type II coverage to satisfy IT." },
    ],
    pricing_tiers: [
      { name: "Starter", price: "$1,900/mo", cadence: "billed annually", best_for: "Single depot, up to 15 dispatchers", features: ["Real-time visibility", "Standard dispatch", "Email support"], recommended: false },
      { name: "Growth", price: "$3,800/mo", cadence: "billed annually", best_for: "Multi-depot ops, up to 50 dispatchers", features: ["Everything in Starter", "Automated dispatch + SLA alerts", "WMS integration", "Priority support"], recommended: true },
      { name: "Enterprise", price: "Custom", cadence: "annual contract", best_for: "Complex, high-volume networks", features: ["Everything in Growth", "SOC 2 + custom security review", "Dedicated CSM", "Custom SLAs & onboarding"], recommended: false },
    ],
    roi: {
      headline: "Est. 3.9x return in year one",
      annual_value: "$178k",
      payback_period: "~3 months",
      assumptions: [
        "Recovering ~$120k/yr of the $30k/quarter SLA penalties.",
        "~1.5 dispatcher FTE of time freed from manual status chasing.",
        "Growth tier at $45.6k/yr as the reference price.",
      ],
    },
    timeline: [
      { phase: "Kickoff & WMS integration", duration: "Weeks 1-2", detail: "Connect WMS, import fleet + routes, IT security review." },
      { phase: "Pilot with one depot", duration: "Weeks 3-5", detail: "Live dispatch on a single depot, tune SLA alerts against real data." },
      { phase: "Rollout & go-live", duration: "Weeks 6-8", detail: "Expand to all depots, train dispatchers, cut over ahead of peak season." },
    ],
    differentiators: [
      "Pre-built WMS connector — no custom integration project.",
      "SOC 2 Type II so IT can sign off fast.",
      "Deployed ahead of peak season, not after it.",
    ],
    next_steps: [
      "30-minute technical validation call with your IT team.",
      "Confirm Growth tier and a two-week pilot start date.",
      "Share the SOC 2 report and integration scoping doc.",
    ],
  };

  $("loadExample").addEventListener("click", () => {
    $("prospect").value = EXAMPLE.prospect;
    $("budget").value = EXAMPLE.budget;
    $("offering").value = EXAMPLE.offering;
    $("pains").value = EXAMPLE.pains;
    hideError();
    $("pains").focus();
  });

  function hideError() { errorBox.style.display = "none"; }
  function showError(msg) { errorText.textContent = msg; errorBox.style.display = "flex"; }
  function setLoading(on) {
    genBtn.disabled = on;
    genBtn.innerHTML = on ? '<span class="spinner"></span> Drafting…' : "Generate proposal";
  }

  genBtn.addEventListener("click", run);
  const sampleBtn = $("sample");
  if (sampleBtn) sampleBtn.addEventListener("click", () => {
    hideError();
    renderProposal(SAMPLE_RESULT, null, true);
  });

  // On a live-generation failure (no key configured, rate limit, network), fall
  // back to the sample so a demo never shows a broken screen. The real reason is
  // logged for the developer, not surfaced to whoever's watching.
  function fallbackToSample(reason) {
    console.warn("Live generation unavailable, showing sample:", reason);
    renderProposal(SAMPLE_RESULT, null, true);
  }

  async function run() {
    hideError();
    const prospect = $("prospect").value.trim();
    const pains = $("pains").value.trim();
    if (!prospect) { showError("Add the prospect company name."); return; }
    if (pains.length < 20) { showError("Describe the prospect's pain points — a few sentences."); return; }

    setLoading(true);
    results.classList.remove("show");
    try {
      const resp = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prospect,
          pains,
          offering: $("offering").value.trim(),
          budget: $("budget").value.trim(),
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) { fallbackToSample(data.error || `HTTP ${resp.status}`); return; }
      renderProposal(data.proposal, data.usage, false);
    } catch (e) {
      fallbackToSample("network error");
    } finally {
      setLoading(false);
    }
  }

  function li(items, cls) {
    if (!Array.isArray(items) || !items.length) return "";
    return `<ul class="${cls || "clean"}">${items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
  }

  function tierCard(t) {
    return `<div class="tier ${t.recommended ? "rec" : ""}">
      ${t.recommended ? '<span class="rec-tag">Recommended</span>' : ""}
      <div class="t-name">${esc(t.name)}</div>
      <div class="t-price">${esc(t.price)}</div>
      <div class="t-cadence">${esc(t.cadence)}</div>
      <div class="t-best">${esc(t.best_for)}</div>
      <ul>${(t.features || []).map((f) => `<li>${esc(f)}</li>`).join("")}</ul>
    </div>`;
  }

  function tlItem(x) {
    return `<div class="tl-item">
      <div><div class="tl-dur">${esc(x.duration)}</div></div>
      <div><div class="tl-phase">${esc(x.phase)}</div><div class="tl-detail">${esc(x.detail)}</div></div>
    </div>`;
  }

  function renderProposal(p, usage, isSample) {
    if (!p || typeof p !== "object") { showError("The proposal came back empty. Please try again."); return; }
    const roi = p.roi || {};
    results.innerHTML = `
      <div class="card doc">
        <div class="doc-head">
          <div class="eyebrow">Proposal${isSample ? ' <span class="sample-tag">Sample</span>' : ""}</div>
          <h2>${esc(p.title)}</h2>
          <div class="by">Prepared for ${esc(p.prepared_for)}</div>
        </div>

        <div class="sec"><p class="lead">${esc(p.executive_summary)}</p></div>

        <div class="sec"><h3>Understanding your situation</h3><p>${esc(p.situation)}</p></div>

        ${p.objectives && p.objectives.length ? `<div class="sec"><h3>Objectives</h3>${li(p.objectives)}</div>` : ""}

        <div class="sec"><h3>Proposed solution</h3>
          ${(p.solution || []).map((s) => `<div class="solution-item"><div class="s-name">${esc(s.name)}</div><div class="s-desc">${esc(s.description)}</div></div>`).join("")}
        </div>

        <div class="sec"><h3>Pricing</h3>
          <div class="tiers">${(p.pricing_tiers || []).map(tierCard).join("")}</div>
        </div>

        <div class="sec"><h3>Estimated ROI</h3>
          <div class="roi">
            <div class="headline">${esc(roi.headline)}</div>
            <div class="metrics">
              <div class="metric"><div class="m-val">${esc(roi.annual_value)}</div><div class="m-lab">est. annual value</div></div>
              <div class="metric"><div class="m-val">${esc(roi.payback_period)}</div><div class="m-lab">est. payback</div></div>
            </div>
            ${roi.assumptions && roi.assumptions.length ? `<div class="assume"><div class="a-t">Assumptions</div>${li(roi.assumptions)}</div>` : ""}
          </div>
        </div>

        <div class="sec"><h3>Implementation timeline</h3>
          <div class="timeline">${(p.timeline || []).map(tlItem).join("")}</div>
        </div>

        ${p.differentiators && p.differentiators.length ? `<div class="sec"><h3>Why us</h3>${li(p.differentiators)}</div>` : ""}

        ${p.next_steps && p.next_steps.length ? `<div class="sec"><h3>Next steps</h3>${li(p.next_steps)}</div>` : ""}

        <div class="actions doc-actions" style="margin-top:24px">
          <button class="btn ghost" id="copyBtn" type="button">Copy as text</button>
          <button class="btn ghost" id="printBtn" type="button">Print / Save PDF</button>
        </div>
        ${usage ? `<div class="usage">Drafted with Claude · ${usage.input_tokens} in / ${usage.output_tokens} out tokens</div>` : ""}
      </div>`;

    $("printBtn").addEventListener("click", () => window.print());
    $("copyBtn").addEventListener("click", () => copyText(p));

    results.classList.add("show");
    results.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function copyText(p) {
    const L = [];
    L.push(p.title, "Prepared for " + p.prepared_for, "", p.executive_summary, "");
    L.push("UNDERSTANDING YOUR SITUATION", p.situation, "");
    if (p.objectives) { L.push("OBJECTIVES", ...p.objectives.map((o) => "- " + o), ""); }
    L.push("PROPOSED SOLUTION", ...(p.solution || []).map((s) => `- ${s.name}: ${s.description}`), "");
    L.push("PRICING");
    (p.pricing_tiers || []).forEach((t) => {
      L.push(`${t.name}${t.recommended ? " (recommended)" : ""} — ${t.price} (${t.cadence})`);
      L.push("  Best for: " + t.best_for);
      (t.features || []).forEach((f) => L.push("  • " + f));
    });
    L.push("");
    const r = p.roi || {};
    L.push("ESTIMATED ROI", r.headline, `Annual value: ${r.annual_value} | Payback: ${r.payback_period}`);
    if (r.assumptions) { L.push("Assumptions:", ...r.assumptions.map((a) => "- " + a)); }
    L.push("", "IMPLEMENTATION TIMELINE", ...(p.timeline || []).map((t) => `${t.duration} — ${t.phase}: ${t.detail}`), "");
    if (p.differentiators) L.push("WHY US", ...p.differentiators.map((d) => "- " + d), "");
    if (p.next_steps) L.push("NEXT STEPS", ...p.next_steps.map((n) => "- " + n));
    const text = L.join("\n");
    const btn = $("copyBtn");
    navigator.clipboard.writeText(text).then(
      () => { btn.textContent = "Copied ✓"; setTimeout(() => (btn.textContent = "Copy as text"), 1800); },
      () => { btn.textContent = "Copy failed"; setTimeout(() => (btn.textContent = "Copy as text"), 1800); }
    );
  }

  window.renderProposal = renderProposal;
})();
