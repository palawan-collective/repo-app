import type { ReactNode } from "react";
import type { Scan } from "@/db/schema";
import type { EvidenceRef } from "@/lib/types";
import { cn } from "@/lib/format";

// Shared presentation primitives for report panels.

export function blobHref(scan: Pick<Scan, "owner" | "repo" | "defaultBranch">, path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  return `https://github.com/${scan.owner}/${scan.repo}/blob/${scan.defaultBranch ?? "HEAD"}/${path.replace(/^\//, "")}`;
}

export function EvidenceLinks({ refs, scan, className }: { refs: EvidenceRef[]; scan: Pick<Scan, "owner" | "repo" | "defaultBranch">; className?: string }) {
  if (!refs.length) return null;
  return (
    <div className={cn("flex flex-wrap gap-1.5", className)}>
      {refs.slice(0, 3).map((ref, i) => (
        <a
          key={`${ref.path}-${i}`}
          href={ref.url ?? blobHref(scan, ref.path)}
          target="_blank"
          rel="noopener noreferrer"
          title={ref.excerpt ? `${ref.path} — ${ref.excerpt}` : ref.path}
          className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-line bg-paper/70 px-2 py-1 text-[10.5px] font-bold text-muted transition hover:border-crimson/40 hover:text-crimson dark:bg-white/5"
        >
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="shrink-0">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
            <path d="M14 2v6h6" />
          </svg>
          <span className="truncate font-mono">{ref.path}</span>
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" className="shrink-0 opacity-60"><path d="M7 17 17 7M9 7h8v8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </a>
      ))}
    </div>
  );
}

export function PanelHeader({ eyebrow, title, intro, right }: { eyebrow: string; title: ReactNode; intro?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-col gap-4 border-b border-line pb-6 lg:flex-row lg:items-end lg:justify-between">
      <div className="max-w-3xl">
        <p className="eyebrow">{eyebrow}</p>
        <h2 className="h-display mt-2.5 text-[30px] uppercase sm:text-[38px]">{title}</h2>
        {intro && <div className="mt-3 text-[14.5px] leading-[1.75] text-ink-soft">{intro}</div>}
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  );
}

export function ScoreMeter({ value, label, tone = "crimson", hint }: { value: number; label?: string; tone?: "crimson" | "ochre" | "slate" | "green"; hint?: string }) {
  const color = tone === "ochre" ? "var(--color-ochre)" : tone === "green" ? "#4d7c4f" : tone === "slate" ? "var(--color-slate-brand)" : "var(--crimson)";
  return (
    <div>
      {label && (
        <div className="mb-1.5 flex items-baseline justify-between gap-3">
          <span className="text-[11.5px] font-extrabold uppercase tracking-[0.14em] text-muted">{label}</span>
          <span className="font-display text-[18px] font-bold" style={{ color }}>{value}<span className="text-[12px] text-muted">/100</span></span>
        </div>
      )}
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-2">
        <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.max(2, Math.min(100, value))}%`, background: color }} />
      </div>
      {hint && <p className="mt-1.5 text-[11.5px] font-semibold leading-snug text-muted">{hint}</p>}
    </div>
  );
}

export function Tag({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "crimson" | "ochre" | "green" | "slate" }) {
  const styles: Record<string, string> = {
    neutral: "border-line bg-surface text-ink-soft",
    crimson: "border-crimson/30 bg-crimson-soft text-crimson",
    ochre: "border-ochre/40 bg-ochre/10 text-[#9a5a1f] dark:text-[#e0a463]",
    green: "border-green-700/30 bg-green-700/10 text-green-800 dark:text-green-300",
    slate: "border-slate-brand/30 bg-slate-brand/10 text-slate-brand dark:text-paper/85",
  };
  return <span className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10.5px] font-extrabold uppercase tracking-[0.08em]", styles[tone])}>{children}</span>;
}

export function ExternalButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="btn-ghost !py-2 text-[12.5px]">
      {children}
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M9 7h8v8" /></svg>
    </a>
  );
}
