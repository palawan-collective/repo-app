"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { WorkstationEntry } from "@/db/schema";
import type { WorkstationBrief } from "@/lib/workstation/types";
import { useToast } from "@/components/Toast";
import { cn, formatCompact, formatDate } from "@/lib/format";
import { SynthesisPanel } from "@/components/workstation/SynthesisPanel";
import type { WorkstationChatMessage } from "@/db/schema";
import type { WorkstationSynthesis } from "@/lib/workstation/synthesis";

type SlimRepo = {
  scanId: string;
  role: string;
  fullName: string;
  owner: string;
  repo: string;
  stars: number;
  primaryLanguage: string | null;
  license: string;
  description: string | null;
};

type SlimAvailable = {
  id: string;
  fullName: string;
  owner: string;
  repo?: string;
  stars: number;
  description: string | null;
  primaryLanguage: string | null;
  languagesCount: number;
};

type TabId = "overview" | "usecases" | "codemap" | "log" | "output";

export function WorkstationDetail({
  workstationId,
  workstationName,
  repos,
  entries,
  availableScans,
  brief,
  synthesis,
  chatMessages,
}: {
  workstationId: string;
  workstationName: string;
  repos: SlimRepo[];
  entries: WorkstationEntry[];
  availableScans: SlimAvailable[];
  brief: WorkstationBrief;
  synthesis: WorkstationSynthesis | null;
  chatMessages: WorkstationChatMessage[];
}) {
  const router = useRouter();
  const { notify } = useToast();
  const [tab, setTab] = useState<TabId>("overview");
  const [entriesList, setEntriesList] = useState(entries);
  const [creating, setCreating] = useState(false);
  const [busyRepo, setBusyRepo] = useState<string | null>(null);

  async function addRepo(scanId: string) {
    setCreating(true);
    try {
      const res = await fetch(`/api/workstations/${workstationId}/repos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scanId, role: "source" }),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Could not add repository.");
      notify("Repository added. Stack, use cases and code map regenerated.");
      router.refresh();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Could not add repository.", "error");
    } finally {
      setCreating(false);
    }
  }

  async function removeRepo(scanId: string) {
    if (!confirm("Remove this repository from the workstation? The report stays saved in the library.")) return;
    setBusyRepo(scanId);
    try {
      const res = await fetch(`/api/workstations/${workstationId}/repos/${scanId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Could not remove repository.");
      notify("Repository removed.");
      router.refresh();
    } finally {
      setBusyRepo(null);
    }
  }

  async function setRole(scanId: string, role: "source" | "primary") {
    setBusyRepo(scanId);
    try {
      const res = await fetch(`/api/workstations/${workstationId}/repos/${scanId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      if (!res.ok) throw new Error("Could not update role.");
      notify(role === "primary" ? "Marked as primary (foundation) repo." : "Set to source.");
      router.refresh();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Could not update role.", "error");
    } finally {
      setBusyRepo(null);
    }
  }

  async function deleteEntry(entryId: string) {
    if (!confirm("Delete this log entry?")) return;
    try {
      const res = await fetch(`/api/workstations/${workstationId}/entries/${entryId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Could not delete entry.");
      setEntriesList((prev) => prev.filter((e) => e.id !== entryId));
      notify("Entry deleted.");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Could not delete entry.", "error");
    }
  }

  async function onSendChat(payload: { message: string; images: Array<{ dataUrl: string; caption?: string }> }) {
    const res = await fetch(`/api/workstations/${workstationId}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json()).error || "The agent could not respond.");
    router.refresh();
  }

  async function addEntry(payload: { kind: "note" | "image"; body?: string; caption?: string; imageDataUrl?: string; author: string }) {
    try {
      const res = await fetch(`/api/workstations/${workstationId}/entries`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Could not log entry.");
      const data = await res.json();
      setEntriesList((prev) => [data.entry, ...prev]);
      notify("Logged.");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Could not log entry.", "error");
    }
  }

  const TABS = [
    { id: "overview", label: "Overview" },
    { id: "usecases", label: "Use cases" },
    { id: "codemap", label: "Code map" },
    { id: "log", label: "Notes & log" },
    { id: "output", label: "Output" },
  ] as const;

  return (
    <div className="space-y-6">
      {/* Tab bar */}
      <div role="tablist" aria-label="Workstation sections" className="flex flex-wrap gap-1.5 rounded-2xl border border-line bg-surface-2/60 p-1.5">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id as TabId)}
            className={cn("rounded-xl px-4 py-2.5 text-[13.5px] font-extrabold transition-all", tab === t.id ? "bg-crimson text-white shadow-[var(--shadow-card)]" : "text-ink-soft hover:text-crimson")}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="space-y-7">
          <SynthesisPanel workstationId={workstationId} synthesis={synthesis} repoCount={repos.length} messages={chatMessages} onSend={onSendChat} />
          <OverviewTab
            workstationId={workstationId}
            workstationName={workstationName}
            brief={brief}
            repos={repos}
            availableScans={availableScans}
            busyRepo={busyRepo}
            creating={creating}
            onAdd={addRepo}
            onRemove={removeRepo}
            onSetRole={setRole}
          />
        </div>
      )}
      {tab === "usecases" && <UseCasesTab brief={brief} />}
      {tab === "codemap" && <CodeMapTab brief={brief} />}
      {tab === "log" && <LogTab entries={entriesList} onDelete={deleteEntry} onAdd={addEntry} />}
      {tab === "output" && <OutputTab workstationId={workstationId} workstationName={workstationName} />}
    </div>
  );
}

/* ------------------------------------------------------------ OVERVIEW */

function OverviewTab({
  workstationId,
  workstationName,
  brief,
  repos,
  availableScans,
  busyRepo,
  creating,
  onAdd,
  onRemove,
  onSetRole,
}: {
  workstationId: string;
  workstationName: string;
  brief: WorkstationBrief;
  repos: SlimRepo[];
  availableScans: SlimAvailable[];
  busyRepo: string | null;
  creating: boolean;
  onAdd: (scanId: string) => void;
  onRemove: (scanId: string) => void;
  onSetRole: (scanId: string, role: "source" | "primary") => void;
}) {
  const [showAvailable, setShowAvailable] = useState(false);
  return (
    <div className="space-y-7">
      {/* Identity card */}
      <section className="card overflow-hidden">
        <div className="grid gap-0 lg:grid-cols-[1.5fr_1fr]">
          <div className="p-7 sm:p-8">
            <p className="eyebrow">Merged project identity</p>
            <h2 className="h-display mt-2 text-[30px] uppercase">{brief.identity.name}</h2>
            <p className="mt-3 font-editorial text-[17px] italic leading-[1.7] text-ink-soft">{brief.identity.tagline}</p>
            <p className="mt-3 text-[14px] leading-[1.75] text-ink-soft">{brief.identity.purpose}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              {brief.keywords.slice(0, 10).map((k) => <span key={k} className="chip !text-[11px]">#{k}</span>)}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-px border-t border-line bg-line lg:border-r lg:border-t-0">
            <Stat label="Repos" value={String(brief.identity.counts.repos)} />
            <Stat label="Files" value={brief.identity.counts.files.toLocaleString()} />
            <Stat label="Stars" value={formatCompact(brief.identity.counts.stars)} />
            <Stat label="Languages" value={String(brief.identity.counts.languages)} />
          </div>
        </div>
        <div className="border-t border-line bg-surface-2/60 px-7 py-4 text-[12.5px] font-bold text-muted sm:px-8">
          <span className="text-crimson">Stack:</span> {brief.identity.stackSummary}
        </div>
      </section>

      {/* Source repos */}
      <section>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Source repositories · {repos.length}</p>
            <h3 className="h-display mt-1.5 text-[26px] uppercase">What we will combine</h3>
          </div>
          {availableScans.length > 0 && (
            <button type="button" onClick={() => setShowAvailable((v) => !v)} className="btn-ghost !py-2.5 text-[13px]">
              {showAvailable ? "Hide available" : "Add a repository"}
            </button>
          )}
        </div>
        <div className="space-y-3">
          {repos.map((r) => (
            <article key={r.scanId} className="card flex flex-col gap-3 p-5 sm:flex-row sm:items-center">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-brand font-display text-lg font-bold text-paper">{r.owner.slice(0, 1).toUpperCase()}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-display text-[19px] font-bold text-ink">{r.fullName}</p>
                  {r.role === "primary" && <span className="chip-crimson !text-[9.5px]">Foundation</span>}
                </div>
                <p className="line-clamp-1 mt-0.5 text-[12.5px] text-muted">{r.description ?? "No description."}</p>
                <div className="mt-2 flex flex-wrap gap-x-3.5 gap-y-1 text-[11px] font-bold text-muted">
                  <span>★ {formatCompact(r.stars)}</span>
                  <span>{r.primaryLanguage ?? "Mixed"}</span>
                  <span>{r.license}</span>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <button type="button" onClick={() => onSetRole(r.scanId, r.role === "primary" ? "source" : "primary")} disabled={busyRepo === r.scanId} className="btn-subtle !border !border-line-strong !py-2 text-[12px]">
                  {r.role === "primary" ? "Make source" : "Make foundation"}
                </button>
                <button type="button" onClick={() => onRemove(r.scanId)} disabled={busyRepo === r.scanId} className="btn-subtle !border !border-line-strong !py-2 text-[12px] text-crimson">
                  Remove
                </button>
              </div>
            </article>
          ))}
        </div>

        {showAvailable && availableScans.length > 0 && (
          <div className="mt-4 rounded-2xl border border-line bg-surface-2/40 p-5">
            <p className="label">Add from your scans</p>
            <div className="grid gap-2.5 md:grid-cols-2">
              {availableScans.map((a) => (
                <button key={a.id} type="button" onClick={() => onAdd(a.id)} disabled={creating} className="group flex items-center gap-3 rounded-xl border border-line bg-surface p-3 text-left transition hover:border-crimson/40">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-brand font-display text-sm font-bold text-paper">{a.owner.slice(0, 1).toUpperCase()}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-extrabold text-ink">{a.fullName}</span>
                    <span className="block text-[10.5px] font-bold text-muted">★ {formatCompact(a.stars)} · {a.primaryLanguage ?? "Mixed"}</span>
                  </span>
                  <span className="text-[10.5px] font-extrabold uppercase tracking-[0.1em] text-crimson">+ Add</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Combined languages */}
      <section className="card p-7">
        <p className="eyebrow">Combined languages</p>
        <h3 className="h-display mt-2 text-[26px] uppercase">Stack across all repos</h3>
        <div className="mt-6 flex h-3.5 w-full overflow-hidden rounded-full bg-surface-2">
          {brief.languages.slice(0, 10).map((l) => (
            <span key={l.name} style={{ width: `${Math.max(l.percent, 0.8)}%`, background: l.color }} title={`${l.name} ${l.percent}%`} />
          ))}
        </div>
        <ul className="mt-5 grid gap-x-8 gap-y-3 md:grid-cols-2">
          {brief.languages.slice(0, 12).map((l) => (
            <li key={l.name} className="flex items-center gap-3">
              <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ background: l.color }} />
              <span className="w-[140px] truncate text-[15px] font-extrabold text-ink">{l.name}</span>
              <span className="ml-auto text-[12.5px] font-bold tabular-nums text-muted">{l.percent}% · {l.files.toLocaleString()} files</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Combined stack + license + costs */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-7">
          <p className="eyebrow">Combined technology stack</p>
          <h3 className="h-display mt-2 text-[22px] uppercase">What the combined project will use</h3>
          {brief.stack.length === 0 && <p className="mt-4 text-[13px] text-muted">No major stack signatures detected across the selected repos.</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            {brief.stack.slice(0, 32).map((item) => (
              <span key={item.name} className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-paper/70 px-3 py-1.5 text-[12.5px] font-bold text-ink dark:bg-white/[0.05]" title={item.sources.join(", ")}>
                {item.name}
                {item.version && <span className="font-mono text-[10.5px] font-semibold text-muted">{item.version}</span>}
                <span className="text-[9.5px] font-extrabold uppercase tracking-[0.1em] text-muted/70">{item.sources.length} repo{item.sources.length === 1 ? "" : "s"}</span>
              </span>
            ))}
          </div>
        </section>

        <section className="card p-7">
          <p className="eyebrow">License verdict</p>
          <h3 className="h-display mt-2 text-[22px] uppercase">What we may redistribute</h3>
          <p className="mt-3 rounded-xl border border-crimson/25 bg-crimson-soft/50 p-4 text-[13px] font-bold leading-[1.7] text-ink-soft">{brief.licenseVerdict}</p>
          <ul className="mt-4 space-y-2">
            {brief.licenses.map((l) => (
              <li key={l.repo} className="flex items-center justify-between gap-3 border-b border-line pb-2 text-[12.5px]">
                <span className="font-bold text-ink">{l.repo}</span>
                <span className="text-right text-muted"><span className="font-extrabold text-crimson">{l.license}</span> · {l.verdict}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {brief.costs.length > 0 && (
        <section className="card p-7">
          <p className="eyebrow">Combined hidden-cost findings</p>
          <h3 className="h-display mt-2 text-[22px] uppercase">What the combined project must pay for</h3>
          <ul className="mt-4 grid gap-3 md:grid-cols-2">
            {brief.costs.slice(0, 8).map((c) => (
              <li key={c.id} className="rounded-xl border border-line bg-paper/55 p-4 dark:bg-white/[0.03]">
                <p className="flex items-center justify-between gap-2 text-[13px] font-extrabold text-ink">
                  <span>{c.title}</span>
                  <span className={cn("rounded-full px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-[0.1em]", c.severity === "critical" ? "bg-crimson text-white" : c.severity === "warning" ? "bg-ochre/20 text-[#9a5a1f] dark:text-[#e0a463]" : "bg-surface-2 text-muted")}>{c.severity}</span>
                </p>
                <p className="mt-1 text-[11px] font-bold text-muted">via {c.sources.join(" · ")}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/* ------------------------------------------------------------ USE CASES */

function UseCasesTab({ brief }: { brief: WorkstationBrief }) {
  return (
    <div className="space-y-7">
      <section className="relative overflow-hidden rounded-[22px] border border-crimson/25 bg-gradient-to-br from-crimson-soft via-surface to-surface p-7 sm:p-9">
        <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-crimson/10 blur-3xl" />
        <p className="eyebrow">Combined use cases · merged from {brief.identity.counts.repos} repos</p>
        <h2 className="h-display mt-2 max-w-3xl text-[34px] uppercase">What the merged project <span className="serif-accent normal-case text-crimson">can actually do</span></h2>
        <p className="mt-3 max-w-2xl text-[14px] leading-[1.75] text-ink-soft">{brief.identity.purpose}</p>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        {brief.useCases.map((u, i) => (
          <article key={`${u.title}-${i}`} className="card flex flex-col p-6 transition hover:border-crimson/35 hover:shadow-[var(--shadow-lift)]">
            <div className="flex items-start gap-3.5">
              <span className="font-display text-[32px] font-bold leading-none text-crimson/80">{String(i + 1).padStart(2, "0")}</span>
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-[19px] font-bold uppercase leading-[1.18] text-ink">{u.title}</h3>
                <p className="mt-1.5 text-[12px] leading-[1.7] text-ink-soft">{u.description}</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5 border-t border-line pt-3.5">
              {u.sources.map((s) => <span key={s} className="chip !text-[10px]">★ {s}</span>)}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ CODE MAP */

function CodeMapTab({ brief }: { brief: WorkstationBrief }) {
  return (
    <div className="space-y-7">
      <section className="overflow-hidden rounded-[22px] border border-line bg-surface">
        <div className="flex items-center justify-between border-b border-line bg-slate-brand px-7 py-5 text-paper">
          <div>
            <p className="text-[10.5px] font-extrabold uppercase tracking-[0.22em] text-paper/60">Combined architecture</p>
            <p className="mt-1.5 font-display text-[26px] font-bold uppercase">{brief.identity.stackSummary}</p>
          </div>
        </div>
        <ul className="divide-y divide-line">
          {brief.identity.architecture.map((a, i) => (
            <li key={i} className="flex gap-4 px-7 py-4 text-[14px] leading-[1.7] text-ink-soft">
              <span className="font-display text-[22px] font-bold text-crimson">{String(i + 1).padStart(2, "0")}</span>
              {a}
            </li>
          ))}
        </ul>
      </section>

      <section className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-line bg-surface-2/50 px-7 py-4">
          <div>
            <p className="eyebrow">Code map · what comes from where</p>
            <h3 className="h-display mt-1 text-[24px] uppercase">Directory &amp; module map</h3>
          </div>
          <span className="chip-crimson">{brief.codeMap.length} entries</span>
        </div>
        <div className="code-scroll max-h-[62vh] overflow-auto">
          <table className="w-full text-[13px]">
            <thead className="sticky top-0 z-10 bg-surface-2 text-left">
              <tr><th className="px-5 py-3 text-[10.5px] font-extrabold uppercase tracking-[0.16em] text-muted">Repository</th><th className="px-3 py-3 text-[10.5px] font-extrabold uppercase tracking-[0.16em] text-muted">Path</th><th className="px-3 py-3 text-[10.5px] font-extrabold uppercase tracking-[0.16em] text-muted">Role</th><th className="px-3 py-3 text-[10.5px] font-extrabold uppercase tracking-[0.16em] text-muted">Action</th><th className="px-5 py-3 text-right text-[10.5px] font-extrabold uppercase tracking-[0.16em] text-muted">Files</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {brief.codeMap.map((row, i) => (
                <tr key={`${row.repo}-${row.path}-${i}`} className="hover:bg-crimson-soft/40">
                  <td className="px-5 py-3 align-top font-bold text-ink">{row.repo}</td>
                  <td className="px-3 py-3 align-top font-mono text-[12px] text-ink-soft">{row.path}</td>
                  <td className="px-3 py-3 align-top text-muted">{row.role}</td>
                  <td className="px-3 py-3 align-top"><span className={cn("rounded-full border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.1em]", row.action === "Adopt as-is" ? "border-green-700/30 bg-green-700/10 text-green-800 dark:text-green-300" : row.action === "Reconcile" ? "border-ochre/40 bg-ochre/10 text-[#9a5a1f] dark:text-[#e0a463]" : row.action === "Adapt / integrate" ? "border-crimson/30 bg-crimson-soft text-crimson" : "border-line bg-surface text-muted")}>{row.action}</span></td>
                  <td className="px-5 py-3 align-top text-right font-bold text-muted">{row.files}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card p-7">
        <p className="eyebrow">How we combine it — ordered plan</p>
        <ol className="mt-5 space-y-5">
          {brief.plan.map((step) => (
            <li key={step.step} className="flex gap-4">
              <span className="font-display text-[38px] font-bold leading-none text-crimson/75">{String(step.step).padStart(2, "0")}</span>
              <div>
                <p className="font-display text-[17px] font-bold uppercase leading-snug text-ink">{step.title}</p>
                <p className="mt-1 text-[13px] leading-[1.7] text-ink-soft">{step.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------ LOG */

function LogTab({
  entries,
  onDelete,
  onAdd,
}: {
  entries: WorkstationEntry[];
  onDelete: (id: string) => void;
  onAdd: (payload: { kind: "note" | "image"; body?: string; caption?: string; imageDataUrl?: string; author: string }) => void;
}) {
  const [author, setAuthor] = useState("MerQato team");
  const [body, setBody] = useState("");
  const [caption, setCaption] = useState("");
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [mode, setMode] = useState<"note" | "image">("note");
  const fileRef = useRef<HTMLInputElement>(null);

  function pickImage(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return;
    if (file.size > 1_800_000) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      setImagePreview(dataUrl);
      
    };
    reader.readAsDataURL(file);
  }

  function submit() {
    if (mode === "image") {
      if (!imagePreview) return;
      onAdd({ kind: "image", imageDataUrl: imagePreview, caption: caption || `Updated ${new Date().toLocaleDateString("en-US")}`, author: author.trim() || "MerQato team" });
      setImagePreview(null);
      setCaption("");
      setMode("note");
    } else {
      if (!body.trim()) return;
      onAdd({ kind: "note", body: body.trim(), author: author.trim() || "MerQato team" });
      setBody("");
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
      {/* Form */}
      <section className="card h-fit p-7">
        <p className="eyebrow">Keep us updated</p>
        <h3 className="h-display mt-1.5 text-[26px] uppercase">Log what we did</h3>
        <p className="mt-2 text-[13px] leading-relaxed text-muted">Record progress, decisions and images of what you're shipping. Anyone in the team reads it from this header.</p>

        <div className="mt-6 flex overflow-hidden rounded-xl border border-line-strong">
          <button type="button" onClick={() => setMode("note")} className={cn("flex-1 px-4 py-2.5 text-[12.5px] font-extrabold uppercase tracking-[0.1em] transition", mode === "note" ? "bg-crimson text-white" : "text-muted hover:text-crimson")}>Note</button>
          <button type="button" onClick={() => setMode("image")} className={cn("flex-1 px-4 py-2.5 text-[12.5px] font-extrabold uppercase tracking-[0.1em] transition", mode === "image" ? "bg-crimson text-white" : "text-muted hover:text-crimson")}>Image</button>
        </div>

        <div className="mt-4 space-y-3">
          <input className="input !py-2.5 text-[13px]" value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Your name / team" aria-label="Author" />
          {mode === "note" ? (
            <textarea className="input min-h-[160px] resize-y leading-[1.7]" value={body} onChange={(e) => setBody(e.target.value)} placeholder={`What did we do today? e.g. Mapped the combined stack — merged gitingest/Decepticon layouts into one package; moved license attribution into NOTICE.` } />
          ) : (
            <div className="space-y-3">
              <button type="button" onClick={() => fileRef.current?.click()} className="btn-ghost w-full justify-center !py-3">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></svg>
                {imagePreview ? "Change image" : "Upload an image"}
              </button>
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => pickImage(e.target.files?.[0])} />
              {imagePreview && (
                <img src={imagePreview} alt="Preview" className="max-h-60 w-full rounded-xl border border-line object-cover" />
              )}
              <input className="input !py-2.5 text-[13px]" value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Caption / what this shows" aria-label="Caption" />
            </div>
          )}
          <button type="button" onClick={submit} disabled={mode === "image" ? !imagePreview : !body.trim()} className="btn-primary w-full justify-center">
            Log update
          </button>
        </div>
      </section>

      {/* Timeline */}
      <section className="space-y-3">
        {entries.length === 0 ? (
          <div className="rounded-[22px] border-2 border-dashed border-line-strong bg-surface/70 p-10 text-center">
            <p className="font-display text-[18px] font-bold uppercase text-muted">The update log is empty</p>
            <p className="mt-2 text-[12.5px] text-muted">Log your first note or image to keep the team updated.</p>
          </div>
        ) : (
          entries.map((e) => (
            <article key={e.id} className="card relative p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.18em] text-muted">
                  {e.kind === "image" ? (
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-brand text-paper"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></svg></span>
                  ) : (
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-crimson-soft text-crimson"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" /></svg></span>
                  )}
                  {e.author} · {formatDate(e.createdAt)}
                </span>
                <button type="button" onClick={() => onDelete(e.id)} className="btn-subtle !px-2 !py-1 text-[11px] text-crimson hover:!bg-crimson-soft" aria-label="Delete entry">Delete</button>
              </div>
              {e.kind === "image" && e.imageDataUrl && <img src={e.imageDataUrl} alt={e.caption ?? "Log image"} className="mt-3 max-h-80 w-full rounded-xl border border-line object-cover" />}
              {e.caption && <p className="mt-3 text-[13px] font-bold text-ink">{e.caption}</p>}
              {e.body && <p className="mt-2 whitespace-pre-wrap text-[14px] leading-[1.75] text-ink-soft">{e.body}</p>}
            </article>
          ))
        )}
      </section>
    </div>
  );
}

/* ------------------------------------------------------------ OUTPUT */

function OutputTab({ workstationId, workstationName }: { workstationId: string; workstationName: string }) {
  const mdUrl = `/api/workstations/${workstationId}/output?format=markdown`;
  const htmlUrl = `/api/workstations/${workstationId}/output?format=html`;
  return (
    <div className="space-y-6">
      <section className="card p-7">
        <p className="eyebrow">The output — what we deliver</p>
        <h2 className="h-display mt-2 text-[30px] uppercase">Merged project brief</h2>
        <p className="mt-2 max-w-2xl text-[14px] leading-[1.75] text-ink-soft">
          The workstation produces a full brief across the combined repos: identity, stack, use cases — with attribution,
          the code map with adoption actions, license/cost verdicts, the ordered combination plan and the log of updates.
          Download it for partners, or print / save as PDF.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a href={mdUrl} download className="btn-primary !py-3">Download Markdown</a>
          <a href={htmlUrl} download className="btn-ghost !py-3">Download HTML</a>
          <a href={htmlUrl} target="_blank" rel="noopener noreferrer" className="btn-ghost !py-3">Open / print</a>
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-surface-2/40 p-2">
        <iframe title="Merged project brief preview" src={htmlUrl} className="h-[82vh] w-full rounded-xl bg-white" />
      </section>
      <p className="text-center text-[12px] font-bold text-muted">Preview uses the same content as the downloaded HTML — designed to download and print cleanly.</p>
    </div>
  );
}

/* ------------------------------------------------------------ helpers */

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col justify-center gap-1 bg-surface p-5 text-center">
      <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-muted">{label}</p>
      <p className="font-display text-[28px] font-bold leading-none text-crimson">{value}</p>
    </div>
  );
}

