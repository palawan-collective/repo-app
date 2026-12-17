"use client";

import { useEffect, useState } from "react";
import type { AgentSettings, OpenRouterModel } from "@/lib/types";
import { useToast } from "@/components/Toast";
import { cn } from "@/lib/format";

type LightState = "idle" | "testing" | "ok" | "fail401" | "fail";

function LightDot({ state }: { state: LightState }) {
  const map: Record<LightState, string> = {
    idle: "bg-line-strong",
    testing: "bg-ochre animate-pulse",
    ok: "bg-green-600 shadow-[0_0_14px_2px_rgba(34,197,94,0.55)]",
    fail401: "bg-red-600 shadow-[0_0_14px_2px_rgba(220,38,38,0.55)]",
    fail: "bg-amber-500 shadow-[0_0_14px_2px_rgba(245,158,11,0.55)]",
  };
  const label: Record<LightState, string> = {
    idle: "Not tested",
    testing: "Testing…",
    ok: "Model live",
    fail401: "Key rejected",
    fail: "Test failed",
  };
  return (
    <span className="inline-flex items-center gap-2.5 rounded-xl border border-line bg-paper/70 px-4 py-2.5 dark:bg-white/[0.04]">
      <span className={cn("h-3 w-3 shrink-0 rounded-full transition-all", map[state])} />
      <span className="text-[12.5px] font-extrabold uppercase tracking-[0.12em] text-ink">{label[state]}</span>
    </span>
  );
}

