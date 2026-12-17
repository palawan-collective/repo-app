import { notFound } from "next/navigation";
import { getBranding, getLibraryEntryByScanId, getScanById } from "@/lib/server-data";
import { ScanRunner } from "@/components/report/ScanRunner";
import { ReportClient } from "@/components/report/ReportClient";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const scan = await getScanById(id);
  return { title: scan?.fullName ? `${scan.fullName} — Repository Report` : "Repository Report" };
}

export default async function RepoReportPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const { tab } = await searchParams;
  const scan = await getScanById(id);
  if (!scan) notFound();

  if (scan.status !== "ready" || !scan.analysis || !scan.tree) {
    return <ScanRunner initialScan={scan} />;
  }

  const [entry, branding] = await Promise.all([getLibraryEntryByScanId(id), getBranding()]);
  return <ReportClient scan={scan} entry={entry} branding={branding} initialTab={tab} />;
}
