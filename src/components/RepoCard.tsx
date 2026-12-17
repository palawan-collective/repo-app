"use client";

import Image from "next/image";
import Link from "next/link";
import type { LibraryEntry, Scan } from "@/db/schema";
import { formatBytes, formatCompact, formatDate, timeAgo } from "@/lib/format";

function LanguageBar({ scan }: { scan: Scan }) {
  const langs = scan.languages ?? [];
  if (!langs.length) return null;
  const palette = ["#B60212", "#CD7C32", "#24292F", "#8a8f98", "#D9B78F", "#7a1f2b", "#4b5563", "#b45309"];
  return (
    <div>
      <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
        {langs.slice(0, 8).map((l, i) => (
          <span key={l.name} style={{ width: `${Math.max(l.percent, 2)}%`, background: palette[i % palette.length] }} title={`${l.name} ${l.percent}%`} />
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
        {langs.slice(0, 4).map((l, i) => (
          <span key={l.name} className="inline-flex items-center gap-1.5 text-[11.5px] font-bold text-muted">
            <span className="h-2 w-2 rounded-full" style={{ background: palette[i % palette.length] }} />
            {l.name}
            <span className="font-semibold text-muted/70">{l.percent}%</span>
          </span>
        ))}
        {langs.length > 4 && <span className="text-[11.5px] font-bold text-muted/70">+{langs.length - 4} more</span>}
      </div>
    </div>
  );
}

export function RepoCard({ scan, entry }: { scan: Scan; entry?: LibraryEntry | null }) {
  const href = `/repos/${scan.id}`;
  return (
    <article className="card group relative flex h-full flex-col gap-3.5 p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-crimson/40 hover:shadow-[var(--shadow-lift)]">
      <Link href={href} className="absolute inset-0 z-0 rounded-2xl" aria-label={`Open report for ${scan.fullName ?? scan.url}`} />

      <div className="relative z-10 flex items-start gap-3">
        {scan.avatarUrl ? (
          <Image src={scan.avatarUrl} alt="" width={42} height={42} className="h-10 w-10 shrink-0 rounded-xl border border-line bg-surface-2 object-cover" unoptimized />
        ) : (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-brand font-display text-lg font-bold text-paper">
            {scan.owner.slice(0, 1).toUpperCase()}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h3 className="truncate font-display text-[19px] font-bold leading-tight text-ink transition-colors group-hover:text-crimson">
              {scan.repo}
            </h3>
            <a
              href={scan.githubUrl ?? scan.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="shrink-0 rounded p-0.5 text-muted transition hover:text-crimson"
              aria-label={`Open ${scan.fullName ?? scan.url} on GitHub`}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 3h6v6M10 14 21 3M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5" />
              </svg>
            </a>
          </div>
          <p className="truncate text-[12px] font-bold text-muted">{scan.owner}</p>
        </div>
        <span className="chip shrink-0 !text-[11px]" title="GitHub stars">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="#CD7C32" stroke="#CD7C32" strokeWidth="1.4" strokeLinejoin="round">
            <path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1L12 2Z" />
          </svg>
          {formatCompact(scan.stars)}
        </span>
      </div>

      <p className="relative z-10 line-clamp-2 min-h-[2.6em] text-[13px] leading-[1.55] text-ink-soft">
        {scan.description ?? "No repository description provided."}
      </p>

      <LanguageBar scan={scan} />

      <div className="relative z-10 mt-auto flex flex-wrap items-center gap-1.5 pt-1">
        {scan.licenseSpdxId || scan.licenseName ? (
          <span className="chip-crimson">{scan.licenseSpdxId ?? scan.licenseName}</span>
        ) : (
          <span className="chip !text-[10.5px] text-muted">No license</span>
        )}
        {entry?.category && <span className="chip !border-ochre/40 !bg-ochre/10 !text-ochre">{entry.category}</span>}
        {entry?.collection && <span className="chip !text-[10.5px]">{entry.collection}</span>}
        {entry?.tags?.slice(0, 2).map((t) => (
          <span key={t} className="chip !text-[10.5px]">#{t}</span>
        ))}
      </div>

      <div className="relative z-10 flex items-center justify-between border-t border-line pt-3 text-[11px] font-bold text-muted">
        <span title={formatDate(scan.lastPushedAt ?? scan.scannedAt)}>
          Updated {timeAgo(scan.lastPushedAt ?? scan.ghUpdatedAt ?? scan.scannedAt)}
        </span>
        <span className="inline-flex items-center gap-1">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 8v13H3V8M1 3h22v5H1zM10 12h4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {formatBytes(scan.downloadBytes ?? (scan.githubSizeKb ? scan.githubSizeKb * 1024 : null))}
        </span>
      </div>
    </article>
  );
}
