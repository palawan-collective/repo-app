import { db } from "@/db";
import { workstationChatMessages } from "@/db/schema";
import { asc, eq } from "drizzle-orm";
import { getAgentSettings } from "@/lib/agent/openrouter";
import { getAgentMemory } from "@/lib/agent/memory";

// Chat with the agent configured in Settings → Agent Provider.
// Stores the conversation per workstation (durable, readable later).

export interface ChatImage {
  dataUrl: string;
  caption?: string;
}

export interface ChatContext {
  workstationName: string;
  goal: string | null;
  description: string | null;
  synthesis: unknown;
  brief: unknown;
}

export interface AgentChatResult {
  ok: boolean;
  reply: string;
  reason?: string;
  error?: string;
  model: string | null;
}

export async function getChatMessages(workstationId: string) {
  return db
    .select()
    .from(workstationChatMessages)
    .where(eq(workstationChatMessages.workstationId, workstationId))
    .orderBy(asc(workstationChatMessages.createdAt));
}

export async function addChatMessage(
  workstationId: string,
  payload: { role: "user" | "assistant"; content: string; images?: ChatImage[] },
) {
  const inserted = await db
    .insert(workstationChatMessages)
    .values({
      workstationId,
      role: payload.role,
      content: payload.content,
      images: payload.images ?? [],
    })
    .returning();
  return inserted[0];
}

async function systemPrompt(ctx: ChatContext, memory: string): Promise<string> {
  const synthesis = ctx.synthesis as Record<string, any> | null;
  const combined = synthesis
    ? [
        `Strategy: ${synthesis?.strategy ?? "?"}`,
        synthesis?.verdict ? `Verdict: ${synthesis.verdict}` : null,
        Array.isArray(synthesis?.nextSteps) ? `Next steps: ${synthesis.nextSteps.join(" | ")}` : null,
      ]
        .filter(Boolean)
        .join("\n")
    : "(no synthesis yet — use the brief only)";
  const mem = memory.trim();
  return [
    mem ? `Your persistent memory:\n${mem}\n` : "",
    `You are a sharp, direct assistant for the MerQato Digital workstation "${ctx.workstationName}".`,
    ctx.goal ? `The team is trying to achieve: "${ctx.goal}"` : null,
    ctx.description ? `Workstation brief: ${ctx.description}` : null,
    "",
    `Combined-report evidence (use only when relevant, do not restate):`,
    combined,
    "",
    "STRICT RULES — answer the user's question, do not repeat this context back to them:",
    "- Read the question, then answer it in 3-8 sentences or a short bullet list.",
    "- Do NOT re-cite the architecture, risks or next steps unless the user asks for them.",
    "- Do NOT invent files, stars, licenses or features. If unsure, say what is unknown.",
    "- If the user asks for a recommendation, give one primary recommendation first, then 1-2 caveats.",
    "- If images were attached, use them to ground the answer and mention what they show.",
  ]
    .filter(Boolean)
    .join("\n");
}

export async function askAgent(
  workstationId: string,
  input: { message: string; images?: ChatImage[]; ctx: ChatContext },
): Promise<AgentChatResult> {
  const settings = await getAgentSettings();
  if (!settings.apiKey) return { ok: false, reply: "No OpenRouter key is configured — pick a key in Settings → Agent Provider first.", reason: "no_key", model: null };
  if (!settings.model) return { ok: false, reply: "No model selected — pick a model (free models work) in Settings → Agent Provider.", reason: "no_model", model: null };

  const [history, memoryData] = await Promise.all([getChatMessages(workstationId), getAgentMemory()]);
  const memoryText = memoryData.text;
  const prior = [...history].slice(-6).reverse();

  const apiImages = (input.images ?? [])
    .filter((i) => typeof i.dataUrl === "string" && i.dataUrl.startsWith("data:image/"))
    .slice(0, 6)
    .map((i) => ({ type: "image_url" as const, image_url: { url: i.dataUrl } }));

  const userContent: any[] = [{ type: "text", text: input.message }];
  if (apiImages.length > 0) userContent.push(...apiImages);

  const messages: any[] = [
    { role: "system", content: await systemPrompt(input.ctx, memoryText) },
    ...prior.map((m) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: m.content ?? "",
    })),
    { role: "user", content: apiImages.length > 0 ? userContent : input.message },
  ];

  const baseUrl = settings.baseUrl.replace(/\/$/, "");
  let res: Response;
  try {
    res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${settings.apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://merqato.digital/repointel",
        "X-Title": "RepoIntel Workstation Chat",
      },
      body: JSON.stringify({
        model: settings.model,
        temperature: 0.4,
        max_tokens: 1200,
        messages,
      }),
      signal: AbortSignal.timeout(90_000),
    });
  } catch (error) {
    return { ok: false, reply: `Connection failed — ${error instanceof Error ? error.message : "could not reach the model provider"}.`, reason: "network", model: settings.model };
  }

  const text = await res.text().catch(() => "");
  if (res.status === 401) return { ok: false, reply: "OpenRouter returned 401 — the API key is invalid or expired. Re-enter it in Settings → Agent Provider and try again.", reason: "401", model: settings.model };
  if (res.status === 402) return { ok: false, reply: "OpenRouter reports insufficient credits. Free models need an active account — check your usage in Settings.", reason: "402", model: settings.model };
  if (res.status === 429) return { ok: false, reply: "Provider rate-limited the request (429). Wait a moment and try again, or pick another free model.", reason: "429", model: settings.model };
  if (!res.ok) return { ok: false, reply: `Provider responded HTTP ${res.status}: ${text.slice(0, 300)}`, reason: `http_${res.status}`, model: settings.model };

  let payload: any;
  try {
    payload = JSON.parse(text);
  } catch {
    return { ok: false, reply: "The model returned an unreadable response. Try once more.", reason: "parse", model: settings.model };
  }

  const msg = payload?.choices?.[0]?.message;
  const content = typeof msg?.content === "string" ? msg.content.trim() : null;
  const reasoning = typeof msg?.reasoning === "string" ? msg.reasoning.trim() : (typeof msg?.reasoning_content === "string" ? msg.reasoning_content.trim() : null);
  const reply = content || reasoning || "";

  if (!reply) {
    return { ok: false, reply: "The model returned an empty response. Try asking a simpler question, or test another free model.", reason: "empty", model: settings.model };
  }

  return { ok: true, reply, model: payload?.model ?? settings.model };
}
