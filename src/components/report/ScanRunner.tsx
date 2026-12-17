"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Scan } from "@/db/schema";

const STAGE_HINTS = [
  "Connecting to GitHub and fetching repository metadata…",
  "Preparing the Gitingest Python engine…",
  "Cloning the public repository (no code is executed)…",
  "Building the real directory tree with Gitingest…",
  "Reading manifests, config and README evidence…",
  "Analyzing use cases, license, hidden costs and white-label potential…",
  "Saving the finished dossier…",
];

export function ScanRunner({ initialScan }: { initialScan: Scan }) {
  const router = useRouter();
  const [scan, setScan] = useState<Scan>(initialScan);
  const [retrying, setRetrying] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function poll() {
      try {
        const res = await fetch(`/api/scans/${initialScan.id}`, { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as { scan: Scan };
          if (cancelled) return;
          setScan(data.scan);
          if (data.scan.status === "ready" && data.scan.analysis) {
            router.refresh();
            return;
          }
          if (data.scan.status === "error") return; // stop polling, show retry
        }
      } catch {
        /* transient polling error */
      }
      timer.current = setTimeout(poll, 1600);
    }
    timer.current = setTimeout(poll, 900);
    return () => {
      cancelled = true;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [initialScan.id, router]);

  async function retry() {
    setRetrying(true);
    try {
      await fetch("/api/scans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: initialScan.url, force: true }),
      });
      router.refresh();
    } finally {
      setRetrying(false);
    }
  }

  const failed = scan.status === "error";
  const progress = Math.max(4, Math.min(96, scan.progress ?? 12));
  const stageText = scan.stage || STAGE_HINTS[Math.min(STAGE_HINTS.length - 1, Math.floor((progress / 100) * STAGE_HINTS.length))];

  return (
    <div className="wrap flex min-h-[70vh] items-center justify-center py-16">
      <div className="card w-full max-w-2xl p-8 sm:p-12">
        <div className="flex items-center gap-3">
          <span className={`flex h-11 w-11 items-center justify-center rounded-xl bg-crimson-soft text-crimson ${failed ? "" : "pulse-dot"}`} aria-hidden>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
          </span>
          <div>
            <p className="eyebrow">{failed ? "Scan needs attention" : "RepoIntel scan in progress"}</p>
            <h1 className="h-display mt-1 truncate text-[26px] uppercase sm:text-[32px]">{scan.fullName ?? scan.url}</h1>
          </div>
        </div>

        {!failed ? (
          <>
            <div className="mt-9">
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-2">
                <div
                  className="h-full rounded-full bg-crimson transition-[width] duration-700 ease-out"
                  style={{ width: `${progress}%`, backgroundImage: "linear-gradient(90deg, var(--crimson) 0%, #d84452 100%)" }}
                />
              </div>
              <div className="mt-3 flex items-center justify-between gap-4">
                <p className="text-[13.5px] font-bold text-ink-soft">{stageText}</p>
                <span className="shrink-0 font-display text-[18px] font-bold text-crimson">{progress}%</span>
              </div>
            </div>

            <ul className="mt-9 grid gap-2.5 sm:grid-cols-2">
              {["Public clone via Gitingest", "All detected languages", "Manifest & config evidence", "License + cost analysis", "Evidence-based use cases", "White-label scoring"].map((label) => (
                <li key={label} className="flex items-center gap-2.5 rounded-xl border border-line bg-paper/60 px-3.5 py-2.5 text-[12.5px] font-bold text-ink-soft">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-crimson/10 text-crimson">
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
                  </span>
                  {label}
                </li>
              ))}
            </ul>
            <p className="mt-6 text-[12px] leading-relaxed text-muted">
              Large repositories can take a minute or two. The server clones shallowly and reads files statically —
              it never installs or executes repository code.
            </p>
          </>
        ) : (
          <div className="mt-8">
            <div className="rounded-xl border border-red-800/30 bg-red-950/5 p-5 dark:bg-red-950/20">
              <p className="text-[13px] font-extrabold uppercase tracking-[0.14em] text-red-800 dark:text-red-300">What went wrong</p>
              <p className="mt-2 text-[14px] leading-relaxed text-ink-soft">{scan.errorMessage ?? "The scan failed for an unknown reason."}</p>
            </div>
            <div className="mt-7 flex flex-wrap gap-3">
              <button type="button" onClick={retry} disabled={retrying} className="btn-primary">
                {retrying ? "Restarting…" : "Try the scan again"}
              </button>
              <Link href="/" className="btn-ghost">Back to scan form</Link>
            </div>
            <p className="mt-5 text-[12px] leading-relaxed text-muted">
              Tip: confirm the repository is public and the URL is exactly like
              <span className="font-mono font-bold"> github.com/owner/repo</span>. If GitHub's unauthenticated API
              rate limit was reached, wait a few minutes or set a server-side GITHUB_TOKEN.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
