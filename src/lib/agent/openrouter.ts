import { db } from "@/db";
import { appSettings } from "@/db/schema";
import { eq } from "drizzle-orm";
import type { AgentSettings, AnalysisResult, OpenRouterModel } from "@/lib/types";

// Optional OpenRouter integration. Core scans are fully functional without any
// key; this module only enriches the narrative sections when configured.
// The agent key is stored server-side (DB setting or OPENROUTER_API_KEY env) and
// is never returned to the browser in full.

const SETTING_KEY = "openrouter";
const DEFAULT_BASE_URL = "https://openrouter.ai/api/v1";

interface StoredAgentSettings {
  baseUrl?: string;
  apiKey?: string;
  model?: string;
}

export interface ResolvedAgentSettings extends AgentSettings {
  apiKey: string;
}

export async function getAgentSettings(): Promise<ResolvedAgentSettings> {
  const rows = await db.select().from(appSettings).where(eq(appSettings.key, SETTING_KEY)).limit(1);
  const stored = (rows[0]?.value ?? {}) as StoredAgentSettings;
  const apiKey = process.env.OPENROUTER_API_KEY || stored.apiKey || "";
  const baseUrl = process.env.OPENROUTER_BASE_URL || stored.baseUrl || DEFAULT_BASE_URL;
  const model = process.env.OPENROUTER_MODEL || stored.model || "";
  return {
    baseUrl,
    apiKey,
    model,
    hasKey: Boolean(apiKey),
    keySource: process.env.OPENROUTER_API_KEY ? "env" : stored.apiKey ? "db" : null,
  };
}

export async function saveAgentSettings(input: { baseUrl?: string; apiKey?: string; model?: string }): Promise<void> {
  const current = await getStored();
  const value: StoredAgentSettings = {
    baseUrl: input.baseUrl?.trim() || current.baseUrl || DEFAULT_BASE_URL,
    model: input.model?.trim() ?? current.model ?? "",
    // Empty string means "keep existing" from the settings form (the masked key is never sent back).
    apiKey: input.apiKey && input.apiKey.trim() ? input.apiKey.trim() : current.apiKey || "",
  };
  await db
    .insert(appSettings)
    .values({ key: SETTING_KEY, value: value as unknown as Record<string, unknown>, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: { value: value as unknown as Record<string, unknown>, updatedAt: new Date() },
    });
}

async function getStored(): Promise<StoredAgentSettings> {
  const rows = await db.select().from(appSettings).where(eq(appSettings.key, SETTING_KEY)).limit(1);
  return (rows[0]?.value ?? {}) as StoredAgentSettings;
}

export function publicAgentSettings(s: ResolvedAgentSettings): AgentSettings {
  return { baseUrl: s.baseUrl, model: s.model, apiKey: "", hasKey: s.hasKey, keySource: s.keySource };
}

