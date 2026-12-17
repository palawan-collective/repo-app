import { AgentSettingsPanel } from "@/components/AgentSettingsPanel";
import { MemoryEditor } from "@/components/MemoryEditor";

export const dynamic = "force-dynamic";
export const metadata = { title: "Agent Provider & Settings" };

export default function SettingsPage() {
  return (
    <div className="wrap py-12 lg:py-16">
      <div className="border-b border-line pb-9">
        <p className="eyebrow flex items-center gap-2.5">
          <span className="inline-block h-[3px] w-8 bg-crimson" />
          Optional intelligence provider
        </p>
        <h1 className="h-display mt-3 text-[40px] uppercase sm:text-[54px]">
          Agent provider <span className="serif-accent normal-case text-crimson">&amp; scan engine</span>
        </h1>
        <p className="mt-4 max-w-3xl text-[15px] leading-[1.75] text-ink-soft">
          The full repository scan, Gitingest code tree, rules-based use-case analysis, license brief, cost
          findings and white-label scoring work with <strong>no agent key and no GitHub token</strong>. Connect
          OpenRouter optionally to enrich the narrative with a hosted or free model of your choice.
        </p>
      </div>

      <div className="mt-10 grid gap-7 lg:grid-cols-[1.1fr_0.9fr]">
        <AgentSettingsPanel />

        <div className="space-y-6">
          <section className="card p-7">
            <h2 className="text-[12px] font-extrabold uppercase tracking-[0.2em] text-crimson">How scanning works</h2>
            <ol className="mt-5 space-y-4">
              {[
                ["GitHub metadata", "Public repository metadata and the complete language breakdown come from the GitHub REST API, with an HTML fallback if unauthenticated rate limits are hit."],
                ["Real code tree", "The actual Gitingest Python package shallow-clones the public repository and builds the directory hierarchy shown in the Code Tree tab. Repository code is never executed."],
                ["Evidence analysis", "Manifests, README, license, environment examples and configuration files are parsed locally to ground use cases, tech stack, cost and license findings."],
                ["Optional agent", "When an OpenRouter key and model are configured, only the narrative sections are enriched; legal and cost evidence stays deterministic and auditable."],
              ].map(([title, body], i) => (
                <li key={title} className="flex gap-4">
                  <span className="font-display text-[26px] font-bold leading-none text-crimson/70">{String(i + 1).padStart(2, "0")}</span>
                  <div>
                    <p className="text-[14px] font-extrabold text-ink">{title}</p>
                    <p className="mt-1 text-[12.5px] leading-[1.68] text-muted">{body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className="card p-7">
            <h2 className="text-[12px] font-extrabold uppercase tracking-[0.2em] text-crimson">Server environment variables</h2>
            <ul className="mt-4 space-y-3 text-[12.5px]">
              {[
                ["OPENROUTER_API_KEY", "Optional. Overrides a key saved in this workspace."],
                ["OPENROUTER_MODEL", "Optional. Forces the model id for agent enrichment."],
                ["OPENROUTER_BASE_URL", "Optional. Defaults to https://openrouter.ai/api/v1."],
                ["GITHUB_TOKEN", "Optional. Raises GitHub API limits for public scans."],
                ["GITINGEST_PYTHON", "Optional. Path to a python3 binary with gitingest installed."],
              ].map(([name, desc]) => (
                <li key={name} className="rounded-xl border border-line bg-paper/60 p-3.5 dark:bg-white/[0.03]">
                  <code className="font-mono text-[12px] font-bold text-crimson">{name}</code>
                  <p className="mt-1 leading-[1.6] text-muted">{desc}</p>
                </li>
              ))}
            </ul>
            <a href="https://github.com/coderamp-labs/gitingest" target="_blank" rel="noopener noreferrer" className="btn-ghost mt-5 w-full">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 .5A11.5 11.5 0 0 0 .5 12a11.5 11.5 0 0 0 7.86 10.92c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.34-1.29-1.7-1.29-1.7-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.2 1.77 1.2 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11 11 0 0 1 5.8 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.7 5.38-5.27 5.67.41.36.78 1.05.78 2.13v3.16c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12 11.5 11.5 0 0 0 12 .5Z" /></svg>
              Gitingest project on GitHub
            </a>
          </section>
        </div>
      </div>

      <div className="mt-7">
        <MemoryEditor />
      </div>
    </div>
  );
}
