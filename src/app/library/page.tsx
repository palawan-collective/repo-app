import Link from "next/link";
import { getLibraryRows } from "@/lib/server-data";
import { LibraryClient } from "@/components/library/LibraryClient";

export const dynamic = "force-dynamic";

export const metadata = { title: "Repository Library" };

export default async function LibraryPage() {
  const rows = await getLibraryRows();

  return (
    <div className="wrap py-12 lg:py-16">
      <div className="flex flex-col gap-6 border-b border-line pb-9 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <p className="eyebrow flex items-center gap-2.5">
            <span className="inline-block h-[3px] w-8 bg-crimson" />
            Team sharing · Opportunity Library
          </p>
          <h1 className="h-display mt-3 text-[40px] uppercase sm:text-[54px]">
            Saved <span className="serif-accent normal-case text-crimson">repository</span> library
          </h1>
          <p className="mt-4 text-[15px] leading-[1.75] text-ink-soft">
            Our permanent research shelf for useful, popular and emerging open-source projects — searchable,
            tagged and connected to every full report, link and rebranding note.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <div className="card-flat px-5 py-3 text-center">
            <p className="font-display text-[28px] font-bold leading-none text-crimson">{rows.length}</p>
            <p className="mt-1 text-[10px] font-extrabold uppercase tracking-[0.18em] text-muted">Saved reports</p>
          </div>
          <Link href="/" className="btn-primary">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M5 12h14" /></svg>
            Scan new
          </Link>
        </div>
      </div>

      <LibraryClient rows={rows} />
    </div>
  );
}