export async function listOpenRouterModels(): Promise<OpenRouterModel[]> {
  const settings = await getAgentSettings();
  const res = await fetch(`${settings.baseUrl.replace(/\/$/, "")}/models`, {
    headers: { Authorization: settings.apiKey ? `Bearer ${settings.apiKey}` : "", "User-Agent": "RepoIntel" },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`OpenRouter models request failed: HTTP ${res.status}`);
  const data = (await res.json()) as { data?: Array<Record<string, any>> };
  const models: OpenRouterModel[] = (data.data ?? []).map((m) => {
    const id = String(m.id ?? "");
    const pricing = (m.pricing ?? {}) as Record<string, unknown>;
    const freeBySuffix = /:free\s*$/i.test(id.trim());
    // Honest free detection: the explicit :free marker, or every pricing
    // component explicitly zero. Anything with a request/image fee is NOT free.
    const values = Object.values(pricing).map((v) => Number(v));
    const freeByPricing = values.length > 0 && values.every((v) => v === 0);
    return {
      id,
      name: String(m.name ?? m.id),
      free: freeBySuffix || freeByPricing,
      contextLength: typeof m.context_length === "number" ? m.context_length : undefined,
    };
  });
  return models.sort((a, b) => Number(b.free) - Number(a.free) || a.id.localeCompare(b.id)).slice(0, 400);
}

const AGENT_JSON_INSTRUCTIONS = `You are RepoIntel's repository analyst for the MerQato Digital team.
You receive verified evidence from a real GitHub repository scan (metadata, README excerpts, manifests, real file-tree paths, deterministic findings).
Write a crisp, editorial, evidence-grounded intelligence brief for a small digital studio that builds websites, tools and automations for resorts, cafés, tour operators and small businesses in Palawan, Philippines.

Hard rules:
- Only describe capabilities supported by the provided evidence. Never invent files, features, stars, customers or pricing.
- Clearly separate EXISTING capabilities (cite the evidence path) from NEW MerQato ideas (labelled as proposals).
- Be concrete and practical, not generic agent fluff.
- Return ONLY a JSON object matching this TypeScript-ish shape:
{
  "elevatorPitch": string,
  "whatItDoes": string (3-6 sentences, grounded),
  "problemSolved": string (2-4 sentences),
  "useCases": [{ "title": string, "description": string, "evidencePaths": string[] }] (5-8 items),
  "audiences": [{ "name": string, "why": string }] (3-5),
  "merqatoUses": [{ "title": string, "detail": string, "groundedIn": string[] }] (4-6 concrete MerQato applications),
  "productOpportunities": [{ "title": string, "detail": string, "complexity": "Low"|"Medium"|"High", "basis": string }] (4-6),
  "improvements": [{ "title": string, "detail": string, "effort": "S"|"M"|"L", "trigger": string }] (5-8 to build our own improved version),
  "reusableParts": [{ "part": string, "detail": string, "licenseNote": string }] (4-7),
  "needsDevelopment": [{ "part": string, "detail": string }] (4-7),
  "existingCapabilities": [{ "capability": string, "evidence": string }] (6-12, evidence path required),
  "newIdeas": [{ "idea": string, "detail": string }] (4-6 explicitly new MerQato ideas)
}`;

export async function runAgentEnrichment(input: {
  analysis: AnalysisResult;
  evidenceBundle: Record<string, unknown>;
}): Promise<{ analysis: AnalysisResult; model: string }> {
  const settings = await getAgentSettings();
  if (!settings.apiKey) {
    throw new Error("No OpenRouter API key configured. Add one in Branding & Settings → Agent Provider, or set OPENROUTER_API_KEY. The rules-based report is already complete.");
  }
  if (!settings.model) {
    throw new Error("No OpenRouter model selected. Choose a model (free models are available) in Agent Provider settings.");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120_000);

  let res: Response;
  try {
    res = await fetch(`${settings.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${settings.apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://merqato.digital/repointel",
        "X-Title": "RepoIntel by MerQato Digital",
      },
      body: JSON.stringify({
        model: settings.model,
        temperature: 0.3,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: AGENT_JSON_INSTRUCTIONS },
          { role: "user", content: `Verified repository evidence bundle:\n${JSON.stringify(input.evidenceBundle).slice(0, 60000)}` },
        ],
      }),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`OpenRouter request failed (${res.status}): ${text.slice(0, 500)}`);
  }
  const payload = (await res.json()) as { choices?: Array<{ message?: { content?: string } }>; model?: string };
  const content = payload.choices?.[0]?.message?.content ?? "";
  let parsed: Record<string, any>;
  try {
    parsed = JSON.parse(content);
  } catch {
    const start = content.indexOf("{");
    const end = content.lastIndexOf("}");
    parsed = JSON.parse(content.slice(start, end + 1));
  }

  const merged = mergeAgentResult(input.analysis, parsed);
  merged.engine = "openrouter";
  merged.model = payload.model ?? settings.model;
  merged.generatedAt = new Date().toISOString();
  merged.agent = {
    attempted: true,
    ok: true,
    model: merged.model,
    enriched: [
      "elevatorPitch",
      "whatItDoes",
      "problemSolved",
      "useCases",
      "audiences",
      "merqatoUses",
      "productOpportunities",
      "improvements",
      "reusableParts",
      "needsDevelopment",
      "existingCapabilities",
      "newIdeas",
    ],
  };
  return { analysis: merged, model: merged.model };
}

function asArray<T = any>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function str(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function mergeAgentResult(base: AnalysisResult, payload: Record<string, any>): AnalysisResult {
  const next: AnalysisResult = { ...base };

  if (str(payload.elevatorPitch)) next.elevatorPitch = str(payload.elevatorPitch);
  if (str(payload.whatItDoes)) next.whatItDoes = str(payload.whatItDoes);
  if (str(payload.problemSolved)) next.problemSolved = str(payload.problemSolved);

  const useCases = asArray<any>(payload.useCases)
    .map((u) => ({
      title: str(u?.title).slice(0, 140),
      description: str(u?.description).slice(0, 700),
      evidence: asArray<string>(u?.evidencePaths)
        .filter((p) => typeof p === "string")
        .slice(0, 3)
        .map((p) => ({ path: p })),
    }))
    .filter((u) => u.title && u.description);
  if (useCases.length >= 3) next.useCases = useCases;

  const audiences = asArray<any>(payload.audiences)
    .map((a) => ({ name: str(a?.name), why: str(a?.why) }))
    .filter((a) => a.name && a.why);
  if (audiences.length >= 2) next.audiences = audiences;

  const merqatoUses = asArray<any>(payload.merqatoUses)
    .map((m) => ({ title: str(m?.title), detail: str(m?.detail), groundedIn: asArray<string>(m?.groundedIn).map(String).slice(0, 4) }))
    .filter((m) => m.title && m.detail);
  if (merqatoUses.length >= 2) next.merqatoUses = merqatoUses;

  const opportunities = asArray<any>(payload.productOpportunities)
    .map((o) => ({
      title: str(o?.title),
      detail: str(o?.detail),
      complexity: (["Low", "Medium", "High"].includes(o?.complexity) ? o.complexity : "Medium") as "Low" | "Medium" | "High",
      basis: str(o?.basis, "Agent analysis grounded in repository evidence"),
    }))
    .filter((o) => o.title && o.detail);
  if (opportunities.length >= 2) next.productOpportunities = opportunities;

  const improvements = asArray<any>(payload.improvements)
    .map((i) => ({
      title: str(i?.title),
      detail: str(i?.detail),
      effort: (["S", "M", "L"].includes(i?.effort) ? i.effort : "M") as "S" | "M" | "L",
      trigger: str(i?.trigger, "Identified from repository evidence"),
    }))
    .filter((i) => i.title && i.detail);
  if (improvements.length >= 3) next.improvements = improvements;

  const reusable = asArray<any>(payload.reusableParts)
    .map((r) => ({ part: str(r?.part), detail: str(r?.detail), licenseNote: str(r?.licenseNote) || undefined }))
    .filter((r) => r.part && r.detail);
  if (reusable.length >= 2) next.reusableParts = reusable;

  const needs = asArray<any>(payload.needsDevelopment)
    .map((n) => ({ part: str(n?.part), detail: str(n?.detail) }))
    .filter((n) => n.part && n.detail);
  if (needs.length >= 2) next.needsDevelopment = needs;

  const capabilities = asArray<any>(payload.existingCapabilities)
    .map((c) => ({ capability: str(c?.capability), evidence: str(c?.evidence, "Repository evidence") }))
    .filter((c) => c.capability);
  if (capabilities.length >= 3) next.existingCapabilities = capabilities;

  const ideas = asArray<any>(payload.newIdeas)
    .map((i) => ({ idea: str(i?.idea), detail: str(i?.detail) }))
    .filter((i) => i.idea && i.detail);
  if (ideas.length >= 2) next.newIdeas = ideas;

  return next;
}

/** Builds the compact, evidence-only payload sent to the optional agent model. */
export function buildEvidenceBundle(scan: {
  fullName: string | null;
  description: string | null;
  stars: number | null;
  forks: number | null;
  primaryLanguage: string | null;
  languages: unknown;
  topics: unknown;
  licenseName: string | null;
  defaultBranch: string | null;
  tree: unknown;
  evidenceFiles: Array<{ path: string; kind: string; content: string }>;
  analysis: AnalysisResult | null;
}): Record<string, unknown> {
  const treePaths: string[] = [];
  const walk = (node: any, depth = 0) => {
    if (!node || depth > 6 || treePaths.length > 700) return;
    if (node.path) treePaths.push(`${node.type === "directory" ? "dir " : "file"}  ${node.path}`);
    (node.children ?? []).forEach((c: any) => walk(c, depth + 1));
  };
  walk(scan.tree);

  const files = scan.evidenceFiles.map((f) => ({
    path: f.path,
    kind: f.kind,
    content: f.content.slice(0, f.kind === "readme" ? 14000 : 5000),
  }));

  return {
    repository: {
      name: scan.fullName,
      description: scan.description,
      stars: scan.stars,
      forks: scan.forks,
      primaryLanguage: scan.primaryLanguage,
      languages: scan.languages,
      topics: scan.topics,
      license: scan.licenseName,
      defaultBranch: scan.defaultBranch,
    },
    realTreePaths: treePaths,
    capturedFiles: files,
    deterministicSummary: scan.analysis
      ? {
          whatItDoes: scan.analysis.whatItDoes,
          keywords: scan.analysis.keywords,
          detectedCosts: scan.analysis.costs.findings.map((f) => ({ category: f.category, title: f.title, evidence: f.evidence.map((e) => e.path) })),
          license: { name: scan.analysis.license.name, category: scan.analysis.license.category, whiteLabel: scan.analysis.license.whiteLabelLegal.verdict },
        }
      : undefined,
  };
}
