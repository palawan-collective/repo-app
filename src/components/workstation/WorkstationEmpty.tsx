"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/Toast";
import { formatCompact } from "@/lib/format";

export function WorkstationEmpty({
  workstationId,
  workstationName,
  availableScans,
}: {
  workstationId: string;
  workstationName: string;
  availableScans: Array<{
    id: string;
    fullName: string;
    owner: string;
    repo?: string;
    stars: number;
    description: string | null;
    primaryLanguage: string | null;
    languagesCount: number;
  }>;
}) {
  const router = useRouter();
  const { notify } = useToast();
  const [picking, setPicking] = useState<string | null>(null);

  async function addRepo(scanId: string) {
    setPicking(scanId);
    try {
      const res = await fetch(`/api/workstations/${workstationId}/repos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scanId, role: "source" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not add the repo.");
      notify("Repository added to the workstation.");
      router.refresh();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Add failed.", "error");
    } finally {
      setPicking(null);
    }
  }

  return (
    <div className="rounded-[22px] border-2 border-dashed border-line-strong bg-surface/70 p-8 sm:p-12">
      <p className="eyebrow">Add your first repository</p>
      <h2 className="h-display mt-2 text-[32px] uppercase">{workstationName}</h2>
      <p className="mt-3 max-w-2xl text-[14px] leading-relaxed text-muted">
        Add the similar repositories you want to combine. The workspace will extract languages, stack, use cases
        and the code-map automatically — and the notes/log area is ready for your progress updates.
      </p>

      {availableScans.length === 0 ? (
        <p className="mt-8 rounded-xl border border-line bg-paper/70 p-5 text-[13px] font-semibold text-ink-soft">
          No scans yet. <a href="/" className="font-extrabold text-crimson underline underline-offset-2">Scan a repository</a> first —
          the workstation pulls from the same pipeline as the reports.
        </p>
      ) : (
        <div className="mt-6 grid gap-3 md:grid-cols-2">
          {availableScans.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => addRepo(s.id)}
              disabled={picking === s.id}
              className="group flex items-start gap-4 rounded-2xl border border-line bg-surface p-4 text-left transition hover:-translate-y-0.5 hover:border-crimson/40 hover:shadow-[var(--shadow-lift)]"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-brand font-display text-lg font-bold text-paper">{s.fullName.slice(0, 1).toUpperCase()}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-extrabold text-ink">{s.fullName}</span>
                <span className="mt-0.5 line-clamp-1 block text-[12px] leading-snug text-muted">{s.description}</span>
                <span className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-bold text-muted">
                  <span>★ {formatCompact(s.stars)}</span>
                  <span>{s.primaryLanguage ?? "Mixed"}</span>
                  <span>{s.languagesCount} language{s.languagesCount === 1 ? "" : "s"}</span>
                </span>
              </span>
              <span className="mt-1 shrink-0 rounded-lg bg-crimson-soft px-2.5 py-1.5 text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-crimson group-hover:bg-crimson group-hover:text-white">
                {picking === s.id ? "…" : "+ Add"}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
