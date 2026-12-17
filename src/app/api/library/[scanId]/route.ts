import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { libraryEntries } from "@/db/schema";
import { getLibraryEntryByScanId, getScanById } from "@/lib/server-data";

export const runtime = "nodejs";

interface LibraryPatchBody {
  collection?: string | null;
  category?: string | null;
  tags?: unknown;
  teamShared?: boolean;
  savedByName?: string | null;
  rating?: number | null;
  ourConcept?: string | null;
  ourChanges?: string | null;
  licenseMustKeep?: string | null;
  opportunities?: string | null;
}

function cleanText(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const str = String(value);
  return str.trim() ? str : null;
}

export async function PATCH(req: Request, { params }: { params: Promise<{ scanId: string }> }) {
  const { scanId } = await params;
  const scan = await getScanById(scanId);
  if (!scan) return NextResponse.json({ error: "Repository report not found." }, { status: 404 });

  const body = (await req.json().catch(() => ({}))) as LibraryPatchBody;
  const tags = Array.isArray(body.tags)
    ? body.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 24)
    : undefined;
  const rating =
    typeof body.rating === "number" ? Math.max(0, Math.min(5, Math.round(body.rating))) : body.rating === null ? null : undefined;

  const baseFields = {
    collection: cleanText(body.collection),
    category: cleanText(body.category),
    savedByName: cleanText(body.savedByName),
    ourConcept: cleanText(body.ourConcept),
    ourChanges: cleanText(body.ourChanges),
    licenseMustKeep: cleanText(body.licenseMustKeep),
    opportunities: cleanText(body.opportunities),
    updatedAt: new Date(),
  };

  const existing = await getLibraryEntryByScanId(scanId);
  if (existing) {
    const updated = await db
      .update(libraryEntries)
      .set({
        ...baseFields,
        ...(tags ? { tags } : {}),
        ...(typeof body.teamShared === "boolean" ? { teamShared: body.teamShared } : {}),
        ...(rating !== undefined ? { rating } : {}),
      })
      .where(eq(libraryEntries.scanId, scanId))
      .returning();
    return NextResponse.json({ ok: true, entry: updated[0] });
  }

  const inserted = await db
    .insert(libraryEntries)
    .values({
      scanId,
      ...baseFields,
      tags: tags ?? [],
      teamShared: body.teamShared ?? true,
      rating: rating ?? null,
    })
    .returning();
  return NextResponse.json({ ok: true, entry: inserted[0] }, { status: 201 });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ scanId: string }> }) {
  const { scanId } = await params;
  await db.delete(libraryEntries).where(eq(libraryEntries.scanId, scanId));
  return NextResponse.json({ ok: true });
}
