import type { Scan } from "@/db/schema";
import type { WorkstationBrief } from "./types";
import { getAgentSettings } from "@/lib/agent/openrouter";
import { getAgentMemory } from "@/lib/agent/memory";
import { clamp } from "@/lib/format";

// Strategic synthesis for the workstation: which strategy applies
// (merge into one project vs. extend one repo with other repos' ideas),
// grounded deterministically in repo evidence and refined by the configured agent model.

export interface WorkstationSynthesis {
  strategy: "merge" | "extend";
  verdict: string;
  architecture: string[];
  codeReuse: Array<{ repo: string; action: string; detail: string }>;
  risks: string[];
  nextSteps: string[];
  source: "agent" | "deterministic";
  model: string | null;
  generatedAt: string;
  simpleEnglish?: string;
  simpleEnglishAt?: string;
  simpleEnglishModel?: string | null;
}

export function detectStrategy(scans: Scan[]): { strategy: "merge" | "extend"; reasons: string[] } {
  if (scans.length < 2) {
    return { strategy: "extend", reasons: ["Only one repo to build on."] };
  }
  const counts = new Map<string, number>();
  for (const s of scans) {
    const lang = s.primaryLanguage ?? "unknown";
    counts.set(lang, (counts.get(lang) ?? 0) + 1);
  }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  const reasons: string[] = [];
  if (top && top[1] >= 2) {
    const other = [...counts.keys()].filter((k) => k !== top[0] && k !== "unknown" && !k.startsWith("Docker"));
    reasons.push(`${top[1]} of ${scans.length} repos share the same primary language (${top[0]}).`);
    if (other.length > 0) reasons.push(`Remaining repos differ (${other.join(", ")}), so other parts can still be lifted as packages.`);
    return { strategy: "merge", reasons };
  }
  reasons.push(`No shared primary language across the set (${[...counts.keys()].join(", ")}).`);
  reasons.push(`Most strongly matching repo: ${[...scans].sort((a, b) => (b.stars ?? 0) - (a.stars ?? 0))[0]?.fullName ?? "none"}.`);
  return { strategy: "extend", reasons };
}

export function deterministicSynthesis(scans: Scan[], brief: WorkstationBrief): WorkstationSynthesis {
  const { strategy, reasons } = detectStrategy(scans);
  const records = scans.map((s) => ({ name: s.fullName ?? s.url, lang: s.primaryLanguage ?? "unknown", stars: s.stars ?? 0, license: s.licenseSpdxId ?? s.licenseName ?? "?" }));
  const target = brief?.identity.name ?? "Combined project";
  const topStars = [...scans].sort((a, b) => (b.stars ?? 0) - (a.stars ?? 0))[0];

  const architecture =
    strategy === "merge"
      ? [
          `One superproject: adopt the ${topStars?.fullName ?? "primary"} layout as the base structure.`,
          `Pull complementary modules from ${scans.slice(1).map((s) => s.repo).join(" and ")} as independently versioned packages, not as copied directories.`,
          "Reconcile dependency/lockfile and CI; replace per-repo CI with a combined pipeline.",
          "Rewrite the README, docs and license statement for the merged identity (attribution kept per each repo).",
          "Apply one branding layer (our name, logo, colors) to substitute for upstream branding.",
        ]
      : [
          `${topStars?.fullName ?? "The primary repo"} becomes the base product; keep its identity and architecture.`,
          `Cherry-pick ${scans.slice(1).map((s) => s.repo).join(" and ")} concepts as modules (code or docs), not as copied trees.`,
          "Add only the missing capability as a new service/package — do not rewrite the core.",
          "Re-license and rebrand around the primary repo's license (copyleft boundaries still apply).",
        ];

  const codeReuse = scans.map((s) => {
    const files = s.fileCount ?? 0;
    const modules = (s.manifests ?? []).map((m) => m.path).slice(0, 3);
    const action = s.fullName === topStars?.fullName || strategy === "merge" ? "Adopt as foundation" : "Lift modules / concepts";
    const detail = `${s.primaryLanguage ?? "Mixed"} · ${files.toLocaleString()} files · ${modules.length ? modules.join(", ") : "see code map"}.`;
    return { repo: s.fullName ?? s.url, action, detail };
  });

  const risks: string[] = [];
  const copyleft = scans.filter((s) => (s.analysis?.license?.category ?? "unknown").includes("copyleft") || (s.analysis?.license?.category ?? "unknown") === "source-available");
  if (copyleft.length > 0) risks.push(`Copyleft/source-available licenses (${copyleft.map((s) => s.fullName).join(", ")}) — the derivative must stay open-source with attribution. A closed-source combined product is not permitted.`);
  risks.push("Licenses of transitive dependencies are not covered by this synthesis — run an SBOM scan before redistribution.");
  risks.push("Combined work still needs real integration testing; the code map is a map, not a verified merge.");

  const nextSteps = [
    strategy === "merge"
      ? `Start in ${topStars?.fullName ?? "the highest-star repo"}; split the rest as packages.`
      : `Start in ${topStars?.fullName ?? "the highest-star repo"}; port the other repos as targeted modules.`,
    "Inventory and reconcile licenses and attribution per repo (retain LICENSE/NOTICE).",
    "Build the combined README/docs set and verify build from a clean checkout.",
    "Ship the first combined slice for a real use case — not the full merge — then iterate.",
  ];

  return {
    strategy,
    verdict: strategy === "merge"
      ? `The repos match enough to merge into one ${uniquePrimaryLanguages(scans).join("/")} project.`
      : `Different stacks — extend ${topStars?.fullName ?? "the strongest repo"} with ideas from the others instead of a full merge.`,
    architecture,
    codeReuse,
    risks,
    nextSteps,
    source: "deterministic",
    model: null,
    generatedAt: new Date().toISOString(),
  };
}

