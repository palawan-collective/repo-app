import Image from "next/image";
import Link from "next/link";
import { ScanForm } from "@/components/ScanForm";
import { RepoCard } from "@/components/RepoCard";
import { getRecentReadyScans, getScanStats } from "@/lib/server-data";

const PILLARS = [
  {
    no: "01",
    title: "Scan & repository report",
    body: "Name, owner and clickable GitHub URL; official sites and discovered domains; every detected language with percentages; download and installed-source size; stars, activity date and license.",
    tag: "No configuration",
  },
  {
    no: "02",
    title: "Use-case intelligence",
    body: "The heart of the report: what the software actually does, the problem it solves, who uses it, practical use cases, how MerQato can apply it, products we could build, and what to reuse versus develop.",
    tag: "Most important",
    crimson: true,
  },
  {
    no: "03",
    title: "License, costs & white-label",
    body: "Plain-English license rights and obligations, dependency and environment-variable evidence for hidden paid services, and separate legal vs. technical white-label readiness scores.",
    tag: "Evidence + source links",
  },
  {
    no: "04",
    title: "Library & branding workspace",
    body: "Save scans into a searchable, filterable library with collections, categories and tags; record how we make each project our own; maintain the shared Our Branding workspace.",
    tag: "Team sharing",
  },
];

