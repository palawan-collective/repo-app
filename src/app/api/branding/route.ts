import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { brandingSettings } from "@/db/schema";
import { DEFAULT_BRANDING, getBranding } from "@/lib/server-data";
import type { BrandColors } from "@/lib/types";

export const runtime = "nodejs";

export async function GET() {
  const branding = await getBranding();
  return NextResponse.json({ branding });
}

export async function PUT(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Partial<{
    productName: string;
    tagline: string;
    logoDataUrl: string | null;
    domain: string;
    colors: Partial<BrandColors>;
    description: string;
    rebrandingNotes: string;
  }>;

  const current = await getBranding();
  const colors: BrandColors = { ...current.colors, ...(body.colors ?? {}) };
  const logoDataUrl =
    typeof body.logoDataUrl === "string" && body.logoDataUrl.startsWith("data:image/") && body.logoDataUrl.length < 1_400_000
      ? body.logoDataUrl
      : body.logoDataUrl === null
        ? null
        : current.logoDataUrl;

  const value = {
    id: 1,
    productName: (body.productName ?? current.productName ?? DEFAULT_BRANDING.productName).toString().slice(0, 120),
    tagline: (body.tagline ?? current.tagline ?? "").toString().slice(0, 220),
    logoDataUrl,
    domain: (body.domain ?? current.domain ?? "").toString().slice(0, 160),
    colors,
    description: (body.description ?? current.description ?? "").toString().slice(0, 6000),
    rebrandingNotes: (body.rebrandingNotes ?? current.rebrandingNotes ?? "").toString().slice(0, 8000),
    updatedAt: new Date(),
  };

  await db
    .insert(brandingSettings)
    .values(value)
    .onConflictDoUpdate({
      target: brandingSettings.id,
      set: {
        productName: value.productName,
        tagline: value.tagline,
        logoDataUrl: value.logoDataUrl,
        domain: value.domain,
        colors: value.colors,
        description: value.description,
        rebrandingNotes: value.rebrandingNotes,
        updatedAt: value.updatedAt,
      },
    });

  return NextResponse.json({ ok: true, branding: await getBranding() });
}