function uniquePrimaryLanguages(scans: Scan[]): string[] {
  const set = new Set<string>();
  for (const s of scans) set.add(s.primaryLanguage ?? "mixed");
  return [...set].slice(0, 3);
}

/* ------------------------------------------------------------- agent call */

const SYS_INSTRUCTIONS = `You are a senior open-source architect helping the MerQato Digital team plan a combined project from a set of similar public repositories.
You are given evidence from a real codebase scan (real directory trees, languages, topics, stack, use cases, licenses).
Decide between two strategies:
- "merge": the repos match tightly. Fuse them into one project via shared modules. Cite the shared languages/topics that justify it.
- "extend": the repos are different. Lift the useful concepts/modules from the weaker/complementary repo into the stronger primary repo. Cite the gap you are filling.
Return ONLY a JSON object with this shape:
{
  "strategy": "merge"|"extend",
  "verdict": string (1-2 crisp sentences, naming the primary repo and the strategy),
  "architecture": [string]  (4-6 ordered steps, specific to THESE repos),
  "codeReuse": [{ "repo": string, "action": string, "detail": string }] (one per repo — lift / foundation / skip),
  "risks": [string] (3-5 concrete risks tied to these repos — licenses, costs, architecture, maintenance),
  "nextSteps": [string] (4 ordered, concrete steps)
}
Rules: only ground claims in the evidence. Never invent files, stars, features or license terms. Be concrete and direct.`;

