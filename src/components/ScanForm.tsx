"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/Toast";
import { cn } from "@/lib/format";

export const SCAN_EXAMPLES = [
  { label: "coderamp-labs/gitingest", url: "https://github.com/coderamp-labs/gitingest", hint: "Our code-tree engine" },
  { label: "fastapi/fastapi", url: "https://github.com/fastapi/fastapi", hint: "Python API framework" },
  { label: "chatwoot/chatwoot", url: "https://github.com/chatwoot/chatwoot", hint: "Customer support suite" },
  { label: "calcom/cal.com", url: "https://github.com/calcom/cal.com", hint: "Scheduling platform" },
];

export function ScanForm({ compact = false, className }: { compact?: boolean; className?: string }) {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const { notify } = useToast();

  async function start(raw?: string) {
    const value = (raw ?? url).trim();
    if (!value) {
      notify("Paste a public GitHub repository URL first.", "info");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/scans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: value }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "The scan could not be started.");
      router.push(`/repos/${data.id}`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "The scan could not be started.", "error");
      setLoading(false);
    }
  }

  return (
    <div className={cn("w-full", className)}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void start();
        }}
        className={cn(
          "group flex w-full flex-col gap-2 rounded-2xl border border-line-strong bg-surface p-2 shadow-[var(--shadow-card)] transition focus-within:border-crimson focus-within:ring-4 focus-within:ring-crimson/10 sm:flex-row sm:items-center",
          compact && "rounded-xl",
        )}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="shrink-0 text-muted">
            <path d="M9 19c-4.5 1.5-4.5-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12 12 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://github.com/owner/repository"
            inputMode="url"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            aria-label="GitHub repository URL"
            className="w-full min-w-0 bg-transparent text-[15px] font-semibold text-ink outline-none placeholder:font-medium placeholder:text-muted/70"
          />
          {url && (
            <button
              type="button"
              onClick={() => setUrl("")}
              aria-label="Clear URL"
              className="shrink-0 rounded-full p-1 text-muted hover:bg-surface-2 hover:text-ink"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          )}
        </div>
        <button type="submit" disabled={loading} className={cn("btn-primary shrink-0", compact ? "!px-4 !py-2.5 text-[13px]" : "!px-6 !py-3.5 text-[15px]")}>
          {loading ? (
            <>
              <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="4" />
                <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
              </svg>
              Starting…
            </>
          ) : (
            <>
              Scan repository
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </>
          )}
        </button>
      </form>

      {!compact && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-muted">Try a real repo:</span>
          {SCAN_EXAMPLES.map((ex) => (
            <button
              key={ex.url}
              type="button"
              onClick={() => {
                setUrl(ex.url);
                void start(ex.url);
              }}
              title={ex.hint}
              className="chip cursor-pointer transition hover:border-crimson/50 hover:bg-crimson-soft hover:text-crimson"
            >
              {ex.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
