import type { Scan } from "@/db/schema";
import type { AnalysisResult } from "@/lib/types";
import { EvidenceLinks, PanelHeader, Tag } from "@/components/report/ui";
import { cn } from "@/lib/format";

// The product's centerpiece: evidence-grounded use-case intelligence with a
// deliberate visual separation between what exists and what MerQato could add.

function EffortBadge({ value }: { value: "S" | "M" | "L" }) {
  const map = { S: { label: "Small effort", cls: "!border-green-700/30 !bg-green-700/10 !text-green-800 dark:!text-green-300" }, M: { label: "Medium effort", cls: "!border-ochre/40 !bg-ochre/10 !text-[#9a5a1f] dark:!text-[#e0a463]" }, L: { label: "Large effort", cls: "!border-crimson/30 !bg-crimson-soft !text-crimson" } } as const;
  return <span className={cn("chip !text-[10px]", map[value].cls)} title={map[value].label}>{value} · {map[value].label.split(" ")[0]}</span>;
}

function ComplexityTag({ value }: { value: "Low" | "Medium" | "High" }) {
  const tone = value === "Low" ? "green" : value === "Medium" ? "ochre" : "crimson";
  return <Tag tone={tone}>{value} complexity</Tag>;
}

function SafetyNotice({ safety }: { safety: NonNullable<AnalysisResult["safety"]> }) {
  return (
    <section className="overflow-hidden rounded-[20px] border-2 border-crimson/40 bg-crimson-soft/50">
      <div className="flex items-start gap-4 border-b border-crimson/25 bg-crimson px-6 py-5 text-white sm:px-8">
        <span className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2 4 5v6c0 5 3.4 9.3 8 11 4.6-1.7 8-6 8-11V5l-8-3Z" />
            <path d="m9 12 2 2 4-4" />
          </svg>
        </span>
        <div>
          <p className="text-[10.5px] font-extrabold uppercase tracking-[0.24em] text-white/75">Responsible-use &amp; legal boundary</p>
          <h2 className="h-display mt-1 text-[24px] uppercase leading-[1.1] text-white sm:text-[28px]">{safety.headline}</h2>
        </div>
      </div>
      <div className="space-y-5 p-6 sm:p-8">
        <p className="text-[14.5px] leading-[1.8] text-ink">{safety.summary}</p>

        {safety.projectDisclaimer && (
          <figure className="rounded-xl border-l-4 border-crimson bg-surface p-5 shadow-[var(--shadow-card)]">
            <blockquote className="font-editorial text-[16px] italic leading-[1.7] text-ink-soft">“{safety.projectDisclaimer.quote}”</blockquote>
            <figcaption className="mt-3">
              <a href={safety.projectDisclaimer.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-[11.5px] font-extrabold uppercase tracking-[0.14em] text-crimson hover:underline">
                Evidence · {safety.projectDisclaimer.source}
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6"><path d="M7 17 17 7M9 7h8v8" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </a>
            </figcaption>
          </figure>
        )}

        <div className="grid gap-4 lg:grid-cols-3">
          <SafetyList title="Legal & authorization" items={safety.legal} tone="crimson" />
          <SafetyList title="Operational safeguards" items={safety.operational} tone="ochre" />
          <SafetyList title="How MerQato should use it" items={safety.merqatoBoundary} tone="slate" />
        </div>
      </div>
    </section>
  );
}

function SafetyList({ title, items, tone }: { title: string; items: string[]; tone: "crimson" | "ochre" | "slate" }) {
  const dot = tone === "crimson" ? "bg-crimson" : tone === "ochre" ? "bg-ochre" : "bg-slate-brand dark:bg-paper";
  return (
    <div className="rounded-xl border border-line bg-surface p-5">
      <h3 className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-ink">{title}</h3>
      <ul className="mt-3 space-y-2.5">
        {items.map((it, i) => (
          <li key={i} className="flex gap-2.5 text-[12.5px] leading-[1.65] text-ink-soft">
            <span className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} />
            {it}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function UseCasesPanel({ analysis, scan }: { analysis: AnalysisResult; scan: Scan }) {
  const a = analysis;
  return (
    <div className="space-y-14">
      {a.safety && <SafetyNotice safety={a.safety} />}
      {/* Lead understanding */}
      <section>
        <PanelHeader
          eyebrow="Use cases — the main brief"
          title={<>What it <span className="serif-accent normal-case text-crimson">actually does</span></>}
          intro={
            <span>
              {a.elevatorPitch}
              <span className="mt-2 flex flex-wrap items-center gap-2">
                {a.engine === "openrouter" ? (
                  <Tag tone="crimson">Agent-enhanced · {a.model ?? "OpenRouter"}</Tag>
                ) : (
                  <Tag tone="slate">Rules-based analysis · no agent key needed</Tag>
                )}
                <Tag tone="neutral">Grounded in {scan.evidenceFiles.length} captured evidence files</Tag>
              </span>
            </span>
          }
        />
        <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr]">
          <div className="card p-7 sm:p-9">
            <p className="text-[17px] font-semibold leading-[1.85] text-ink">{a.whatItDoes}</p>
            <div className="my-7 h-px bg-line" />
            <h3 className="flex items-center gap-2.5 text-[12px] font-extrabold uppercase tracking-[0.2em] text-crimson">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1"><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.8.4-1 .9-1 1.7M12 17h.01" strokeLinecap="round" /></svg>
              The problem it solves
            </h3>
            <p className="mt-3 font-editorial text-[17px] italic leading-[1.75] text-ink-soft">{a.problemSolved}</p>
          </div>

          <div className="card flex flex-col p-7">
            <h3 className="text-[12px] font-extrabold uppercase tracking-[0.2em] text-ink">Who uses it &amp; why</h3>
            <ul className="mt-5 space-y-4">
              {a.audiences.map((aud) => (
                <li key={aud.name} className="flex gap-3.5">
                  <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-brand font-display text-[14px] font-bold text-paper">
                    {aud.name.slice(0, 1)}
                  </span>
                  <div>
                    <p className="text-[14px] font-extrabold leading-snug text-ink">{aud.name}</p>
                    <p className="mt-1 text-[12.5px] leading-[1.65] text-muted">{aud.why}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Practical use cases */}
      <section>
        <PanelHeader eyebrow="Practical application" title={<>Real-world <span className="serif-accent normal-case text-crimson">use cases</span></>} intro="Derived from README features, documentation, manifests and the actual file tree — not invented capabilities." />
        <div className="grid gap-4 md:grid-cols-2">
          {a.useCases.map((uc, i) => (
            <article key={`${uc.title}-${i}`} className="card group flex flex-col gap-3 p-6 transition hover:border-crimson/35 hover:shadow-[var(--shadow-lift)]">
              <div className="flex items-start gap-4">
                <span className="font-display text-[30px] font-bold leading-none text-crimson/80">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="pt-0.5 font-display text-[20px] font-bold uppercase leading-[1.15] text-ink">{uc.title}</h3>
              </div>
              <p className="text-[13.5px] leading-[1.72] text-ink-soft">{uc.description}</p>
              <EvidenceLinks refs={uc.evidence} scan={scan} className="mt-auto pt-1" />
            </article>
          ))}
        </div>
      </section>

      {/* MerQato applications */}
      <section className="relative overflow-hidden rounded-[22px] border border-crimson/25 bg-gradient-to-br from-crimson-soft via-surface to-surface p-7 sm:p-10">
        <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-crimson/10 blur-3xl" />
        <div className="relative">
          <p className="eyebrow">Inside MerQato</p>
          <h2 className="h-display mt-2 text-[30px] uppercase sm:text-[38px]">
            What <span className="serif-accent normal-case text-crimson">we</span> could use it for
          </h2>
          <p className="mt-3 max-w-2xl text-[14px] leading-relaxed text-ink-soft">
            Practical applications for our studio and the resorts, cafés, tour operators and small businesses we
            serve across Palawan. Grounded in detected repository capabilities.
          </p>
          <div className="mt-8 grid gap-4 lg:grid-cols-2">
            {a.merqatoUses.map((m) => (
              <article key={m.title} className="rounded-2xl border border-line bg-surface/90 p-6 shadow-[var(--shadow-card)]">
                <h3 className="flex items-center gap-2.5 text-[15.5px] font-extrabold leading-snug text-ink">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-crimson text-white">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2 15 8.5 22 9.3l-5 4.7 1.3 7L12 17.6 5.7 21l1.3-7L2 9.3 9 8.5 12 2Z" /></svg>
                  </span>
                  {m.title}
                </h3>
                <p className="mt-3 text-[13.5px] leading-[1.72] text-ink-soft">{m.detail}</p>
                <div className="mt-3.5 flex flex-wrap gap-1.5">
                  {m.groundedIn.map((g) => (
                    <span key={g} className="inline-flex items-center gap-1 rounded-md bg-slate-brand/[0.06] px-2 py-1 text-[10.5px] font-bold text-muted dark:bg-white/8">
                      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M20 6 9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                      {g}
                    </span>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Product opportunities */}
      <section>
        <PanelHeader eyebrow="Commercialization" title={<>Products &amp; services <span className="serif-accent normal-case text-crimson">we could build</span></>} />
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {a.productOpportunities.map((o) => (
            <article key={o.title} className="card flex h-full flex-col p-6">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-crimson/80">Product / service opportunity</p>
              <div className="mt-2.5">
                <ComplexityTag value={o.complexity} />
              </div>
              <h3 className="mt-3 font-display text-[21px] font-bold uppercase leading-[1.15] text-ink">{o.title}</h3>
              <p className="mt-2.5 flex-1 text-[13.5px] leading-[1.7] text-ink-soft">{o.detail}</p>
              <p className="mt-4 border-t border-line pt-3 text-[11px] font-bold italic leading-snug text-muted">{o.basis}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Existing vs New ideas */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="card p-7 sm:p-8">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-brand text-paper">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 12l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" /><circle cx="12" cy="12" r="9" /></svg>
            </span>
            <div>
              <p className="eyebrow !text-[10px]">Exists in the repository</p>
              <h2 className="h-display text-[26px] uppercase">Existing capabilities</h2>
            </div>
          </div>
          <ul className="mt-6 space-y-3">
            {a.existingCapabilities.map((c, i) => (
              <li key={`${c.capability}-${i}`} className="flex gap-3 rounded-xl border border-line bg-paper/55 p-3.5 dark:bg-white/[0.03]">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-brand/10 text-slate-brand dark:bg-white/10 dark:text-paper">
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2"><path d="M20 6 9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </span>
                <div>
                  <p className="font-mono text-[12.5px] font-semibold leading-[1.55] text-ink">{c.capability}</p>
                  <p className="mt-1 text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted">Evidence · {c.evidence}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border-2 border-crimson/35 bg-crimson-soft/40 p-7 sm:p-8">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-crimson text-white">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.1V18h6v-1.2c0-.8.4-1.6 1-2.1A7 7 0 0 0 12 2Z" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </span>
            <div>
              <p className="eyebrow !text-[10px]">MerQato proposals — not repo features</p>
              <h2 className="h-display text-[26px] uppercase">New ideas we add</h2>
            </div>
          </div>
          <ul className="mt-6 space-y-3">
            {a.newIdeas.map((idea, i) => (
              <li key={`${idea.idea}-${i}`} className="rounded-xl border border-crimson/20 bg-surface p-4">
                <p className="text-[14px] font-extrabold leading-snug text-crimson">{idea.idea}</p>
                <p className="mt-1.5 text-[12.5px] leading-[1.65] text-ink-soft">{idea.detail}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Build our own version */}
      <section>
        <PanelHeader eyebrow="Our own version" title={<>What to <span className="serif-accent normal-case text-crimson">improve, extend &amp; build</span></>} />
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="card p-6 lg:col-span-2">
            <h3 className="mb-5 text-[12px] font-extrabold uppercase tracking-[0.2em] text-ink">Improvements &amp; extensions</h3>
            <div className="space-y-3">
              {a.improvements.map((imp) => (
                <article key={imp.title} className="rounded-xl border border-line p-4.5 p-5 transition hover:border-crimson/30">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-[14.5px] font-extrabold text-ink">{imp.title}</h4>
                    <EffortBadge value={imp.effort} />
                  </div>
                  <p className="mt-1.5 text-[13px] leading-[1.68] text-ink-soft">{imp.detail}</p>
                  <p className="mt-2 text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted">Trigger · {imp.trigger}</p>
                </article>
              ))}
            </div>
          </div>

          <div className="space-y-6">
            <div className="card p-6">
              <h3 className="mb-4 text-[12px] font-extrabold uppercase tracking-[0.2em] text-ink">Reusable parts</h3>
              <ul className="space-y-3.5">
                {a.reusableParts.map((r) => (
                  <li key={r.part} className="border-l-2 border-ochre/60 pl-3.5">
                    <p className="font-mono text-[12.5px] font-bold text-ink">{r.part}</p>
                    <p className="mt-0.5 text-[12px] leading-[1.6] text-muted">{r.detail}</p>
                    {r.licenseNote && <p className="mt-1 text-[10.5px] font-bold leading-snug text-crimson/90">⚖ {r.licenseNote}</p>}
                  </li>
                ))}
              </ul>
            </div>
            <div className="card p-6">
              <h3 className="mb-4 text-[12px] font-extrabold uppercase tracking-[0.2em] text-ink">Needs development</h3>
              <ul className="space-y-3">
                {a.needsDevelopment.map((n) => (
                  <li key={n.part} className="flex gap-3">
                    <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-slate-brand" />
                    <div>
                      <p className="text-[13px] font-extrabold text-ink">{n.part}</p>
                      <p className="mt-0.5 text-[12px] leading-[1.6] text-muted">{n.detail}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Keywords + evidence */}
      <section className="rounded-2xl border border-line bg-paper-deep/50 p-7">
        <h3 className="text-[12px] font-extrabold uppercase tracking-[0.2em] text-ink">Index keywords</h3>
        <div className="mt-3 flex flex-wrap gap-2">
          {a.keywords.map((k) => (
            <span key={k} className="chip !text-[11.5px]">{k}</span>
          ))}
        </div>
        <h3 className="mt-7 text-[12px] font-extrabold uppercase tracking-[0.2em] text-ink">Evidence trail &amp; method notes</h3>
        <ul className="mt-3 space-y-2">
          {a.evidenceNotes.map((note, i) => (
            <li key={i} className="flex gap-2.5 text-[12.5px] font-semibold leading-relaxed text-muted">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--color-ochre)" strokeWidth="2.2" className="mt-0.5 shrink-0"><path d="M12 8v5M12 16.5h.01" strokeLinecap="round" /><circle cx="12" cy="12" r="9" /></svg>
              {note}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