const REPORT_ANATOMY = [
  "Repository header & key facts",
  "Evidence-based use cases",
  "Real Gitingest code tree",
  "Tech stack & languages",
  "License plain-English brief",
  "Hidden-cost findings",
  "White-label assessment",
  "Our development workspace",
];

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [recent, stats] = await Promise.all([getRecentReadyScans(6), getScanStats()]);

  return (
    <>
      {/* ------------------------------------------------------------ HERO */}
      <section className="relative overflow-hidden border-b border-line">
        <div
          className="pointer-events-none absolute -right-40 -top-40 h-[480px] w-[480px] rounded-full opacity-[0.07] dark:opacity-[0.12]"
          style={{ background: "radial-gradient(circle, var(--crimson) 0%, transparent 68%)" }}
        />
        <div className="wrap grid items-center gap-12 py-14 lg:grid-cols-[1.08fr_0.92fr] lg:py-20">
          <div className="animate-fade-up">
            <p className="eyebrow flex items-center gap-2.5">
              <span className="inline-block h-[3px] w-8 bg-crimson" />
              MerQato Digital · Open-Source Intelligence
            </p>
            <h1 className="h-display mt-5 text-[42px] uppercase sm:text-[58px] lg:text-[64px]">
              Know a repository
              <br />
              <span className="text-crimson">before we build</span>
              <br />
              <span className="serif-accent normal-case tracking-normal text-ink">on top of it.</span>
            </h1>
            <p className="mt-6 max-w-xl text-[16px] leading-[1.75] text-ink-soft">
              RepoIntel turns any public GitHub URL into a visual, evidence-grounded dossier: what the project
              does, its real code tree, use cases for MerQato, license obligations, hidden service costs and a
              practical white-label assessment — then saves it to the team library.
            </p>

            <div className="mt-8 max-w-2xl">
              <ScanForm />
            </div>

            <ul className="mt-7 flex flex-wrap gap-x-6 gap-y-2.5">
              {["No GitHub token required", "No agent key required to scan", "Real Gitingest tree", "Saved to your library"].map((t) => (
                <li key={t} className="inline-flex items-center gap-2 text-[12.5px] font-bold text-ink-soft">
                  <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-crimson/10 text-crimson">
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M20 6 9 17l-5-5" />
                    </svg>
                  </span>
                  {t}
                </li>
              ))}
            </ul>
          </div>

          <div className="relative animate-fade-up [animation-delay:120ms]">
            <figure className="card overflow-hidden !rounded-[20px] p-2.5">
              <div className="relative aspect-[4/3] overflow-hidden rounded-[14px] bg-paper-deep">
                <Image
                  src="/images/hero-dossier.jpg"
                  alt="Editorial ink illustration of a repository research dossier with code tree, index cards and magnifying glass"
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 46vw"
                  className="object-cover"
                />
              </div>
              <figcaption className="flex items-center justify-between gap-3 px-3 py-3">
                <span className="text-[10.5px] font-extrabold uppercase tracking-[0.22em] text-muted">
                  Fig. 01 — The repository dossier
                </span>
                <span className="chip-crimson !text-[10px]">Scan · Understand · Save</span>
              </figcaption>
            </figure>

            <div className="absolute -bottom-5 -left-3 hidden max-w-[230px] rotate-[-2deg] rounded-xl border border-line bg-ink px-4 py-3 text-paper shadow-[var(--shadow-lift)] sm:block lg:-left-8">
              <p className="font-display text-[15px] font-bold leading-tight">“Paste the URL. Gitingest reads the real tree.”</p>
              <p className="mt-1 text-[10.5px] font-bold uppercase tracking-[0.18em] text-paper/60">Evidence, not README guesses</p>
            </div>
            <div className="absolute -right-2 -top-5 rotate-[3deg] rounded-xl border border-crimson/30 bg-surface px-4 py-2.5 shadow-[var(--shadow-lift)] lg:-right-5">
              <p className="font-display text-[20px] font-bold leading-none text-crimson">{stats.ready}</p>
              <p className="mt-1 text-[10px] font-extrabold uppercase tracking-[0.16em] text-muted">reports scanned</p>
            </div>
          </div>
        </div>

        {/* Editorial ticker band */}
        <div className="border-t border-line bg-slate-brand text-paper">
          <div className="wrap flex flex-wrap items-center justify-center gap-x-6 gap-y-2 py-3.5">
            {["Repository report", "Use cases", "Code tree", "Languages & size", "License brief", "Hidden costs", "White-label", "Team library", "Our branding"].map((item, i) => (
              <span key={item} className="flex items-center gap-6 font-display text-[14px] font-bold uppercase tracking-[0.14em]">
                {item}
                {i < 8 && <span className="text-crimson">◆</span>}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* -------------------------------------------------------- PILLARS */}
      <section className="wrap py-20">
        <div className="mb-12 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <p className="eyebrow">What RepoIntel does</p>
            <h2 className="h-display mt-3 text-[34px] uppercase sm:text-[46px]">
              One focused workflow, <span className="serif-accent normal-case text-crimson">not a developer platform.</span>
            </h2>
          </div>
          <p className="max-w-sm text-[14px] leading-relaxed text-muted">
            We constantly paste GitHub URLs into agent chats just to understand a project. RepoIntel captures that
            research in one visual, shareable, permanent place.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {PILLARS.map((pillar) => (
            <article
              key={pillar.no}
              className={`card group flex h-full flex-col p-6 transition-all duration-200 hover:-translate-y-1 hover:shadow-[var(--shadow-lift)] ${
                pillar.crimson ? "border-crimson/35 bg-gradient-to-b from-crimson-soft to-surface" : ""
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`font-display text-[40px] font-bold leading-none ${pillar.crimson ? "text-crimson" : "text-line-strong group-hover:text-crimson/60"}`}>
                  {pillar.no}
                </span>
                <span className={`chip ${pillar.crimson ? "chip-crimson" : ""}`}>{pillar.tag}</span>
              </div>
              <h3 className="mt-5 font-display text-[23px] font-bold uppercase leading-[1.1] text-ink">{pillar.title}</h3>
              <p className="mt-3 text-[13.5px] leading-[1.7] text-ink-soft">{pillar.body}</p>
            </article>
          ))}
        </div>
      </section>

      {/* --------------------------------------------------- REPORT ANATOMY */}
      <section className="border-y border-line bg-paper-deep/55">
        <div className="wrap grid gap-12 py-20 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
          <div>
            <p className="eyebrow">The report</p>
            <h2 className="h-display mt-3 text-[34px] uppercase sm:text-[44px]">
              Use cases are the <span className="serif-accent normal-case text-crimson">main feature.</span>
            </h2>
            <p className="mt-5 text-[15px] leading-[1.8] text-ink-soft">
              The report opens with the facts, but its centrepiece is an evidence-grounded understanding of the
              project — separating <strong>what already exists in the repository</strong> from{" "}
              <strong>new MerQato ideas we could build</strong>. Every claim links back to a README section,
              manifest, configuration file or real code-tree path.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/library" className="btn-primary">
                Browse the library
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
              </Link>
              <Link href="/branding" className="btn-ghost">Our branding workspace</Link>
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="flex items-center gap-2 border-b border-line bg-surface-2/70 px-5 py-3.5">
              <span className="h-3 w-3 rounded-full bg-[#e06a5f]" />
              <span className="h-3 w-3 rounded-full bg-ochre" />
              <span className="h-3 w-3 rounded-full bg-[#7a9b6d]" />
              <span className="ml-3 truncate font-mono text-[11.5px] font-semibold text-muted">repointel / report / the-brief</span>
            </div>
            <ul className="divide-y divide-line">
              {REPORT_ANATOMY.map((item, i) => (
                <li key={item} className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-crimson-soft/50">
                  <span className="font-display text-[15px] font-bold text-crimson">{String(i + 1).padStart(2, "0")}</span>
                  <span className="text-[14px] font-bold text-ink">{item}</span>
                  {i === 1 && <span className="chip-crimson ml-auto !text-[10px]">Core</span>}
                  {i === 3 && <span className="chip ml-auto !text-[10px]">Gitingest</span>}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------- RECENT */}
      {recent.length > 0 && (
        <section className="wrap py-20">
          <div className="mb-10 flex items-end justify-between gap-6">
            <div>
              <p className="eyebrow">Recently scanned</p>
              <h2 className="h-display mt-3 text-[32px] uppercase sm:text-[40px]">Fresh intelligence</h2>
            </div>
            <Link href="/library" className="btn-ghost hidden shrink-0 sm:inline-flex">
              View full library
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
            </Link>
          </div>
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {recent.map((scan) => (
              <RepoCard key={scan.id} scan={scan} />
            ))}
          </div>
          <div className="mt-8 text-center sm:hidden">
            <Link href="/library" className="btn-ghost">View full library</Link>
          </div>
        </section>
      )}

      {/* ------------------------------------------------------- MERQATO CTA */}
      <section className="wrap pb-20">
        <div className="relative overflow-hidden rounded-[24px] bg-slate-brand px-7 py-14 text-paper sm:px-14">
          <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-crimson/25 blur-3xl" />
          <div className="relative grid gap-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.28em] text-[#f08a93]">MerQato Digital · Palawan, Philippines</p>
              <h2 className="h-display mt-4 text-[34px] uppercase text-paper sm:text-[46px]">
                Built for websites, tools &amp; automations <span className="serif-accent normal-case text-[#f3b9bf]">for small teams.</span>
              </h2>
              <p className="mt-5 max-w-xl text-[15px] leading-[1.8] text-paper/75">
                Resorts, cafés, tour operators and other small businesses need to get found online, turn visits
                into inquiries and spend less time on follow-ups and admin. RepoIntel helps us choose and shape
                the open-source building blocks we deliver those outcomes with — legally and sustainably.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/" className="inline-flex items-center gap-2 rounded-xl bg-crimson px-6 py-3.5 text-[15px] font-bold text-white transition hover:bg-[#c81628]">
                  Scan a repository now
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                </Link>
                <Link href="/branding" className="inline-flex items-center gap-2 rounded-xl border border-paper/25 px-6 py-3.5 text-[15px] font-bold text-paper transition hover:border-paper/60">
                  Open Our Branding
                </Link>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { c: "#F7F2EA", n: "Paper", dark: false },
                { c: "#151719", n: "Ink", dark: true },
                { c: "#24292F", n: "Slate", dark: true },
                { c: "#B60212", n: "Crimson", dark: true },
                { c: "#E7CCB1", n: "Sand", dark: false },
                { c: "#CD7C32", n: "Ochre", dark: true },
              ].map((s) => (
                <div key={s.n} className="overflow-hidden rounded-xl border border-paper/15">
                  <div className="flex h-16 items-end p-2" style={{ background: s.c }}>
                    <span className={`font-mono text-[9.5px] font-bold ${s.dark ? "text-white/75" : "text-black/60"}`}>{s.c}</span>
                  </div>
                  <div className="bg-paper/10 px-2.5 py-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-paper/85">{s.n}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
