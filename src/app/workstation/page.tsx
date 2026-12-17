import Link from "next/link";
import { getAllWorkstations } from "@/lib/workstation/server-data";
import { WorkstationManager } from "@/components/workstation/WorkstationManager";
import type { Workstation } from "@/db/schema";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Workstation — Merged Project Workspace" };

export default async function WorkstationListPage() {
  const rows = await getAllWorkstations();

  // Count repos per workstation
  const { db } = await import("@/db");
  const { workstationRepos, workstationEntries } = await import("@/db/schema");
  const { eq } = await import("drizzle-orm");
  const stats = await Promise.all(
    rows.map(async (w) => {
      const [rs, es] = await Promise.all([
        db.select({ id: workstationRepos.id }).from(workstationRepos).where(eq(workstationRepos.workstationId, w.id)),
        db.select({ id: workstationEntries.id }).from(workstationEntries).where(eq(workstationEntries.workstationId, w.id)),
      ]);
      return { id: w.id, repos: rs.length, entries: es.length };
    }),
  );

  return (
    <div className="wrap py-12 lg:py-16">
      <div className="border-b border-line pb-9">
        <p className="eyebrow flex items-center gap-2.5"><span className="inline-block h-[3px] w-8 bg-crimson" /> Workstations · Combined-code projects</p>
        <h1 className="h-display mt-3 text-[40px] uppercase sm:text-[54px]">Work<span className="text-crimson">station</span></h1>
        <p className="mt-4 max-w-3xl text-[15px] leading-[1.75] text-ink-soft">
          Paste several similar repositories into one workspace to pull their code apart — extract stack, languages,
          use cases and the combination plan — and see what one merged project could become: a shared architecture,
          one use-case map, one license and cost verdict, a full code map, a notes/image log and an exportable brief.
        </p>
      </div>

      <WorkstationManager workstations={rows} stats={stats} />
    </div>
  );
}
