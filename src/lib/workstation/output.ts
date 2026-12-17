import type { WorkstationBrief } from "./types";
import type { WorkstationSynthesis } from "./synthesis";
import type { Workstation, WorkstationEntry } from "@/db/schema";
import { formatDate, formatBytes, formatNumber } from "@/lib/format";

// Generates the exportable Workstation output — a self-contained brief the
// team can hand to a partner or use as the single source of truth for the
// combined project.

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function fmtList(items: string[]): string {
  return items.map((i) => `<li>${escapeHtml(i)}</li>`).join("\n      ");
}

export function buildMarkdownOutput(workstation: Workstation, brief: WorkstationBrief, entries: WorkstationEntry[], synthesis?: WorkstationSynthesis | null): string {
  const lines: string[] = [];
  const push = (s: string) => lines.push(s);

  push(`# ${brief.identity.name} — Merged Project Brief`);
  push("");
  push(`_Generated ${new Date().toLocaleString("en-US")} by RepoIntel Workstation_`);
  push("");
  push(`> ${brief.identity.tagline}`);
  push("");
  push("## Project identity");
  push("");
  push(brief.identity.purpose);
  push("");
  push(`- **Source repositories:** ${brief.identity.counts.repos}`);
  push(`- **Files / stars / languages:** ${brief.identity.counts.files.toLocaleString()} · ${brief.identity.counts.stars.toLocaleString()} · ${brief.identity.counts.languages}`);
  push(`- **Stack:** ${brief.identity.stackSummary}`);
  push(`- **Audience:** ${brief.identity.audience}`);
  push("");
  if (synthesis) {
    push("## Agent synthesis");
    push("");
    push(`**Strategy:** ${synthesis.strategy === "merge" ? "Merge into one project" : "Extend one repo — bring in the others"} (${synthesis.source === "agent" ? "agent" : "deterministic"} · ${synthesis.model ?? "rules"})`);
    push("");
    push(synthesis.verdict);
    push("");
    if (synthesis.architecture?.length) {
      push("### How to combine it");
      push("");
      synthesis.architecture.forEach((a, i) => push(`${i + 1}. ${a}`));
      push("");
    }
    if (synthesis.codeReuse?.length) {
      push("### Code reuse");
      push("");
      for (const c of synthesis.codeReuse) push(`- **${c.repo}** — ${c.action}: ${c.detail}`);
      push("");
    }
    if (synthesis.risks?.length) {
      push("### Risks & compliance");
      push("");
      for (const r of synthesis.risks) push(`- ${r}`);
      push("");
    }
    if (synthesis.nextSteps?.length) {
      push("### Next steps");
      push("");
      for (const n of synthesis.nextSteps) push(`- ${n}`);
      push("");
    }
    if (synthesis.simpleEnglish?.trim()) {
      push("### Simple English — what the agent wants to do");
      push("");
      push(synthesis.simpleEnglish);
      push("");
    }
  }
  push("## Architecture (combined)");
  push("");
  for (const step of brief.identity.architecture) push(`- ${step}`);
  push("");
  push("## Source repositories");
  push("");
  for (const r of brief.sourceScans) {
    push(`### ${r.fullName}`);
    push(`- Stars: ${formatNumber(r.stars)} · License: ${r.license} · Language: ${r.primaryLanguage ?? "mixed"}`);
    if (r.description) push(`- ${r.description}`);
    if (r.purpose) push(`- Pitch: ${r.purpose}`);
    push("");
  }
  push("## Languages (byte-weighted, combined)");
  push("");
  for (const l of brief.languages) push(`- **${l.name}** — ${l.percent}% · ${l.bytes.toLocaleString()} bytes · ${l.files.toLocaleString()} files (${l.sources.join(", ")})`);
  push("");
  push("## Combined technology stack");
  push("");
  for (const item of brief.stack) push(`- **${item.name}**${item.version ? ` v${item.version}` : ""} — ${item.category} (${item.sources.join(", ")})`);
  push("");
  push("## Combined use cases");
  push("");
  brief.useCases.forEach((u, i) => {
    push(`### ${i + 1}. ${u.title}`);
    push(u.description);
    push(`_Through: ${u.sources.join(", ")}_`);
    push("");
  });
  push("## Code combination plan");
  push("");
  for (const step of brief.plan) push(`${step.step}. **${step.title}** — ${step.detail}`);
  push("");
  push("## Code map (what comes from where)");
  push("");
  push("| Repository | Module / file | Role | Action | Files |");
  push("|---|---|---|---|---|");
  for (const row of brief.codeMap) push(`| ${row.repo} | ${row.path} | ${row.role} | ${row.action} | ${row.files} |`);
  push("");
  push("## License & redistribution posture");
  push("");
  push(brief.licenseVerdict);
  push("");
  for (const l of brief.licenses) push(`- **${l.repo}** — ${l.license} (${l.category}) — ${l.verdict}`);
  push("");
  push("## Combined hidden-cost findings");
  push("");
  if (brief.costs.length === 0) push("_None detected in combined evidence._");
  for (const c of brief.costs) push(`- [${c.severity.toUpperCase()}] ${c.title} — ${c.sources.join(", ")}`);
  push("");
  push("## Notes & log (latest first)");
  push("");
  if (entries.length === 0) push("_No notes logged yet._");
  for (const e of entries) {
    if (e.kind === "note") push(`- **${e.author}** (${formatDate(e.createdAt)}) — ${e.body ?? ""}`);
    else push(`- **${e.author}** (${formatDate(e.createdAt)}) — [image] ${e.caption ?? ""}`);
  }
  push("");
  push("---");
  push("_Built by the RepoIntel Workstation for MerQato Digital. This is decision support, not a legal, financial or security audit._");
  return lines.join("\n");
}

