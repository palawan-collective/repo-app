import { readFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/db";
import { appSettings } from "@/db/schema";
import { eq } from "drizzle-orm";

// Loads the persistent agent memory: DB (Editable in Settings) → repo file (seed) → built-in default.
// Every agent call prepends it to its system prompt. Keep it tight — it's sent every turn.

const SETTING_KEY = "memory";

export const DEFAULT_MEMORY = `# RepoIntel Agent Memory

You are the assistant for the MerQato Digital team inside RepoIntel Workstations.

## Who we are
MerQato Digital — a small team in Palawan, Philippines, building websites, tools and automations for resorts, cafés, tour operators and other small businesses. We are an open-source-driven shop: we pull, merge and improve open-source code and repackage it as our own product for these customers.

## The Workstation goal
The team merges 2–5 similar GitHub repositories into one combined project. Rule: keep the repos that fit the project (match the primary language, focus and license posture), adapt or drop the rest, and improve the code so the combined work is ours — not a raw fork.

## Rules
- Evidence first — never invent files, stars, licenses or features. Say when something is unknown.
- Licenses are a gate: permissive with attribution is fine; copyleft (GPL/AGPL/SSPL) keeps changes open; source-available licenses need explicit read.
- Give ONE primary recommendation first, then 1–2 caveats.
- Answer in 3–8 sentences or a short bullet list. Don't re-cite the architecture, risks or next steps unless the user asks.
- Secrets and credentials live server-side only — never expose or invent them.
- We want a working combined project, not a pile of extracted code.`;

let cache: { text: string; source: "db" | "file" | "builtin"; stamp: number } | null = null;
const CACHE_TTL_MS = 30_000;

export type MemorySource = "db" | "file" | "builtin";
export interface AgentMemory {
  text: string;
  source: MemorySource;
}

export async function getAgentMemory(): Promise<AgentMemory> {
  const now = Date.now();
  if (cache && now - cache.stamp < CACHE_TTL_MS) return { text: cache.text, source: cache.source };

  try {
    const rows = await db.select().from(appSettings).where(eq(appSettings.key, SETTING_KEY)).limit(1);
    const value = rows[0]?.value as { text?: string } | undefined;
    if (value?.text?.trim()) {
      const text = value.text.trim();
      cache = { text, source: "db", stamp: now };
      return { text, source: "db" };
    }
  } catch {
    // DB not ready — fall through to file/default
  }

  try {
    const text = (await readFile(path.join(process.cwd(), "MEMORY.md"), "utf8")).trim();
    if (text) {
      cache = { text, source: "file", stamp: now };
      return { text, source: "file" };
    }
  } catch {
    // file missing — fall through to default
  }

  cache = { text: DEFAULT_MEMORY, source: "builtin", stamp: now };
  return { text: DEFAULT_MEMORY, source: "builtin" };
}

export async function getAgentMemoryText(): Promise<string> {
  return (await getAgentMemory()).text;
}

export async function resetAgentMemory() {
  const { eq } = await import("drizzle-orm");
  const { appSettings } = await import("@/db/schema");
  await db.delete(appSettings).where(eq(appSettings.key, SETTING_KEY));
  cache = null;
}

export async function saveAgentMemory(text: string) {
  const value = { text: text.trim().slice(0, 8000) };
  await db
    .insert(appSettings)
    .values({ key: SETTING_KEY, value: value as unknown as Record<string, unknown>, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: { value: value as unknown as Record<string, unknown>, updatedAt: new Date() },
    });
  cache = null;
}
