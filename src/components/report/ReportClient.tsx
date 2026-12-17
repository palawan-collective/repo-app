"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { LibraryEntry, Scan } from "@/db/schema";
import type { AnalysisResult, BrandingData } from "@/lib/types";
import { cn, formatBytes, formatDate, formatNumber, timeAgo } from "@/lib/format";
import { useToast } from "@/components/Toast";
import { UseCasesPanel } from "./UseCasesPanel";
import { CodeTree } from "./CodeTree";
import { CostsPanel, LicensePanel, WhiteLabelPanel } from "./LicensePanels";
import { WorkspacePanel, type LibraryPatch } from "./WorkspacePanel";
import { LanguagesStack } from "./LanguagesStack";
import { ExternalButton } from "./ui";

type Tab = "usecases" | "overview" | "tree" | "license" | "costs" | "whitelabel" | "workspace";

const TABS: Array<{ id: Tab; label: string; core?: boolean; icon: React.ReactNode }> = [
  { id: "usecases", label: "Use Cases", core: true, icon: <path d="M12 2 15 8.5 22 9.3l-5 4.7 1.3 7L12 17.8 5.7 21l1.3-7L2 9.3 9 8.5 12 2Z" /> },
  { id: "overview", label: "Languages & Stack", icon: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" /><path d="M14 2v6h6M9 13h6M9 17h4" /></> },
  { id: "tree", label: "Code Tree", icon: <><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" /></> },
  { id: "license", label: "License", icon: <><path d="M12 3v18M7 21h10M5 7h14l-2.5 6a4.5 4.5 0 0 1-9 0Z" /></> },
  { id: "costs", label: "Costs", icon: <><circle cx="12" cy="12" r="9" /><path d="M12 7v10M15 9.5c-.7-1-1.7-1.5-3-1.5-1.7 0-3 .9-3 2.2 0 2.8 6 1.4 6 4.2 0 1.3-1.3 2.2-3 2.2-1.3 0-2.3-.5-3-1.5" /></> },
  { id: "whitelabel", label: "White-label", icon: <><path d="M12 2 4 5v6c0 5 3.4 9.3 8 11 4.6-1.7 8-6 8-11V5l-8-3Z" /><path d="m9 12 2 2 4-4" /></> },
  { id: "workspace", label: "Our Workspace", icon: <><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" /></> },
];

const TAB_IDS: Tab[] = ["usecases", "overview", "tree", "license", "costs", "whitelabel", "workspace"];

export function ReportClient({ scan, entry: initialEntry, branding, initialTab }: { scan: Scan; entry: LibraryEntry | null; branding: BrandingData; initialTab?: string }) {
  const router = useRouter();
  const { notify } = useToast();
  const [tab, setTab] = useState<Tab>(initialTab && (TAB_IDS as string[]).includes(initialTab) ? (initialTab as Tab) : "usecases");
  const [analysis, setAnalysis] = useState<AnalysisResult>(scan.analysis as AnalysisResult);
  const [entry, setEntry] = useState<LibraryEntry | null>(initialEntry);
  const [saving, setSaving] = useState(false);
  const [agentBusy, setAgentBusy] = useState(false);
  const [rescanning, setRescanning] = useState(false);

  async function saveLibrary(patch: LibraryPatch): Promise<LibraryEntry | null> {
    setSaving(true);
    try {
      const res = await fetch(`/api/library/${scan.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save the library entry.");
      setEntry(data.entry as LibraryEntry);
      return data.entry as LibraryEntry;
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not save.", "error");
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function quickSave() {
    if (entry) {
      setTab("workspace");
      return;
    }
    const saved = await saveLibrary({ collection: "MerQato Pipeline", teamShared: true, tags: analysis.keywords.slice(0, 4) });
    if (saved) {
      notify("Saved to the team library. Add branding & development notes in Our Workspace.");
      setTab("workspace");
    }
  }

  async function share() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      notify("Report link copied — share it with the MerQato team.");
    } catch {
      notify(window.location.href, "info");
    }
  }

  async function runAgent() {
    setAgentBusy(true);
    try {
      const res = await fetch(`/api/scans/${scan.id}/analyze`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === "no_key" || data.code === "no_model") {
          notify(data.error || "Configure the optional agent provider first.", "info");
          router.push("/settings");
          return;
        }
        throw new Error(data.error || "Agent enrichment failed.");
      }
      setAnalysis(data.analysis as AnalysisResult);
      notify(`Report enhanced with ${data.model}.`);
      router.refresh();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Agent enrichment failed.", "error");
    } finally {
      setAgentBusy(false);
    }
  }

  async function rescan() {
    setRescanning(true);
    try {
      const res = await fetch("/api/scans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: scan.url, force: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Rescan could not start.");
      router.refresh();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Rescan failed.", "error");
      setRescanning(false);
    }
  }

  const domains = scan.domains ?? [];

  return (
    <div>
      {/* ------------------------------------------------ REPORT HEADER */}
      <section className="border-b border-line bg-paper-deep/45">
        <div className="wrap py-9 lg:py-12">
          <nav className="flex flex-wrap items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-[0.14em] text-muted" aria-label="Breadcrumb">
            <Link href="/library" className="transition hover:text-crimson">Library</Link>
            <span>/</span>
            <span className="text-ink-soft">{scan.owner}</span>
            <span>/</span>
            <span className="text-crimson">{scan.repo}</span>
          </nav>

          <div className="mt-5 flex flex-col gap-6 xl:flex-row xl:items-start xl:justify-between">
            <div className="min-w-0 max-w-3xl">
              <div className="flex items-start gap-4">
                {scan.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={scan.avatarUrl} alt="" width={58} height={58} className="h-[58px] w-[58px] shrink-0 rounded-2xl border border-line bg-surface object-cover" />
                ) : (
                  <span className="flex h-[58px] w-[58px] shrink-0 items-center justify-center rounded-2xl bg-slate-brand font-display text-2xl font-bold text-paper">{scan.owner.slice(0, 1).toUpperCase()}</span>
                )}
                <div className="min-w-0">
                  <h1 className="h-display break-words text-[34px] uppercase leading-[1.02] sm:text-[46px]">
                    {scan.repo}
                  </h1>
                  <a href={scan.githubUrl ?? scan.url} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-flex items-center gap-1.5 text-[14px] font-bold text-muted transition hover:text-crimson">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 .5A11.5 11.5 0 0 0 .5 12a11.5 11.5 0 0 0 7.86 10.92c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.34-1.29-1.7-1.29-1.7-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.2 1.77 1.2 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11 11 0 0 1 5.8 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.7 5.38-5.27 5.67.41.36.78 1.05.78 2.13v3.16c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12 11.5 11.5 0 0 0 12 .5Z" /></svg>
                    {scan.fullName ?? scan.url}
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M7 17 17 7M9 7h8v8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </a>
                </div>
              </div>
              {scan.description && <p className="mt-5 text-[16.5px] leading-[1.75] text-ink-soft">{scan.description}</p>}

              {domains.length > 0 && (
                <div className="mt-5 flex flex-wrap items-center gap-2">
                  {domains.slice(0, 7).map((d) => (
                    <a key={d.domain} href={d.url} target="_blank" rel="noopener noreferrer" className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11.5px] font-bold transition hover:-translate-y-px", d.kind === "official" ? "border-crimson/35 bg-crimson-soft text-crimson" : "border-line bg-surface text-ink-soft hover:border-crimson/40 hover:text-crimson")}>
                      {d.kind === "official" && <span className="h-1.5 w-1.5 rounded-full bg-crimson" />}
                      {d.domain}
                      <span className="text-[9px] font-extrabold uppercase tracking-[0.12em] opacity-60">{d.kind}</span>
                    </a>
                  ))}
                </div>
              )}
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              <button type="button" onClick={quickSave} disabled={saving} className={entry ? "btn-ghost !border-green-700/40 !text-green-800 dark:!text-green-300" : "btn-primary"}>
                {entry ? (
                  <><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg> Saved · edit workspace</>
                ) : saving ? "Saving…" : (
                  <><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2Z" /></svg> Save to library</>
                )}
              </button>
              <button type="button" onClick={share} className="btn-ghost !px-3.5" title="Copy team share link" aria-label="Copy share link">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" /></svg>
                Share
              </button>
              <button type="button" onClick={runAgent} disabled={agentBusy} className="btn-ghost !px-3.5" title="Optionally enhance with OpenRouter">
                {agentBusy ? (
                  <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="4" /><path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" /></svg>
                ) : (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" /></svg>
                )}
                {analysis.engine === "openrouter" ? "Re-run agent" : "Agent enhance"}
              </button>
              <button type="button" onClick={rescan} disabled={rescanning} className="btn-subtle !border !border-line-strong !px-3.5 !py-2.5" title="Re-scan latest repository state">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={rescanning ? "animate-spin" : ""}><path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6" /></svg>
                Rescan
              </button>
            </div>
          </div>

          {/* Fact strip */}
          <div className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-4">
            <Fact label="Stars" value={formatNumber(scan.stars)} sub={`${formatNumber(scan.forks)} forks · ${formatNumber(scan.openIssues)} issues`} icon={<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1L12 2Z" />} />
            <Fact label="Languages" value={String(scan.languages.length || (scan.primaryLanguage ? 1 : 0))} sub={scan.languages.slice(0, 3).map((l) => l.name).join(" · ") || scan.primaryLanguage || "Detecting…"} icon={<><path d="m8 6-6 6 6 6M16 6l6 6-6 6" /></>} />
            <Fact label="Download size" value={formatBytes(scan.downloadBytes ?? (scan.githubSizeKb ? scan.githubSizeKb * 1024 : null))} sub={scan.githubSizeKb ? `GitHub repo size ${formatBytes(scan.githubSizeKb * 1024, 0)}` : "Measured shallow clone"} icon={<><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" /></>} />
            <Fact label="Installed source" value={formatBytes(scan.installedBytes ?? scan.worktreeBytes)} sub={`${scan.fileCount} files in working tree`} icon={<><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" /></>} />
            <Fact label="Last updated" value={formatDate(scan.lastPushedAt ?? scan.ghUpdatedAt)} sub={timeAgo(scan.lastPushedAt ?? scan.ghUpdatedAt ?? scan.scannedAt)} icon={<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>} />
            <Fact label="License" value={scan.licenseSpdxId ?? scan.licenseName ?? "No license"} sub={`Detection confidence: ${analysis.license.confidence}`} icon={<><path d="M12 3v18M7 21h10M5 7h14l-2.5 6a4.5 4.5 0 0 1-9 0Z" /></>} />
            <Fact label="Last commit" value={scan.headCommitSha ? scan.headCommitSha.slice(0, 7) : "—"} sub={formatDate(scan.headCommitDate)} mono icon={<><circle cx="6" cy="6" r="2.5" /><circle cx="6" cy="18" r="2.5" /><circle cx="18" cy="8" r="2.5" /><path d="M6 8.5v7M18 10.5c0 4-5 3.5-9 5" /></>} />
            <Fact label="Gitingest" value={scan.gitingestVersion ? `v${scan.gitingestVersion}` : "Active"} sub={`${scan.dirCount} folders indexed`} icon={<><path d="M9 3H5a2 2 0 0 0-2 2v4m6-6h10a2 2 0 0 1 2 2v4M9 3v18m0 0h10a2 2 0 0 0 2-2V9M9 21H5a2 2 0 0 1-2-2V9m0 0h18" /></>} />
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------ TABS */}
      <div className="sticky top-[68px] z-40 border-b border-line bg-paper/92 backdrop-blur-md dark:bg-[#14161a]/92">
        <div className="wrap">
          <div role="tablist" aria-label="Report sections" className="code-scroll flex min-w-max gap-1 overflow-x-auto py-2.5">
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  "relative inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-[13.5px] font-extrabold transition-all",
                  tab === t.id ? "bg-crimson text-white shadow-[0_8px_20px_-10px_var(--crimson)]" : "text-ink-soft hover:bg-surface-2 hover:text-crimson",
                )}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{t.icon}</svg>
                {t.label}
                {t.core && <span className={cn("rounded-full px-1.5 py-0.5 text-[8.5px] font-extrabold uppercase tracking-[0.12em]", tab === t.id ? "bg-white/20 text-white" : "bg-crimson-soft text-crimson")}>Main</span>}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="wrap py-10 lg:py-14">
        <div key={tab} className="animate-fade-up">
          {tab === "usecases" && <UseCasesPanel analysis={analysis} scan={scan} />}
          {tab === "overview" && <OverviewTab scan={scan} analysis={analysis} />}
          {tab === "tree" && <CodeTree scan={scan} />}
          {tab === "license" && <LicensePanel license={analysis.license} scan={scan} />}
          {tab === "costs" && <CostsPanel costs={analysis.costs} scan={scan} />}
          {tab === "whitelabel" && <WhiteLabelPanel wl={analysis.whiteLabel} scan={scan} />}
          {tab === "workspace" && (
            <div className="space-y-6">
              <div className="card flex flex-col items-start justify-between gap-4 border-crimson/25 bg-gradient-to-r from-crimson-soft to-surface p-6 sm:flex-row sm:items-center">
                <div className="flex items-center gap-4">
                  {branding.logoDataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={branding.logoDataUrl} alt={branding.productName} className="h-12 w-12 rounded-xl border border-line object-cover" />
                  ) : (
                    <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-dashed border-line-strong text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted">No logo</span>
                  )}
                  <div>
                    <p className="text-[10.5px] font-extrabold uppercase tracking-[0.2em] text-muted">Studio brand workspace</p>
                    <p className="font-display text-[22px] font-bold uppercase leading-tight text-ink">{branding.productName} <span className="text-crimson">· {branding.domain}</span></p>
                  </div>
                </div>
                <Link href="/branding" className="btn-ghost">Edit Our Branding</Link>
              </div>
              <WorkspacePanel key={entry?.id ?? "new"} scan={scan} entry={entry} saving={saving} onSave={saveLibrary} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Fact({ label, value, sub, icon, mono }: { label: string; value: string; sub?: string; icon: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-start gap-3 bg-surface p-4 sm:p-5">
      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-crimson-soft text-crimson">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{icon}</svg>
      </span>
      <div className="min-w-0">
        <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-muted">{label}</p>
        <p className={cn("mt-0.5 truncate text-[17px] font-extrabold leading-tight text-ink", mono && "font-mono text-[15px]")} title={value}>{value}</p>
        {sub && <p className="mt-0.5 truncate text-[11px] font-bold text-muted" title={sub}>{sub}</p>}
      </div>
    </div>
  );
}

function OverviewTab({ scan, analysis }: { scan: Scan; analysis: AnalysisResult }) {
  const domains = scan.domains ?? [];
  const estimate = scan.dependencyEstimate;
  return (
    <div className="space-y-10">
      <LanguagesStack scan={scan} />

      <div className="grid gap-6 xl:grid-cols-[1.65fr_1fr]">
        <div className="space-y-6">
          <section className="card p-7 sm:p-9">
            <p className="eyebrow">Project overview</p>
            <h3 className="h-display mt-2 text-[26px] uppercase">What the repository contains</h3>
            <p className="mt-4 text-[15px] leading-[1.85] text-ink-soft">{analysis.whatItDoes}</p>
            <div className="mt-6 flex flex-wrap gap-2">
              {analysis.keywords.slice(0, 16).map((k) => <span key={k} className="chip">{k}</span>)}
            </div>
          </section>

          {scan.gitingestSummary && (
            <details className="card-flat group p-6">
              <summary className="flex cursor-pointer list-none items-center justify-between text-[12px] font-extrabold uppercase tracking-[0.2em] text-ink">
                Gitingest ingestion summary
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" className="transition group-open:rotate-180"><path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </summary>
              <pre className="code-scroll mt-4 max-h-72 overflow-auto whitespace-pre-wrap rounded-xl bg-paper-deep/70 p-4 font-mono text-[11.5px] leading-relaxed text-ink-soft dark:bg-black/25">{scan.gitingestSummary}</pre>
            </details>
          )}
        </div>

        <aside className="space-y-6">
          <section className="card p-6">
            <h3 className="text-[12px] font-extrabold uppercase tracking-[0.2em] text-ink">Size &amp; installation</h3>
            <dl className="mt-4 space-y-3 text-[13px]">
              <SizeRow k="Download / repository size" v={formatBytes(scan.downloadBytes ?? (scan.githubSizeKb ? scan.githubSizeKb * 1024 : null))} />
              <SizeRow k="Measured Git clone (.git)" v={formatBytes(scan.gitBytes)} />
              <SizeRow k="Installed source (working tree)" v={formatBytes(scan.worktreeBytes ?? scan.installedBytes)} />
              <SizeRow k="Files analyzed" v={String(scan.fileCount)} />
            </dl>
            {estimate && (
              <div className="mt-4 rounded-xl bg-ochre/10 p-3.5 text-[11.5px] font-semibold leading-[1.65] text-[#7c4a17] dark:text-[#e6bd8d]">
                <strong className="uppercase tracking-[0.12em]">{estimate.ecosystem}:</strong> {estimate.note}
              </div>
            )}
          </section>

          <section className="card p-6">
            <h3 className="text-[12px] font-extrabold uppercase tracking-[0.2em] text-ink">Important domains</h3>
            <ul className="mt-4 space-y-2.5">
              {domains.map((d) => (
                <li key={d.domain}>
                  <a href={d.url} target="_blank" rel="noopener noreferrer" className="group flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2.5 transition hover:border-crimson/40 hover:bg-crimson-soft/50">
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-extrabold text-ink group-hover:text-crimson">{d.domain}</span>
                      <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-muted">{d.kind} · {d.source}</span>
                    </span>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" className="shrink-0 text-muted group-hover:text-crimson"><path d="M7 17 17 7M9 7h8v8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </a>
                </li>
              ))}
              {domains.length === 0 && <li className="text-[12.5px] text-muted">No external domains discovered in metadata or README.</li>}
            </ul>
            <div className="mt-4"><ExternalButton href={scan.githubUrl ?? scan.url}>GitHub repository</ExternalButton></div>
          </section>
        </aside>
      </div>
    </div>
  );
}

function SizeRow({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-line pb-2.5 last:border-0 last:pb-0">
      <dt className="font-semibold text-muted">{k}</dt>
      <dd className="shrink-0 font-extrabold text-ink">{v}</dd>
    </div>
  );
}
