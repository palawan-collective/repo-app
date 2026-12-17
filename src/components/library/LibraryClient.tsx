"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { LibraryRow } from "@/lib/server-data";
import { RepoCard } from "@/components/RepoCard";
import { cn } from "@/lib/format";

type SortKey = "saved" | "stars" | "updated" | "name";

function uniq(values: Array<string | null | undefined>): string[] {
  return [...new Set(values.filter((v): v is string => Boolean(v && v.trim())))] .sort((a, b) => a.localeCompare(b));
}

export function LibraryClient({ rows }: { rows: LibraryRow[] }) {
  const [q, setQ] = useState("");
  const [collection, setCollection] = useState("all");
  const [category, setCategory] = useState("all");
  const [language, setLanguage] = useState("all");
  const [licenseKind, setLicenseKind] = useState("all");
  const [sort, setSort] = useState<SortKey>("saved");
  const [view, setView] = useState<"grid" | "list">("grid");

  const collections = useMemo(() => uniq(rows.map((r) => r.entry.collection)), [rows]);
  const categories = useMemo(() => uniq(rows.map((r) => r.entry.category)), [rows]);
  const languages = useMemo(
    () => uniq(rows.flatMap((r) => (r.scan.languages ?? []).map((l) => l.name))),
    [rows],
  );

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    let list = rows.filter(({ scan, entry }) => {
      if (collection !== "all" && entry.collection !== collection) return false;
      if (category !== "all" && entry.category !== category) return false;
      if (language !== "all" && !(scan.languages ?? []).some((l) => l.name === language)) return false;
      if (licenseKind !== "all") {
        const cat = scan.analysis?.license.category ?? "unknown";
        if (licenseKind === "permissive" && cat !== "permissive" && cat !== "public-domain") return false;
        if (licenseKind === "copyleft" && !cat.includes("copyleft")) return false;
        if (licenseKind === "source-available" && cat !== "source-available") return false;
        if (licenseKind === "unverified" && cat !== "unknown" && cat !== "proprietary") return false;
      }
      if (query) {
        const hay = [
          scan.fullName,
          scan.owner,
          scan.repo,
          scan.description,
          scan.primaryLanguage,
          scan.licenseName,
          scan.licenseSpdxId,
          entry.collection,
          entry.category,
          entry.ourConcept,
          entry.opportunities,
          ...(scan.topics ?? []),
          ...(entry.tags ?? []),
          ...(scan.languages ?? []).map((l) => l.name),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    list = [...list].sort((a, b) => {
      if (sort === "stars") return (b.scan.stars ?? 0) - (a.scan.stars ?? 0);
      if (sort === "updated") return new Date(b.scan.lastPushedAt ?? b.scan.updatedAt).getTime() - new Date(a.scan.lastPushedAt ?? a.scan.updatedAt).getTime();
      if (sort === "name") return (a.scan.fullName ?? "").localeCompare(b.scan.fullName ?? "");
      return new Date(b.entry.updatedAt).getTime() - new Date(a.entry.updatedAt).getTime();
    });
    return list;
  }, [rows, q, collection, category, language, licenseKind, sort]);

  const activeFilterCount = [collection !== "all", category !== "all", language !== "all", licenseKind !== "all", q.trim() !== ""].filter(Boolean).length;
  const reset = () => {
    setQ("");
    setCollection("all");
    setCategory("all");
    setLanguage("all");
    setLicenseKind("all");
  };

  if (rows.length === 0) {
    return (
      <div className="mt-12 flex flex-col items-center rounded-[24px] border-2 border-dashed border-line-strong bg-surface/60 px-6 py-20 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-crimson-soft text-crimson">
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
          </svg>
        </span>
        <h2 className="h-display mt-6 text-[30px] uppercase">Your library is empty</h2>
        <p className="mt-3 max-w-md text-[14.5px] leading-relaxed text-muted">
          Scan a public GitHub repository and press <strong className="text-ink">Save to library</strong> to start
          building the team's research shelf — complete with collections, tags, license notes and rebranding workspace.
        </p>
        <Link href="/" className="btn-primary mt-7">Scan your first repository</Link>
      </div>
    );
  }

  return (
    <div className="mt-9">
      {/* Filter toolbar */}
      <div className="card-flat sticky top-[68px] z-30 mb-7 space-y-3 bg-paper/90 p-4 backdrop-blur-md dark:bg-[#14161a]/90">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted">
              <circle cx="11" cy="11" r="7" />
              <path d="m21 21-4.3-4.3" strokeLinecap="round" />
            </svg>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search names, descriptions, tags, languages, notes…"
              className="input !pl-10"
              aria-label="Search library"
            />
          </div>
          <div className="flex items-center gap-2">
            <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="input !w-auto !py-2.5 text-[13px] font-bold" aria-label="Sort libraries">
              <option value="saved">Recently saved</option>
              <option value="stars">Most stars</option>
              <option value="updated">Recently updated</option>
              <option value="name">Name A–Z</option>
            </select>
            <div className="hidden overflow-hidden rounded-xl border border-line-strong sm:flex">
              {(["grid", "list"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setView(v)}
                  aria-label={`${v} view`}
                  className={cn("flex h-[42px] w-[44px] items-center justify-center transition", view === v ? "bg-crimson text-white" : "bg-surface text-muted hover:text-crimson")}
                >
                  {v === "grid" ? (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1"><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>
                  ) : (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></svg>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <FilterSelect label="Collection" value={collection} onChange={setCollection} options={collections} allLabel="All collections" />
          <FilterSelect label="Category" value={category} onChange={setCategory} options={categories} allLabel="All categories" />
          <FilterSelect label="Language" value={language} onChange={setLanguage} options={languages} allLabel="All languages" />
          <select value={licenseKind} onChange={(e) => setLicenseKind(e.target.value)} className="input !w-auto !py-2 text-[12.5px] font-bold" aria-label="License type filter">
            <option value="all">All licenses</option>
            <option value="permissive">Permissive (MIT/Apache/BSD)</option>
            <option value="copyleft">Copyleft (GPL/AGPL/MPL)</option>
            <option value="source-available">Source-available (BSL/Elastic/SSPL)</option>
            <option value="unverified">No / unknown license</option>
          </select>
          {activeFilterCount > 0 && (
            <button type="button" onClick={reset} className="btn-subtle !text-crimson">
              Clear {activeFilterCount} filter{activeFilterCount > 1 ? "s" : ""}
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          )}
          <span className="ml-auto text-[12px] font-bold text-muted">{filtered.length} of {rows.length} saved</span>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface px-6 py-16 text-center">
          <p className="font-display text-[24px] font-bold uppercase">No matches in the library</p>
          <p className="mx-auto mt-2 max-w-sm text-[13.5px] text-muted">Try a broader search or clear the active filters.</p>
          <button type="button" onClick={reset} className="btn-ghost mt-6">Reset filters</button>
        </div>
      ) : view === "grid" ? (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map(({ scan, entry }) => (
            <RepoCard key={scan.id} scan={scan} entry={entry} />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(({ scan, entry }) => (
            <Link key={scan.id} href={`/repos/${scan.id}`} className="card flex flex-col gap-3 p-5 transition hover:border-crimson/40 sm:flex-row sm:items-center sm:gap-6">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-[21px] font-bold text-ink">{scan.fullName}</h3>
                  {scan.licenseSpdxId && <span className="chip-crimson !text-[10px]">{scan.licenseSpdxId}</span>}
                  {entry.category && <span className="chip !text-[10px]">{entry.category}</span>}
                </div>
                <p className="mt-1 line-clamp-1 text-[13px] text-ink-soft">{scan.description}</p>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] font-bold text-muted">
                  <span>★ {scan.stars.toLocaleString()}</span>
                  <span>{(scan.languages ?? []).slice(0, 3).map((l) => l.name).join(" · ") || scan.primaryLanguage || "Mixed"}</span>
                  {entry.collection && <span>🗂 {entry.collection}</span>}
                  {entry.tags?.slice(0, 4).map((t) => <span key={t}>#{t}</span>)}
                </div>
              </div>
              <span className="btn-ghost pointer-events-none shrink-0 !py-2 text-[12.5px]">Open report →</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function FilterSelect({ label, value, onChange, options, allLabel }: { label: string; value: string; onChange: (v: string) => void; options: string[]; allLabel: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className="input !w-auto !py-2 text-[12.5px] font-bold" aria-label={label}>
      <option value="all">{allLabel}</option>
      {options.map((o) => (
        <option key={o} value={o}>{o}</option>
      ))}
    </select>
  );
}