export async function synthesizeWithAgent(input: {
  workstationName: string;
  description: string | null;
  scans: Scan[];
  brief: WorkstationBrief;
}): Promise<WorkstationSynthesis> {
  const settings = await getAgentSettings();
  const baseUrl = settings.baseUrl.replace(/\/$/, "");
  const apiKey = settings.apiKey;
  const model = settings.model;
  const started = Date.now();

  const bundle = {
    workstation: { name: input.workstationName, description: input.description },
    strategyHints: detectStrategy(input.scans),
    repositories: input.scans.map((s) => ({
      name: s.fullName,
      stars: s.stars,
      languages: (s.languages ?? []).slice(0, 6).map((l) => `${l.name} ${l.percent}%`),
      topics: (s.topics ?? []).slice(0, 8),
      description: s.description,
      license: s.licenseSpdxId ?? s.licenseName ?? "unknown",
      primaryLanguage: s.primaryLanguage,
      whatItDoes: s.analysis?.whatItDoes?.slice(0, 600) ?? null,
      topUseCases: (s.analysis?.useCases ?? []).slice(0, 4).map((u: { title: string }) => u.title),
      topDirectories: (s.tree?.children ?? []).filter((c: { type: string }) => c.type === "directory").slice(0, 8).map((c: { name: string }) => c.name),
    })),
    combinedStack: input.brief.stack.slice(0, 20).map((i) => ({ name: i.name, version: i.version, sources: i.sources })),
    combinedUseCases: input.brief.useCases.slice(0, 8).map((u) => u.title),
  };

  if (!apiKey || !model) {
    throw new Error("No agent key or model configured in Settings → Agent Provider. Free models work — this is optional; the deterministic synthesis is ready without it.");
  }

  let res: Response;
  try {
    res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://merqato.digital/repointel",
        "X-Title": "RepoIntel Workstation",
      },
      body: JSON.stringify({
        model,
        temperature: 0.35,
        // The free reasoning models write long thinking traces first — give the
        // answer enough room to actually finish.
        max_tokens: 8000,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYS_INSTRUCTIONS },
          { role: "user", content: `Evidence bundle:\n${JSON.stringify(bundle).slice(0, 24000)}` },
        ],
      }),
      signal: AbortSignal.timeout(120_000),
    });
  } catch (error) {
    throw new Error(`Agent request failed: ${error instanceof Error ? error.message : "network error"}`);
  }

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Agent request failed (${res.status}): ${text.slice(0, 400)}`);
  }

  const payload = (await res.json().catch(() => ({}))) as any;
  const msg = payload?.choices?.[0]?.message;
  const content = typeof msg?.content === "string" && msg.content.trim() ? msg.content : null;
  const reasoning = typeof msg?.reasoning === "string" ? msg.reasoning : (typeof msg?.reasoning_content === "string" ? msg.reasoning_content : null);
  const raw = content ?? reasoning ?? "";
  if (!raw.trim()) throw new Error("Agent returned an empty response.");

  let parsed: any;
  try {
    parsed = JSON.parse(raw);
  } catch {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    parsed = JSON.parse(raw.slice(start, end + 1));
  }

  const strategy = parsed?.strategy === "extend" ? "extend" : "merge";
  const deterministic = deterministicSynthesis(input.scans, input.brief);
  return {
    strategy: strategy === deterministic.strategy ? strategy : strategy, // agent decision stands
    verdict: typeof parsed?.verdict === "string" && parsed.verdict.trim() ? parsed.verdict.trim() : deterministic.verdict,
    architecture: Array.isArray(parsed?.architecture) ? parsed.architecture.filter((x: any) => typeof x === "string").slice(0, 8) : deterministic.architecture,
    codeReuse: Array.isArray(parsed?.codeReuse)
      ? parsed.codeReuse.map((c: any) => ({ repo: String(c?.repo ?? "?"), action: String(c?.action ?? "Review"), detail: String(c?.detail ?? "") })).filter((c: any) => c.repo).slice(0, 12)
      : deterministic.codeReuse,
    risks: Array.isArray(parsed?.risks) ? parsed.risks.filter((x: any) => typeof x === "string").slice(0, 6) : deterministic.risks,
    nextSteps: Array.isArray(parsed?.nextSteps) ? parsed.nextSteps.filter((x: any) => typeof x === "string").slice(0, 6) : deterministic.nextSteps,
    source: "agent",
    model: payload?.model ?? model,
    generatedAt: new Date().toISOString(),
  };
}

/* -------------------------------------------------- simple English rewrite */

export const SIMPLE_ENGLISH_INSTRUCTIONS = `You write a simple-English rewrite of a technical report.

Return ONLY a JSON object with these keys, no markdown, no fences:
- "headline": one sentence, in plain words, about what the team is trying to do with all repos.
- "perRepo": one string per repo (format: "<repo>: what we keep/lift, in plain words").
- "plainArchitecture": 3-5 short plain sentences describing how the pieces fit.
- "plainRisks": 2-4 short plain phrases about the biggest risks.
- "plainNext": 3-4 short plain phrases about what to do first.

