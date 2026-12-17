import type { Scan } from "@/db/schema";
import type { CostFinding, LicenseAssessment, WhiteLabelAssessment } from "@/lib/types";
import { EvidenceLinks, PanelHeader, ScoreMeter, Tag } from "@/components/report/ui";
import { cn } from "@/lib/format";

/* ------------------------------------------------------------------ LICENSE */

const CATEGORY_LABEL: Record<LicenseAssessment["category"], string> = {
  permissive: "Permissive",
  "weak-copyleft": "Weak copyleft",
  "strong-copyleft": "Strong copyleft",
  "network-copyleft": "Network copyleft (SaaS)",
  "source-available": "Source-available",
  "public-domain": "Public domain",
  proprietary: "All rights reserved",
  unknown: "Unverified license",
};

function RightIcon({ allowed }: { allowed: boolean | "conditional" }) {
  if (allowed === true)
    return (
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-green-700/12 text-green-800 dark:text-green-300">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
      </span>
    );
  if (allowed === "conditional")
    return (
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ochre/15 text-[#9a5a1f] dark:text-[#e0a463]">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round"><path d="M12 8v5M12 16.5h.01" /><circle cx="12" cy="12" r="9" /></svg>
      </span>
    );
  return (
    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-crimson/12 text-crimson">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
    </span>
  );
}

export function LicensePanel({ license, scan }: { license: LicenseAssessment; scan: Scan }) {
  return (
    <div className="space-y-8">
      <PanelHeader
        eyebrow="License & legal plain-English brief"
        title={<>Not just an <span className="serif-accent normal-case text-crimson">“MIT”</span> label</>}
        intro="The actual license text and metadata are interpreted for commercial use, modification, redistribution, rebranding and attribution. This is operational guidance, not legal advice."
      />

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-2/50 px-7 py-5">
          <div>
            <h3 className="font-display text-[26px] font-bold uppercase leading-none text-ink">{license.name}</h3>
            <p className="mt-2 text-[12px] font-bold uppercase tracking-[0.16em] text-muted">
              {license.spdxId ? `SPDX ${license.spdxId} · ` : ""}{CATEGORY_LABEL[license.category]} · Confidence {license.confidence}
            </p>
          </div>
          <Tag tone={license.whiteLabelLegal.score >= 60 ? "green" : license.whiteLabelLegal.score >= 35 ? "ochre" : "crimson"}>
            White-label legal · {license.whiteLabelLegal.verdict}
          </Tag>
        </div>
        <div className="p-7 sm:p-9">
          <p className="text-[15.5px] leading-[1.85] text-ink">{license.plainEnglish}</p>

          <h4 className="mt-8 text-[12px] font-extrabold uppercase tracking-[0.2em] text-ink">What it means in practice</h4>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {license.rights.map((r) => (
              <div key={r.label} className="flex items-start gap-3 rounded-xl border border-line bg-paper/55 p-4 dark:bg-white/[0.03]">
                <RightIcon allowed={r.allowed} />
                <div>
                  <p className="text-[13.5px] font-extrabold text-ink">{r.label}</p>
                  <p className="mt-0.5 text-[12px] leading-[1.6] text-muted">{r.note}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-7 grid gap-5 lg:grid-cols-2">
            <div className="rounded-xl border border-line p-5">
              <h4 className="flex items-center gap-2 text-[12px] font-extrabold uppercase tracking-[0.18em] text-green-800 dark:text-green-300">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M9 12l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" /><circle cx="12" cy="12" r="9" /></svg>
                Obligations &amp; attribution
              </h4>
              <ul className="mt-3 space-y-2.5">
                {license.obligations.map((o, i) => (
                  <li key={i} className="flex gap-2.5 text-[13px] leading-[1.65] text-ink-soft">
                    <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-green-700" />
                    {o}
                  </li>
                ))}
                {license.obligations.length === 0 && <li className="text-[13px] font-semibold text-muted">No attribution condition is imposed by this license (good practice still suggests credit).</li>}
              </ul>
              {license.attributionRequired && license.attributionText && (
                <div className="mt-4 rounded-lg bg-ochre/10 p-3.5 text-[12px] font-semibold leading-[1.65] text-[#7c4a17] dark:text-[#e6bd8d]">
                  <strong className="uppercase tracking-[0.12em]">How to attribute:</strong> {license.attributionText}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-crimson/25 bg-crimson-soft/40 p-5">
              <h4 className="flex items-center gap-2 text-[12px] font-extrabold uppercase tracking-[0.18em] text-crimson">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3"><path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" strokeLinecap="round" strokeLinejoin="round" /></svg>
                Restrictions &amp; limits
              </h4>
              <ul className="mt-3 space-y-2.5">
                {license.restrictions.map((r, i) => (
                  <li key={i} className="flex gap-2.5 text-[13px] leading-[1.65] text-ink-soft">
                    <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-crimson" />
                    {r}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-6">
            <p className="label">License evidence &amp; source</p>
            <EvidenceLinks refs={license.evidence} scan={scan} />
          </div>

          <p className="mt-6 rounded-xl bg-slate-brand/[0.06] p-4 text-[12px] font-semibold leading-[1.7] text-muted dark:bg-white/5">
            Important: the repository license does not automatically cover third-party dependencies, external
            services, hosted editions, trademarks, logos or bundled media. Inspect dependency licenses with an SBOM
            tool and review service terms before commercial redistribution.
          </p>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------- COSTS */

const COST_META: Record<CostFinding["category"], { label: string; cls: string; dot: string }> = {
  "paid-api-required": { label: "Paid API / key likely required", cls: "border-crimson/30", dot: "bg-crimson" },
  "optional-paid-integration": { label: "Optional paid integration", cls: "border-ochre/40", dot: "bg-ochre" },
  "usage-based-service": { label: "Usage-based service", cls: "border-ochre/40", dot: "bg-ochre" },
  "self-hosted-infrastructure": { label: "Self-hostable infrastructure", cls: "border-green-700/30", dot: "bg-green-700" },
  "hosted-enterprise": { label: "Hosted / enterprise edition", cls: "border-line-strong", dot: "bg-slate-brand dark:bg-paper" },
  "credential-needed": { label: "Credential / account needed", cls: "border-line-strong", dot: "bg-slate-brand dark:bg-paper" },
  unverifiable: { label: "Cannot be verified from repo", cls: "border-dashed border-line-strong", dot: "bg-muted" },
};

export function CostsPanel({ costs, scan }: { costs: import("@/lib/types").CostAssessment; scan: Scan }) {
  return (
    <div className="space-y-8">
      <PanelHeader
        eyebrow="Hidden costs & vendor dependencies"
        title={<>What is <span className="serif-accent normal-case text-crimson">really</span> required to run it</>}
        intro={costs.summary}
      />

      <div className="grid gap-4 md:grid-cols-3">
        <CostSummary title="Paid APIs in the critical path" items={costs.requiredPaidServices} tone="crimson" empty="None detected in scanned evidence" />
        <CostSummary title="Optional / usage services" items={costs.optionalServices} tone="ochre" empty="No optional vendor services detected" />
        <CostSummary title="Self-hostable building blocks" items={costs.selfHostable} tone="green" empty="No containerized stateful services detected" />
      </div>

      <div className="space-y-4">
        {costs.findings.map((f) => {
          const meta = COST_META[f.category];
          return (
            <article key={f.id} className={cn("card border-l-4 p-6", meta.cls)}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", meta.dot, f.severity === "critical" && "pulse-dot")} />
                  <h3 className="text-[15.5px] font-extrabold leading-snug text-ink">{f.title}</h3>
                </div>
                <div className="flex items-center gap-2">
                  <Tag tone={f.severity === "critical" ? "crimson" : f.severity === "warning" ? "ochre" : "neutral"}>{f.severity}</Tag>
                  <span className="chip !text-[10px]">{meta.label}</span>
                </div>
              </div>
              <p className="mt-2.5 max-w-4xl text-[13.5px] leading-[1.72] text-ink-soft">{f.detail}</p>
              {f.evidence.length > 0 && (
                <div className="mt-3.5">
                  <EvidenceLinks refs={f.evidence} scan={scan} />
                </div>
              )}
              {f.sourceLinks.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {f.sourceLinks.map((l) => (
                    <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg bg-slate-brand px-3 py-1.5 text-[11px] font-extrabold text-paper transition hover:bg-crimson">
                      {l.label}
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6"><path d="M7 17 17 7M9 7h8v8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    </a>
                  ))}
                </div>
              )}
            </article>
          );
        })}
      </div>

      <div className="rounded-2xl border-2 border-dashed border-line-strong p-7">
        <h3 className="flex items-center gap-2.5 text-[13px] font-extrabold uppercase tracking-[0.18em] text-ink">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.8.4-1 .9-1 1.7M12 17h.01" strokeLinecap="round" /></svg>
          What cannot be verified from the repository
        </h3>
        <ul className="mt-4 grid gap-2.5 md:grid-cols-2">
          {costs.unverifiable.map((u, i) => (
            <li key={i} className="flex gap-2.5 text-[12.5px] leading-[1.65] text-muted">
              <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-ochre" />
              {u}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function CostSummary({ title, items, tone, empty }: { title: string; items: string[]; tone: "crimson" | "ochre" | "green"; empty: string }) {
  const color = tone === "crimson" ? "text-crimson" : tone === "ochre" ? "text-[#9a5a1f] dark:text-[#e0a463]" : "text-green-800 dark:text-green-300";
  return (
    <div className="card-flat p-5">
      <p className={cn("text-[11px] font-extrabold uppercase tracking-[0.18em]", color)}>{title}</p>
      {items.length ? (
        <ul className="mt-3 space-y-1.5">
          {items.map((i) => (
            <li key={i} className="flex items-start gap-2 text-[13px] font-bold leading-snug text-ink-soft">
              <span className={cn("mt-[6px] h-1.5 w-1.5 shrink-0 rounded-full", tone === "crimson" ? "bg-crimson" : tone === "ochre" ? "bg-ochre" : "bg-green-700")} />
              {i}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-[12.5px] font-semibold italic text-muted">{empty}</p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------- WHITE-LABEL */

export function WhiteLabelPanel({ wl, scan }: { wl: WhiteLabelAssessment; scan: Scan }) {
  return (
    <div className="space-y-8">
      <PanelHeader
        eyebrow="White-label potential"
        title={<>Legal permission <span className="serif-accent normal-case text-crimson">vs.</span> technical readiness</>}
        intro="A project can be legal to rebrand but technically unready to productize, or technically polished but legally restrictive. We score both separately — and the combined opportunity."
      />

      <div className="card overflow-hidden">
        <div className="grid gap-0 lg:grid-cols-[1fr_1.3fr]">
          <div className="flex flex-col justify-center gap-5 border-b border-line bg-slate-brand p-8 text-paper lg:border-b-0 lg:border-r">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.24em] text-paper/60">Overall verdict</p>
            <h3 className="h-display text-[34px] uppercase leading-[1.05] text-paper">{wl.verdict}</h3>
            <div>
              <div className="mb-1.5 flex items-baseline justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-paper/70">Combined potential</span>
                <span className="font-display text-[30px] font-bold text-[#f08a93]">{wl.overallScore}<span className="text-[14px] text-paper/50">/100</span></span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-paper/15">
                <div className="h-full rounded-full bg-crimson transition-[width] duration-700" style={{ width: `${wl.overallScore}%` }} />
              </div>
            </div>
            <p className="text-[12.5px] leading-relaxed text-paper/65">
              Legal <strong className="text-paper">{wl.legalScore}/100</strong> · Technical{" "}
              <strong className="text-paper">{wl.technicalScore}/100</strong>. Scores are decision support for the
              MerQato team, not legal certification.
            </p>
          </div>

          <div className="space-y-7 p-8">
            <ScoreMeter value={wl.legalScore} label={`Legal permission — ${wl.legalVerdict}`} tone={wl.legalScore >= 60 ? "green" : wl.legalScore >= 35 ? "ochre" : "crimson"} hint={wl.legal.summary} />
            <ScoreMeter value={wl.technicalScore} label={`Technical readiness — ${wl.technicalVerdict}`} tone={wl.technicalScore >= 60 ? "crimson" : "ochre"} />
            <div className="grid gap-2 sm:grid-cols-2">
              {wl.technicalReasons.map((r) => (
                <div key={r.label} className="flex items-start justify-between gap-3 rounded-lg border border-line bg-paper/55 px-3 py-2.5 dark:bg-white/[0.03]">
                  <div>
                    <p className="text-[12px] font-extrabold text-ink">{r.label}</p>
                    <p className="mt-0.5 text-[10.5px] leading-[1.5] text-muted">{r.detail}</p>
                  </div>
                  <span className={cn("shrink-0 font-display text-[16px] font-bold", r.score > 0 ? "text-green-700 dark:text-green-300" : "text-line-strong")}>+{r.score}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card p-7">
          <h3 className="flex items-center gap-2.5 text-[13px] font-extrabold uppercase tracking-[0.18em] text-ink">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-green-700/12 text-green-800 dark:text-green-300">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M9 12l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" /><circle cx="12" cy="12" r="9" /></svg>
            </span>
            Conditions for our version
          </h3>
          <ul className="mt-4 space-y-2.5">
            {wl.conditions.map((c, i) => (
              <li key={i} className="flex gap-2.5 text-[13px] leading-[1.65] text-ink-soft">
                <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-green-700" />
                {c}
              </li>
            ))}
          </ul>
        </div>
        <div className="card border-crimson/25 p-7">
          <h3 className="flex items-center gap-2.5 text-[13px] font-extrabold uppercase tracking-[0.18em] text-crimson">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-crimson/12">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3"><path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </span>
            Limitations &amp; watch-outs
          </h3>
          <ul className="mt-4 space-y-2.5">
            {wl.limitations.map((l, i) => (
              <li key={i} className="flex gap-2.5 text-[13px] leading-[1.65] text-ink-soft">
                <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-crimson" />
                {l}
              </li>
            ))}
          </ul>
          <div className="mt-5 border-t border-line pt-4">
            <EvidenceLinks refs={wl.legal.conditions.length ? [{ path: "License evidence", url: scan.githubUrl ?? scan.url }] : []} scan={scan} />
          </div>
        </div>
      </div>
    </div>
  );
}