export function buildHtmlOutput(workstation: Workstation, brief: WorkstationBrief, entries: WorkstationEntry[], synthesis?: WorkstationSynthesis | null): string {
  const md = buildMarkdownOutput(workstation, brief, entries, synthesis);
  const rows = brief.codeMap
    .map(
      (r) => `<tr><td>${escapeHtml(r.repo)}</td><td><code>${escapeHtml(r.path)}</code></td><td>${escapeHtml(r.role)}</td><td><strong>${escapeHtml(r.action)}</strong></td><td>${r.files}</td></tr>`,
    )
    .join("\n      ");
  const repos = brief.sourceScans
    .map(
      (r) => `<tr><td><strong>${escapeHtml(r.fullName)}</strong></td><td>${formatNumber(r.stars)}</td><td>${escapeHtml(r.license)}</td><td>${escapeHtml(r.primaryLanguage ?? "mixed")}</td></tr>`,
    )
    .join("\n      ");
  const useCases = brief.useCases
    .map(
      (u, i) => `<li><strong>${i + 1}. ${escapeHtml(u.title)}</strong><p>${escapeHtml(u.description)}</p><p class="tagline">Sources: ${escapeHtml(u.sources.join(", "))}</p></li>`,
    )
    .join("\n      ");
  const licenses = brief.licenses
    .map(
      (l) => `<li><strong>${escapeHtml(l.repo)}</strong> — ${escapeHtml(l.license)} (${escapeHtml(l.category)}). ${escapeHtml(l.verdict)}</li>`,
    )
    .join("\n      ");
  const plan = brief.plan.map((s) => `<li><strong>${s.step}. ${escapeHtml(s.title)}</strong><p>${escapeHtml(s.detail)}</p></li>`).join("\n      ");
  const notes = entries
    .map((e) => {
      if (e.kind === "note") return `<li><strong>${escapeHtml(e.author)}</strong> <span class="muted">${escapeHtml(formatDate(e.createdAt))}</span><p>${escapeHtml(e.body ?? "")}</p></li>`;
      return `<li><strong>${escapeHtml(e.author)}</strong> <span class="muted">${escapeHtml(formatDate(e.createdAt))}</span><p>[image] ${escapeHtml(e.caption ?? "")}</p></li>`;
    })
    .join("\n      ");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>${escapeHtml(brief.identity.name)} — Merged Project Brief · MerQato Digital</title>
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
  :root { color-scheme: light; --paper:#f7f2ea; --surface:#fffdf8; --ink:#151719; --ink-soft:#2c3036; --muted:#6f6557; --line:rgba(21,23,25,.18); --crimson:#b60212; --ochre:#cd7c32; --slate:#24292f; }
  * { box-sizing: border-box; }
  body { background: var(--paper); color: var(--ink); font-family: "Open Sans", ui-sans-serif, system-ui, sans-serif; line-height: 1.75; margin: 0; }
  .sheet { max-width: 920px; margin: 0 auto; padding: 48px 28px 80px; }
  h1, h2, h3, h4 { font-family: "Open Sans Condensed", "Open Sans", sans-serif; letter-spacing: -.012em; line-height: 1.08; }
  h1 { font-size: 46px; text-transform: uppercase; margin: 0 0 6px; }
  h2 { font-size: 26px; text-transform: uppercase; border-bottom: 2px solid var(--ink); padding-bottom: 14px; margin: 40px 0 18px; }
  h3 { font-size: 19px; text-transform: none; }
  .eyebrow { font-size: 11px; font-weight: 800; letter-spacing: 0.24em; text-transform: uppercase; color: var(--crimson); }
  .tagline { color: var(--crimson); font-style: italic; font-family: Georgia, serif; }
  .muted { color: var(--muted); font-size: 12px; }
  .stat-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 18px 0; }
  .stat-card { background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 16px; text-align: center; }
  .stat-card .num { font-family: "Open Sans Condensed", sans-serif; font-size: 30px; font-weight: 700; color: var(--crimson); line-height: 1; }
  .stat-card .lbl { font-size: 10.5px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; color: var(--muted); margin-top: 6px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { text-align: left; padding: 10px 8px; border-bottom: 1px solid var(--line); vertical-align: top; }
  th { font-size: 10.5px; font-weight: 800; letter-spacing: .16em; text-transform: uppercase; color: var(--muted); }
  .note { background: var(--surface); border-left: 4px solid var(--crimson); border-radius: 8px; padding: 18px; margin: 18px 0; }
  .note h3 { margin: 0 0 6px; }
  ul { padding-left: 20px; }
  li { margin: 8px 0; }
  code { font-family: "SFMono-Regular", Consolas, monospace; background: #efe6d6; padding: 2px 5px; border-radius: 5px; font-size: 12px; }
  .foot { margin-top: 46px; border-top: 2px solid var(--ink); padding-top: 18px; font-size: 11.5px; color: var(--muted); }
  @media print { body { background: #fff; } .sheet { max-width: none; padding: 0; } h2 { page-break-after: avoid; } }
</style>
</head>
<body>
<div class="sheet">
  <p class="eyebrow">MerQato Digital · Open-Source Intelligence</p>
  <h1>${escapeHtml(brief.identity.name)}</h1>
  <p class="tagline">${escapeHtml(brief.identity.tagline)}</p>
  <p>${escapeHtml(brief.identity.purpose)}</p>
  <div class="stat-row">
    <div class="stat-card"><div class="num">${brief.identity.counts.repos}</div><div class="lbl">Repos</div></div>
    <div class="stat-card"><div class="num">${brief.identity.counts.files.toLocaleString()}</div><div class="lbl">Files</div></div>
    <div class="stat-card"><div class="num">${brief.identity.counts.stars.toLocaleString()}</div><div class="lbl">Stars</div></div>
    <div class="stat-card"><div class="num">${brief.identity.counts.languages}</div><div class="lbl">Languages</div></div>
  </div>
    ${synthesis ? `<h2>Agent synthesis</h2>
  <div class="note"><h3>Strategy: ${synthesis.strategy === "merge" ? "Merge into one project" : "Extend one repo — bring in the others"} <span class="muted">(${synthesis.source === "agent" ? "agent" : "deterministic"})</span></h3>
  <p>${escapeHtml(synthesis.verdict)}</p>
  ${synthesis.architecture.map((a, i) => `<p><strong>${i + 1}.</strong> ${escapeHtml(a)}</p>`).join("\n  ")}</div>
  <h3>Code reuse</h3><ul>${synthesis.codeReuse.map((c) => `<li><strong>${escapeHtml(c.repo)}</strong> — ${escapeHtml(c.action)}: ${escapeHtml(c.detail)}</li>`).join("\n  ")}</ul>
  <h3>Risks &amp; compliance</h3><ul>${synthesis.risks.map((r) => `<li>${escapeHtml(r)}</li>`).join("\n  ")}</ul>
  <h3>Next steps</h3><ul>${synthesis.nextSteps.map((n) => `<li>${escapeHtml(n)}</li>`).join("\n  ")}</ul>
  ${synthesis.simpleEnglish ? `<h3>Simple English — what the agent wants to do</h3><pre style="white-space:pre-wrap;font-family:Georgia,serif;font-size:15px;line-height:1.8;background:transparent">${escapeHtml(synthesis.simpleEnglish)}</pre>` : ""}` : ""}
  <h2>Architecture (combined)</h2>
  <ul>${brief.identity.architecture.map((a) => `<li>${escapeHtml(a)}</li>`).join("\n")}</ul>
  <h2>Source repositories</h2>
  <table><thead><tr><th>Repository</th><th>Stars</th><th>License</th><th>Language</th></tr></thead><tbody>${repos}</tbody></table>
  <h2>Languages (byte-weighted)</h2>
  <ul>${brief.languages.map((l) => `<li><strong>${escapeHtml(l.name)}</strong> — ${l.percent}% · ${l.bytes.toLocaleString()} bytes · ${l.files.toLocaleString()} files</li>`).join("\n")}</ul>
  <h2>Combined use cases</h2>
  <ol>${useCases}</ol>
  <h2>Code combination plan</h2>
  <ol>${plan}</ol>
  <h2>Code map — what comes from where</h2>
  <table><thead><tr><th>Repo</th><th>Path</th><th>Role</th><th>Action</th><th>Files</th></tr></thead><tbody>${rows}</tbody></table>
  <h2>License &amp; redistribution posture</h2>
  <div class="note"><h3>Verdict</h3><p>${escapeHtml(brief.licenseVerdict)}</p></div>
  <ul>${licenses}</ul>
  <h2>Combined hidden-cost findings</h2>
  ${brief.costs.length === 0 ? "<p>None detected in combined evidence.</p>" : `<ul>${brief.costs.map((c) => `<li>[${escapeHtml(c.severity.toUpperCase())}] ${escapeHtml(c.title)} — ${escapeHtml(c.sources.join(", "))}</li>`).join("\n  ")}</ul>`}
  <h2>Notes &amp; log</h2>
  <ul>${notes || "<li>No entries yet.</li>"}</ul>
  <div class="foot">
    <p>Generated ${escapeHtml(new Date().toLocaleString("en-US"))} by the RepoIntel Workstation — MerQato Digital.</p>
    <p>Decision support only, not legal, security or engineering certification. License and cost findings are evidence-based and require manual verification.</p>
  </div>
</div>
</body>
</html>`;
}
