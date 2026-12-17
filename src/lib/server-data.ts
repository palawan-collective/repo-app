import { db } from "@/db";
import { brandingSettings, libraryEntries, scans, type LibraryEntry, type Scan } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import type { BrandingData } from "@/lib/types";

// Server-side data access used by Server Components and route handlers.

export async function getScanById(id: string): Promise<Scan | null> {
  if (!id) return null;
  const rows = await db.select().from(scans).where(eq(scans.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function getLibraryEntryByScanId(scanId: string): Promise<LibraryEntry | null> {
  const rows = await db.select().from(libraryEntries).where(eq(libraryEntries.scanId, scanId)).limit(1);
  return rows[0] ?? null;
}

export interface LibraryRow {
  scan: Scan;
  entry: LibraryEntry;
}

export async function getLibraryRows(): Promise<LibraryRow[]> {
  return db
    .select({ scan: scans, entry: libraryEntries })
    .from(libraryEntries)
    .innerJoin(scans, eq(libraryEntries.scanId, scans.id))
    .orderBy(desc(libraryEntries.updatedAt));
}

export async function getRecentReadyScans(limit = 6): Promise<Scan[]> {
  return db.select().from(scans).where(eq(scans.status, "ready")).orderBy(desc(scans.scannedAt)).limit(limit);
}

export async function getScanStats(): Promise<{ totalScans: number; saved: number; ready: number; totalStars: number }> {
  const all = await db.select({ id: scans.id, status: scans.status, stars: scans.stars }).from(scans);
  const savedRows = await db.select({ id: libraryEntries.id }).from(libraryEntries);
  return {
    totalScans: all.length,
    saved: savedRows.length,
    ready: all.filter((s) => s.status === "ready").length,
    totalStars: all.reduce((sum, s) => sum + (s.stars ?? 0), 0),
  };
}

export const DEFAULT_BRANDING: BrandingData = {
  productName: "RepoIntel",
  tagline: "GitHub Repository Intelligence & Opportunity Library",
  logoDataUrl: null,
  domain: "repointel.merqato.digital",
  colors: {
    paper: "#F7F2EA",
    ink: "#151719",
    slate: "#24292F",
    crimson: "#B60212",
    sand: "#E7CCB1",
    ochre: "#CD7C32",
  },
  description:
    "RepoIntel is the MerQato Digital research studio for understanding open-source GitHub projects before we build on them: scan, understand, evaluate license and hidden costs, then save the opportunities worth developing into our own products and client services.",
  rebrandingNotes:
    "Proposed direction: editorial research-dossier aesthetic on MerQato paper and ink, with Crimson actions. Wordmark set in Open Sans Condensed Bold; body in Open Sans; short editorial accents in serif italic. Replace upstream project names/logos in any white-label derivative; retain all required attribution and LICENSE/NOTICE notices. Validate domains, trademarks and dependency licenses before launch.",
};

export async function getBranding(): Promise<BrandingData> {
  const rows = await db.select().from(brandingSettings).where(eq(brandingSettings.id, 1)).limit(1);
  const row = rows[0];
  if (!row) return DEFAULT_BRANDING;
  return {
    productName: row.productName ?? DEFAULT_BRANDING.productName,
    tagline: row.tagline ?? DEFAULT_BRANDING.tagline,
    logoDataUrl: row.logoDataUrl ?? null,
    domain: row.domain ?? DEFAULT_BRANDING.domain,
    colors: { ...DEFAULT_BRANDING.colors, ...(row.colors ?? {}) },
    description: row.description ?? DEFAULT_BRANDING.description,
    rebrandingNotes: row.rebrandingNotes ?? DEFAULT_BRANDING.rebrandingNotes,
  };
}