Rules: plain words, no jargon, no acronyms, no invented files or stars, no restating the prompt. Be honest.`;

export function deterministicSimpleEnglish(s: WorkstationSynthesis): string {
  const repos = s.codeReuse.map((c) => c.repo);
  const strategy = s.strategy === "merge" ? "merge all three repos into one project" : "extend the strongest repo with ideas from the others";
  const repoLines = s.codeReuse.map((c) => {
    const parts = c.repo.split("/");
    const short = parts.slice(-2).join("/");
    return `- ${short}: ${c.action.toLowerCase()}. ${c.detail}`;
  });
  const firstStep = s.nextSteps[0] ?? "Start with the foundation repo and split the rest into packages.";
  return [
    `Plain answer: we want to ${strategy}.`,
    "",
    "What we keep from each repo:",
    ...repoLines,
    "",
    "What we do first:",
    `- ${firstStep}`,
    "",
    "The big risks in plain words:",
    ...(s.risks.slice(0, 3).map((r) => `- ${r}`)),
    "",
    "Plain next steps:",
    ...s.nextSteps.slice(0, 3).map((n) => `- ${n}`),
  ].join("\n");
}

export async function generateSimpleEnglish(input: {
  workstationName: string;
  synthesis: WorkstationSynthesis;
  brief: WorkstationBrief;
}): Promise<{ text: string; source: "agent" | "deterministic"; model: string | null }> {
  const settings = await getAgentSettings();
  const baseUrl = settings.baseUrl.replace(/\/$/, "");
  const apiKey = settings.apiKey;
  const model = settings.model;

  if (!apiKey || !model) {
    return { text: deterministicSimpleEnglish(input.synthesis), source: "deterministic", model: null };
  }

  const bundle = {
    workstation: input.workstationName,
    report: {
      strategy: input.synthesis.strategy,
      verdict: input.synthesis.verdict,
      codeReuse: input.synthesis.codeReuse,
      risks: input.synthesis.risks,
      nextSteps: input.synthesis.nextSteps,
      architecture: input.synthesis.architecture,
    },
  };

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://merqato.digital/repointel",
      "X-Title": "RepoIntel Workstation - Simple English",
    },
    body: JSON.stringify({
      model,
      temperature: 0.3,
      max_tokens: 14000,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SIMPLE_ENGLISH_INSTRUCTIONS },
        { role: "user", content: `Report to rewrite:\n${JSON.stringify(bundle).slice(0, 7000)}` },
      ],
    }),
    signal: AbortSignal.timeout(120_000),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Agent request failed (${res.status}): ${text.slice(0, 300)}`);
  }

  const payload = (await res.json().catch(() => ({}))) as any;
  const msg = payload?.choices?.[0]?.message;
  const content = typeof msg?.content === "string" && msg.content.trim() ? msg.content : null;
  const reasoning = typeof msg?.reasoning === "string" ? msg.reasoning : (typeof msg?.reasoning_content === "string" ? msg.reasoning_content : null);
  const raw = content ?? reasoning ?? "";
  if (!raw.trim()) throw new Error("Agent returned an empty response.");

  let parsed: any = null;
  try {
    parsed = JSON.parse(raw);
  } catch {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        parsed = JSON.parse(raw.slice(start, end + 1));
      } catch {
        parsed = null;
      }
    }
  }
  if (!parsed || typeof parsed !== "object") throw new Error("Agent returned a malformed JSON response.");

  const asString = (v: unknown): string => (typeof v === "string" ? v.trim() : "") ?? "";
  const asArray = (v: unknown): string[] => {
    if (Array.isArray(v)) return v.map(asString).filter(Boolean);
    if (typeof v === "string" && v.trim()) return [v.trim()];
    return [];
  };

  const headline = asString(parsed?.headline);
  const perRepo = asArray(parsed?.perRepo);
  const plainArchitecture = asArray(parsed?.plainArchitecture);
  const plainRisks = asArray(parsed?.plainRisks);
  const plainNext = asArray(parsed?.plainNext);

  const body = [
    headline ? `What the model wants to do: ${headline}` : "",
    "",
    perRepo.length
      ? [
          "What we keep from each repo:",
          ...perRepo.map((r: any) => `- ${typeof r === "string" ? r : `${r?.repo ?? "?"}: ${r?.whatWeTake ?? ""}${r?.why ? ` — ${r.why}` : ""}`}`),
        ].join("\n")
      : "",
    "",
    plainArchitecture.length
      ? ["How the pieces fit, in plain words:", ...plainArchitecture.map((s: string) => `- ${s}`)].join("\n")
      : "",
    "",
    plainRisks.length ? ["The big risks in plain words:", ...plainRisks.map((r: string) => `- ${r}`)].join("\n") : "",
    "",
    plainNext.length ? ["What we do first:", ...plainNext.map((n: string) => `- ${n}`)].join("\n") : "",
  ]
    .filter((x) => x !== "")
    .join("\n");

  if (!body.trim()) throw new Error("Agent returned a malformed response.");
  return { text: body, source: "agent", model: payload?.model ?? model };
}
