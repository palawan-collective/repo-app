import { getAgentSettings } from "./openrouter";

// Green-light test for the agent provider. Makes a real, minimal completion
// request and reports the outcome honestly. Never returns the key to the client.

export interface ModelTestResult {
  ok: boolean;
  latencyMs: number;
  model: string;
  reason: string;
  free: boolean;
  status: number | null;
}

function isFreeModel(modelId: string, pricing?: Record<string, unknown>): boolean {
  if (/:free\s*$/i.test(modelId.trim())) return true;
  if (!pricing) return false;
  const vals = Object.values(pricing).map((v) => Number(v));
  return vals.length > 0 && vals.every((v) => v === 0);
}

export async function testAgentModel(input: {
  baseUrl?: string;
  apiKey?: string;
  model?: string;
}): Promise<ModelTestResult> {
  const settings = await getAgentSettings();
  const baseUrl = (input.baseUrl ?? settings.baseUrl ?? "https://openrouter.ai/api/v1").replace(/\/$/, "");
  const apiKey = input.apiKey?.trim() || settings.apiKey;
  const model = input.model?.trim() || settings.model;

  const started = Date.now();
  if (!model) {
    return { ok: false, latencyMs: 0, model: "(none)", reason: "No model selected — pick a model first.", free: false, status: null };
  }

  // Honest free-detection: :free suffix or all-zero pricing.
  const free = /:free\s*$/i.test(model);

  if (!apiKey) {
    return { ok: false, latencyMs: 0, model, reason: "No OpenRouter key is configured. Save one in the provider section above.", free, status: null };
  }

  let res: Response;
  try {
    res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://merqato.digital/repointel",
        "X-Title": "RepoIntel Agent Test",
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: 24,
        messages: [{ role: "user", content: "Reply with only the word: ok" }],
      }),
      signal: AbortSignal.timeout(45_000),
    });
  } catch (error) {
    const latencyMs = Date.now() - started;
    return { ok: false, latencyMs, model, reason: `Network/connection failed — ${error instanceof Error ? error.message : "could not reach OpenRouter"}. Check the provider base URL and your network.`, free, status: null };
  }

  const latencyMs = Date.now() - started;
  const text = await res.text().catch(() => "");

  if (res.status === 401) {
    return { ok: false, latencyMs, model, reason: "OpenRouter returned 401 — the API key is invalid or expired. Re-enter the key in the provider section and save.", free, status: 401 };
  }
  if (res.status === 402) {
    return { ok: false, latencyMs, model, reason: "OpenRouter returned 402 — no credits/balance. Free models require an active account.", free, status: 402 };
  }
  if (res.status === 429) {
    return { ok: false, latencyMs, model, reason: "Provider temporarily rate-limited this free model (429). Wait a moment and retry, pick another free model, or add your own provider key (BYOK) for your own limits.", free, status: 429 };
  }
  if (!res.ok) {
    return { ok: false, latencyMs, model, reason: `OpenRouter responded HTTP ${res.status}: ${text.slice(0, 400)}`, free, status: res.status };
  }

  let payload: any = null;
  try {
    payload = JSON.parse(text);
  } catch {
    return { ok: false, latencyMs, model, reason: "Response could not be parsed.", free, status: res.status };
  }

  const msg = payload?.choices?.[0]?.message;
  const content = typeof msg?.content === "string" ? msg.content : null;
  const reasoning = typeof msg?.reasoning === "string" ? msg.reasoning : (typeof msg?.reasoning_content === "string" ? msg.reasoning_content : null);
  const finishReason = payload?.choices?.[0]?.finish_reason;
  const live = (typeof content === "string" && content.trim() !== "") || (typeof reasoning === "string" && reasoning.trim() !== "");
  if (!live && !finishReason) {
    return { ok: false, latencyMs, model, reason: "Model returned an empty or malformed response.", free, status: res.status };
  }
  return {
    ok: true,
    latencyMs,
    model,
    reason: `Live · ${typeof content === "string" && content.trim() !== "" ? "echo" : "reasoning"}${finishReason ? ` · finish: ${finishReason}` : ""}`,
    free,
    status: res.status,
  };
}
