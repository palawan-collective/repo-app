import { db } from "@/db";
import { workstations, workstationRepos, workstationEntries, type Workstation, type WorkstationEntry, type WorkstationRepo } from "@/db/schema";
import { scans } from "@/db/schema";
import { and, desc, eq } from "drizzle-orm";

export async function getAllWorkstations(): Promise<Workstation[]> {
  return db.select().from(workstations).orderBy(desc(workstations.updatedAt));
}

export interface WorkstationWithChildren {
  workstation: Workstation;
  repos: Array<WorkstationRepo & { scan: typeof scans.$inferSelect }>;
  entries: WorkstationEntry[];
}

export async function getWorkstation(id: string): Promise<WorkstationWithChildren | null> {
  const rows = await db.select().from(workstations).where(eq(workstations.id, id)).limit(1);
  const workstation = rows[0];
  if (!workstation) return null;
  const repos = await db
    .select({ repo: workstationRepos, scan: scans })
    .from(workstationRepos)
    .innerJoin(scans, eq(workstationRepos.scanId, scans.id))
    .where(eq(workstationRepos.workstationId, id));
  const entries = await db
    .select()
    .from(workstationEntries)
    .where(eq(workstationEntries.workstationId, id))
    .orderBy(desc(workstationEntries.createdAt));
  return {
    workstation,
    repos: repos.map((r) => ({ ...r.repo, scan: r.scan })),
    entries,
  };
}

export async function createWorkstation(name: string, description: string | null): Promise<Workstation> {
  const inserted = await db.insert(workstations).values({ name, description }).returning();
  return inserted[0];
}

export async function updateWorkstation(id: string, patch: { name?: string; description?: string | null; goal?: string | null }): Promise<Workstation | null> {
  const updated = await db
    .update(workstations)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(workstations.id, id))
    .returning();
  return updated[0] ?? null;
}

export async function deleteWorkstation(id: string): Promise<void> {
  await db.delete(workstations).where(eq(workstations.id, id));
}

export async function addScanToWorkstation(workstationId: string, scanId: string, role = "source"): Promise<void> {
  await db
    .insert(workstationRepos)
    .values({ workstationId, scanId, role })
    .onConflictDoNothing({ target: [workstationRepos.workstationId, workstationRepos.scanId] });
  await db.update(workstations).set({ updatedAt: new Date() }).where(eq(workstations.id, workstationId));
}

export async function removeScanFromWorkstation(workstationId: string, scanId: string): Promise<void> {
  await db.delete(workstationRepos).where(and(eq(workstationRepos.workstationId, workstationId), eq(workstationRepos.scanId, scanId)));
  await db.update(workstations).set({ updatedAt: new Date() }).where(eq(workstations.id, workstationId));
}

export async function setScanRole(workstationId: string, scanId: string, role: string): Promise<void> {
  await db.update(workstationRepos).set({ role }).where(and(eq(workstationRepos.workstationId, workstationId), eq(workstationRepos.scanId, scanId)));
  await db.update(workstations).set({ updatedAt: new Date() }).where(eq(workstations.id, workstationId));
}

export async function addEntry(workstationId: string, entry: { kind: "note" | "image"; body?: string | null; caption?: string | null; imageDataUrl?: string | null; author: string }) {
  const inserted = await db.insert(workstationEntries).values({
    workstationId,
    kind: entry.kind,
    body: entry.body ?? null,
    caption: entry.caption ?? null,
    imageDataUrl: entry.imageDataUrl ?? null,
    author: entry.author,
  }).returning();
  await db.update(workstations).set({ updatedAt: new Date() }).where(eq(workstations.id, workstationId));
  return inserted[0];
}

export async function deleteEntry(workstationId: string, entryId: string): Promise<void> {
  await db.delete(workstationEntries).where(and(eq(workstationEntries.workstationId, workstationId), eq(workstationEntries.id, entryId)));
  await db.update(workstations).set({ updatedAt: new Date() }).where(eq(workstations.id, workstationId));
}

export async function getAvailableReadyScans(excludeIds: string[] = []) {
  return db
    .select()
    .from(scans)
    .where(eq(scans.status, "ready"))
    .orderBy(desc(scans.scannedAt));
}

export async function countWorkstationRepos(workstationId: string): Promise<number> {
  const rows = await db.select().from(workstationRepos).where(eq(workstationRepos.workstationId, workstationId));
  return rows.length;
}
