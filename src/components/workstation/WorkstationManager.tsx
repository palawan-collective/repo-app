"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Workstation } from "@/db/schema";
import { useToast } from "@/components/Toast";
import { formatDate, timeAgo } from "@/lib/format";

export function WorkstationManager({
  workstations,
  stats,
}: {
  workstations: Workstation[];
  stats: Array<{ id: string; repos: number; entries: number }>;
}) {
  const router = useRouter();
  const { notify } = useToast();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  async function create() {
    if (!name.trim()) {
      notify("Give the workstation a name first.", "info");
      return;
    }
    setCreating(true);
    try {
      const res = await fetch("/api/workstations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), description: description.trim() || null }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create the workstation.");
      notify("Workstation created.");
      router.push(`/workstation/${data.workstation.id}`);
    } catch (e) {
      notify(e instanceof Error ? e.message : "Create failed.", "error");
      setCreating(false);
    }
  }

  async function deleteWorkstation(id: string) {
    if (!confirm("Delete this workstation and all its notes & images? This cannot be undone.")) return;
    setDeleting(id);
    try {
      const res = await fetch(`/api/workstations/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed.");
      notify("Workstation deleted.");
      router.refresh();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Delete failed.", "error");
    } finally {
      setDeleting(null);
    }
  }

  return (
    <div className="mt-10 space-y-8">
      {/* Create */}
      <section className="card p-7 sm:p-9">
        <p className="eyebrow">Start a new workstation</p>
        <h2 className="h-display mt-2 text-[28px] uppercase">New combined-code project</h2>
        <p className="mt-2 max-w-2xl text-[13.5px] leading-relaxed text-muted">
          Name the combined effort — e.g. “Security agent stack” or “Palawan tourism ops”. You can add similar repositories
          from your library, run the extraction, and log progress as you build.
        </p>
        <div className="mt-5 grid gap-3 md:grid-cols-[1fr_1.3fr_auto]">
          <input className="input" placeholder="Workstation name" value={name} onChange={(e) => setName(e.target.value)} aria-label="Workstation name" />
          <input className="input" placeholder="What are we building by combining these? (optional)" value={description} onChange={(e) => setDescription(e.target.value)} aria-label="Workstation description" />
          <button type="button" onClick={create} disabled={creating} className="btn-primary whitespace-nowrap">
            {creating ? "Creating…" : (<><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg> Create</>)}
          </button>
        </div>
      </section>

      {/* List */}
      {workstations.length === 0 ? (
        <div className="rounded-[22px] border-2 border-dashed border-line-strong bg-surface/60 p-12 text-center">
          <p className="font-display text-[22px] font-bold uppercase text-ink">No workstations yet</p>
          <p className="mx-auto mt-2 max-w-md text-[13.5px] text-muted">
            Create the first one, then add similar repositories from your library inside it.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {workstations.map((w) => {
            const stat = stats.find((s) => s.id === w.id) ?? { repos: 0, entries: 0 };
            return (
              <article key={w.id} className="card group flex flex-col p-6 transition-all hover:-translate-y-0.5 hover:border-crimson/40 hover:shadow-[var(--shadow-lift)]">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-display text-[22px] font-bold uppercase leading-tight text-ink group-hover:text-crimson">{w.name}</h3>
                  <span className="chip shrink-0">{stat.repos} repo{stat.repos !== 1 ? "s" : ""}</span>
                </div>
                <p className="mt-2 line-clamp-2 text-[13px] leading-[1.6] text-ink-soft min-h-[2.6em]">{w.description ?? "No description yet."}</p>
                <div className="mt-4 flex flex-wrap gap-2.5 text-[11px] font-bold text-muted">
                  <span>Updated {timeAgo(w.updatedAt)}</span>
                  <span>{stat.entries} logged entr{stat.entries === 1 ? "y" : "ies"}</span>
                  <span className="hidden">created {formatDate(w.createdAt)}</span>
                </div>
                <div className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-4 mt-4">
                  <Link href={`/workstation/${w.id}`} className="btn-primary !px-4 !py-2.5 text-[13px]">
                    Open workstation
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                  </Link>
                  <button type="button" onClick={() => deleteWorkstation(w.id)} disabled={deleting === w.id} className="btn-subtle !px-2.5 !py-1.5 text-[12px] text-crimson hover:!bg-crimson-soft" aria-label="Delete workstation">
                    {deleting === w.id ? "…" : "Delete"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
