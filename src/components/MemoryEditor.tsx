"use client";

import { useEffect, useState } from "react";
import { useToast } from "@/components/Toast";

export function MemoryEditor() {
  const { notify } = useToast();
  const [text, setText] = useState("");
  const [isDefault, setIsDefault] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/settings/memory")
      .then((r) => r.json())
      .then((d) => {
        setText(d.text ?? "");
        setIsDefault(Boolean(d.isDefault));
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  async function save() {
    setSaving(true);
    try {
      const res = await fetch("/api/settings/memory", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (!res.ok) throw new Error("Could not save memory.");
      const data = await res.json();
      setText(data.text ?? text);
      setIsDefault(false);
      notify("Agent memory saved. It is used in every Workstation chat and synthesis.");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Save failed.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function reset() {
    if (!confirm("Reset memory to the default file?")) return;
    setSaving(true);
    try {
      const res = await fetch("/api/settings/memory", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error("Reset failed.");
      setText(data.text ?? "");
      setIsDefault(true);
      notify("Memory reset to the default.");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Reset failed.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="card p-7 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[12px] font-extrabold uppercase tracking-[0.2em] text-crimson">Agent memory</h2>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted">The persistent memory the agent reads in every chat and synthesis (from Settings or the repo's <code className="font-mono text-crimson">MEMORY.md</code>).</p>
        </div>
        <span className={isDefault ? "chip" : "chip-crimson"}>{isDefault ? "Default memory file" : "Custom memory saved"}</span>
      </div>

      {loading ? (
        <div className="skeleton mt-6 h-[180px] w-full" />
      ) : (
        <>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={16}
            className="input mt-5 resize-y font-mono text-[12.5px] leading-[1.7]"
            aria-label="Agent memory text"
            placeholder="Paste or edit the agent memory…"
          />
          <div className="mt-3 flex flex-wrap gap-2.5">
            <button type="button" onClick={save} disabled={saving || !text.trim()} className="btn-primary !px-5 !py-2.5 text-[13px]">{saving ? "Saving…" : "Save memory"}</button>
            <button type="button" onClick={reset} disabled={saving} className="btn-ghost !px-4 !py-2.5 text-[13px]">Reset to default</button>
          </div>
          <p className="mt-3 text-[11.5px] font-semibold leading-relaxed text-muted">
            Keep it tight — every line is re-sent with each question. The default file is 21 lines. Editing the custom memory replaces the file; reset to go back.
            {isDefault && <> <strong className="text-ink">It currently reads straight from MEMORY.md.</strong></>}
          </p>
        </>
      )}
    </section>
  );
}
