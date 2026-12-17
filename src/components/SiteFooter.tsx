import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t-2 border-ink/80 bg-paper-deep/60 dark:border-line-strong dark:bg-[#101216]">
      <div className="wrap grid gap-10 py-12 md:grid-cols-[1.4fr_1fr_1.2fr]">
        <div>
          <span className="font-display text-[22px] font-bold tracking-tight text-ink">
            Repo<span className="text-crimson">Intel</span>
          </span>
          <p className="mt-4 max-w-sm text-[13.5px] leading-relaxed text-muted">
            The GitHub Repository Intelligence &amp; Opportunity Library for MerQato Digital — scan public
            repositories, understand them with evidence, assess license and hidden costs, and save the ones
            worth making our own.
          </p>
          <p className="mt-4 serif-accent text-[15px] text-crimson">Built in Palawan, for small teams.</p>
        </div>

        <div>
          <h3 className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-ink">Workspace</h3>
          <ul className="mt-4 space-y-2.5 text-[13.5px] font-semibold text-muted">
            <li><Link className="hover:text-crimson" href="/">New repository scan</Link></li>
            <li><Link className="hover:text-crimson" href="/library">Saved library</Link></li>
            <li><Link className="hover:text-crimson" href="/workstation">Workstation — combined code</Link></li>
            <li><Link className="hover:text-crimson" href="/branding">Our branding</Link></li>
            <li><Link className="hover:text-crimson" href="/settings">OpenRouter / Agent settings</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-ink">Evidence &amp; privacy</h3>
          <ul className="mt-4 space-y-2.5 text-[13px] leading-relaxed text-muted">
            <li>Real directory trees are retrieved server-side with the open-source Gitingest Python package.</li>
            <li>Public scans need no GitHub token and no agent API key. OpenRouter enrichment is optional.</li>
            <li>License and cost findings are starting points, not legal advice — verify before redistribution.</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-line">
        <div className="wrap flex flex-col items-center justify-between gap-2 py-5 text-[11.5px] font-semibold uppercase tracking-[0.16em] text-muted sm:flex-row">
          <span>© {new Date().getFullYear()} MerQato Digital · RepoIntel Research Studio</span>
          <span className="flex items-center gap-2">
            <span className="inline-block h-2.5 w-2.5 rounded-[3px] bg-paper ring-1 ring-line-strong" />
            Paper
            <span className="inline-block h-2.5 w-2.5 rounded-[3px] bg-[#151719]" />
            Ink
            <span className="inline-block h-2.5 w-2.5 rounded-[3px] bg-[#B60212]" />
            Crimson
            <span className="inline-block h-2.5 w-2.5 rounded-[3px] bg-[#CD7C32]" />
            Ochre
          </span>
        </div>
      </div>
    </footer>
  );
}
