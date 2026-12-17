import { cn } from "@/lib/format";

// Text-only wordmark — the header and footer carry the name only.
export function Wordmark({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex flex-col leading-none", className)}>
      <span className="font-display text-[24px] font-bold tracking-[-0.02em] text-ink">
        Repo<span className="text-crimson">Intel</span>
      </span>
      {!compact && (
        <span className="mt-1 text-[9px] font-extrabold uppercase tracking-[0.3em] text-muted">
          MerQato Digital · Research Studio
        </span>
      )}
    </span>
  );
}
