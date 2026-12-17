import { notFound } from "next/navigation";
import Link from "next/link";
import { getWorkstation, getAvailableReadyScans } from "@/lib/workstation/server-data";
import { getChatMessages } from "@/lib/workstation/chat";
import { GoalBlock } from "@/components/workstation/GoalBlock";
import { buildWorkstationBrief } from "@/lib/workstation/merge";
import { WorkstationDetail } from "@/components/workstation/WorkstationDetail";
import { WorkstationEmpty } from "@/components/workstation/WorkstationEmpty";

export const dynamic = "force-dynamic";
export const metadata = { title: "Workstation" };

export default async function WorkstationDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await getWorkstation(id);
  if (!data) notFound();

  const { workstation, repos, entries } = data;
  const chatMessages = await getChatMessages(id);
  const ids = repos.map((r) => r.scanId);
  const availableAll = await getAvailableReadyScans(ids);
  const available = availableAll.filter((s) => !ids.includes(s.id)).slice(0, 60).map((s) => ({
    id: s.id,
    fullName: s.fullName ?? s.url,
    owner: s.owner,
    stars: s.stars ?? 0,
    description: s.description,
    primaryLanguage: s.primaryLanguage,
    languagesCount: (s.languages ?? []).length,
  }));

  const roles: Record<string, string> = Object.fromEntries(repos.map((r) => [r.scan.fullName ?? r.scan.url, r.role]));
  const brief = repos.length > 0 ? buildWorkstationBrief({ workstationName: workstation.name, description: workstation.description, scans: repos.map((r) => r.scan), roles }) : null;

  const slimRepos = repos.map((r) => ({
    scanId: r.scanId,
    role: r.role,
    fullName: r.scan.fullName ?? r.scan.url,
    owner: r.scan.owner,
    repo: r.scan.repo,
    stars: r.scan.stars ?? 0,
    primaryLanguage: r.scan.primaryLanguage,
    license: r.scan.licenseSpdxId ?? r.scan.licenseName ?? "Unknown",
    description: r.scan.description,
  }));

  return (
    <div className="wrap py-10 lg:py-14">
      <Link href="/workstation" className="mb-5 inline-flex items-center gap-2 text-[12px] font-extrabold uppercase tracking-[0.18em] text-muted transition hover:text-crimson">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6M19 12H3" /></svg>
        All workstations
      </Link>

      <header className="mb-8 border-b border-line pb-7">
        <p className="eyebrow">Combined-code project · live extraction</p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-3xl">
            <h1 className="h-display text-[38px] uppercase leading-[1.02] sm:text-[52px]">{workstation.name}</h1>
            {workstation.description && <p className="mt-3 text-[15px] leading-[1.75] text-ink-soft">{workstation.description}</p>}
          </div>
          <div className="flex items-center gap-2">
            <span className="chip">{repos.length} repo{repos.length !== 1 ? "s" : ""}</span>
            <span className="chip">{entries.length} log entr{entries.length === 1 ? "y" : "ies"}</span>
          </div>
        </div>
      </header>

      <div className="mb-7">
        <GoalBlock workstationId={workstation.id} goal={workstation.goal} />
      </div>

      {repos.length === 0 ? (
        <WorkstationEmpty workstationId={workstation.id} workstationName={workstation.name} availableScans={available} />
      ) : (
        <WorkstationDetail
          workstationId={workstation.id}
          workstationName={workstation.name}
          repos={slimRepos}
          entries={entries}
          availableScans={available}
          brief={brief as ReturnType<typeof buildWorkstationBrief>}
          synthesis={(workstation.synthesis ?? null) as import("@/lib/workstation/synthesis").WorkstationSynthesis | null}
          chatMessages={chatMessages}
        />
      )}
    </div>
  );
}