export function AgentSettingsPanel() {
  const { notify } = useToast();
  const [settings, setSettings] = useState<AgentSettings | null>(null);
  const [baseUrl, setBaseUrl] = useState("https://openrouter.ai/api/v1");
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState("");
  const [models, setModels] = useState<OpenRouterModel[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [testing, setTesting] = useState(false);
  const [light, setLight] = useState<LightState>("idle");
  const [lightReason, setLightReason] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const selectedModel = models.find((m) => m.id === model) ?? null;
  const freeDetected = detectFreeModel(model, selectedModel);

  useEffect(() => {
    fetch("/api/settings/agent")
      .then((r) => r.json())
      .then((d) => {
        const s = d.settings as AgentSettings;
        setSettings(s);
        setBaseUrl(s.baseUrl || "https://openrouter.ai/api/v1");
        setModel(s.model || "");
      })
      .catch(() => undefined);
  }, []);

  // Reset the light whenever the model or key changes.
  useEffect(() => {
    setLight("idle");
    setLightReason(null);
  }, [model, apiKey, baseUrl]);


  async function save(extra?: Partial<{ baseUrl: string; model: string; apiKey: string }>) {
    setSaving(true);
    try {
      const res = await fetch("/api/settings/agent", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ baseUrl, model, apiKey, ...extra }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      setSettings(data.settings);
      setApiKey("");
      notify("Agent provider settings saved on the server.");
      return true;
    } catch (e) {
      notify(e instanceof Error ? e.message : "Save failed", "error");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function loadModels(silent = false) {
    await save();
    setLoadingModels(true);
    try {
      const res = await fetch("/api/settings/openrouter-models");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load models");
      if (!silent && data.models?.length) {
        notify(`Loaded ${data.models.length} models — ${data.freeCount} free.`);
      }
      setModels(data.models as OpenRouterModel[]);
      return true;
    } catch (e) {
      if (!silent) notify(e instanceof Error ? e.message : "Model load failed", "error");
      return false;
    } finally {
      setLoadingModels(false);
    }
  }

  async function testModel() {
    // Persist first so the server uses the current form values.
    await save();
    setTesting(true);
    setLight("testing");
    setLightReason(null);
    try {
      const res = await fetch("/api/settings/agent/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ baseUrl, model: model.trim() }),
      });
      const data = await res.json();
      if (data?.ok) {
        setLight("ok");
        setLightReason(`Live · ${(data.latencyMs ?? 0).toLocaleString()} ms`);
      } else if (data?.status === 401) {
        setLight("fail401");
        setLightReason(data.reason ?? "Key rejected.");
      } else {
        setLight("fail");
        setLightReason(data?.reason ?? "Test failed.");
      }
    } catch (e) {
      setLight("fail");
      setLightReason(e instanceof Error ? e.message : "Test failed.");
    } finally {
      setTesting(false);
    }
  }

  const freeModels = models.filter((m) => m.free).slice(0, 16);

  return (
    <section className="card p-7 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[12px] font-extrabold uppercase tracking-[0.2em] text-crimson">OpenRouter configuration</h2>
        {settings?.hasKey ? (
          <span className="chip-crimson">
            <span className="h-1.5 w-1.5 rounded-full bg-crimson pulse-dot" />
            Key active{settings.keySource === "env" ? " · environment" : " · saved server-side"}
          </span>
        ) : (
          <span className="chip">No key — rules mode</span>
        )}
      </div>

      <div className="mt-6 space-y-4">
        <div>
          <label className="label" htmlFor="agent-base">API base URL</label>
          <input id="agent-base" className="input font-mono text-[13px]" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="agent-key">OpenRouter API key {settings?.hasKey && <span className="normal-case tracking-normal text-crimson">(saved — leave blank to keep)</span>}</label>
          <input id="agent-key" type="password" autoComplete="off" className="input font-mono text-[13px]" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder={settings?.hasKey ? "••••••••••••••••" : "sk-or-v1-… (optional)"} />
          <p className="mt-1.5 text-[11.5px] font-semibold text-muted">Keys are stored in the server database and never returned to the browser. Get a key at <span className="font-bold text-crimson">openrouter.ai/keys</span>.</p>
        </div>
        <div>
          <label className="label" htmlFor="agent-model">Model id (free models available)</label>
          <input id="agent-model" className="input font-mono text-[13px]" list="openrouter-model-list" value={model} onChange={(e) => setModel(e.target.value)} placeholder="e.g. liquid/lfm-3-1.7b:free" />
          <datalist id="openrouter-model-list">
            {models.map((m) => (
              <option key={m.id} value={m.id}>{m.name}{m.free ? " — FREE" : ""}</option>
            ))}
          </datalist>
        </div>

        {freeModels.length > 0 && (
          <div>
            <p className="label">Free models — pick one to light the indicator</p>
            <div className="flex flex-wrap gap-2">
              {freeModels.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setModel(m.id)}
                  className={cn("chip cursor-pointer transition hover:border-crimson/50 hover:bg-crimson-soft hover:text-crimson", model === m.id && "!border-crimson !bg-crimson !text-white")}
                  title={m.name}
                >
                  {m.id}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Green-light status */}
        <div className="rounded-xl border border-line bg-surface-2/50 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <LightDot state={light} />
            {model && (
              <span className={cn("chip !text-[11px]", freeDetected ? "chip-crimson" : "")}>
                {freeDetected ? "Free model ✓" : "Paid/unknown model"}
              </span>
            )}
            <button
              type="button"
              onClick={testModel}
              disabled={testing || !model.trim()}
              className="btn-primary !py-2.5 !px-5 text-[13px]"
            >
              {testing ? "Testing…" : "Test model"}
            </button>
          </div>
          <p className="mt-2 min-h-[18px] text-[12px] font-semibold leading-snug text-muted">
            {light === "idle" && model.trim() === "" && "Pick a model — a free one lights the indicator."}
            {light === "idle" && model.trim() !== "" && (freeDetected ? "Free model selected — hit “Test model” to light the indicator." : "Model selected — hit “Test model” to verify it.")}
            {light === "testing" && "Contacting OpenRouter…"}
            {light === "ok" && <span className="text-green-700 dark:text-green-300">{lightReason} — report enrichment is ready.</span>}
            {light === "fail401" && <span className="text-red-700 dark:text-red-300">{lightReason}</span>}
            {light === "fail" && <span className="text-[#9a5a1f] dark:text-[#e0a463]">{lightReason}</span>}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5 pt-1">
          <button type="button" onClick={() => save()} disabled={saving} className="btn-ghost">{saving ? "Saving…" : "Save provider settings"}</button>
          <button type="button" onClick={() => loadModels()} disabled={loadingModels} className="btn-ghost">
            {loadingModels ? (
              <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="4" /><path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" /></svg>
            ) : (
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6" /></svg>
            )}
            Load free models
          </button>
        </div>

        <div className="rounded-xl border border-line bg-paper/60 p-4 text-[12px] leading-[1.7] text-muted dark:bg-white/[0.03]">
          <strong className="text-ink">Without a key:</strong> every scan still produces the full deterministic
          report. <strong className="text-ink">With a key + model:</strong> new scans and the “Agent enhance” button
          enrich use cases, MerQato applications and product ideas using the configured model. Free <code className="font-mono text-crimson">:free</code> models cost nothing.
        </div>
      </div>
    </section>
  );
}

function detectFreeModel(model: string, selectedModel: OpenRouterModel | null): boolean {
  if (selectedModel) return selectedModel.free;
  return /:free\s*$/i.test(model.trim());
}
