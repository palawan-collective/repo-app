"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/Toast";

export function GoalBlock({ workstationId, goal }: { workstationId: string; goal: string | null }) {
  const router = useRouter();
  const { notify } = useToast();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(goal ?? "");
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    try {
      const res = await fetch(`/api/workstations/${workstationId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goal: value.trim() || null }),
      });
      if (!res.ok) throw new Error("Could not save goal.");
      setEditing(false);
      notify("Goal updated.");
      router.refresh();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Could not save goal.", "error");
    } finally {
      setSaving(false);
    }
  }

  if (editing) {
    return (
      <div className="rounded-2xl border border-crimson/30 bg-crimson-soft/40 p-5">
        <label className="label" htmlFor="ws-goal">Goal — what we are trying to achieve</label>
        <textarea id="ws-goal" className="input min-h-[72px] resize-y text-[14px] leading-[1.7]" value={value} onChange={(e) => setValue(e.target.value)} placeholder="e.g. Merge the three security repos into one governed internal tool…" />
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={save} disabled={saving} className="btn-primary !py-2.5 text-[13px]">{saving ? "Saving…" : "Save goal"}</button>
          <button type="button" onClick={() => { setValue(goal ?? ""); setEditing(false); }} className="btn-ghost !py-2.5 text-[13px]">Cancel</button>
        </div>
      </div>
    );
  }

  return (
    <button type="button" onClick={() => setEditing(true)} className="group flex w-full flex-col items-start gap-2 rounded-2xl border border-line bg-surface/80 p-5 text-left transition hover:border-crimson/40" aria-label="Edit goal">
      <span className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-crimson">Goal — what we are trying to achieve</span>
      <span className="font-editorial text-[18px] italic leading-[1.6] text-ink">
        {goal || <span className="not-italic text-muted">Set the goal for this workstation…</span>}
      </span>
      <span className="text-[11px] font-bold text-muted group-hover:text-crimson">Click to edit · the agent and synthesis read it{goal ? " ✓" : ""}</span>
    </button>
  );
}
