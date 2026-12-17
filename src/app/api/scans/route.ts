import { NextResponse, type NextRequest } from "next/server";
import { ScanRequestError, startScan } from "@/lib/scanner/run-scan";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as { url?: string; force?: boolean };
    const result = await startScan(String(body.url ?? ""), Boolean(body.force));
    return NextResponse.json(result);
  } catch (error) {
    const status = error instanceof ScanRequestError ? error.status : 500;
    const message = error instanceof Error ? error.message : "Could not start the repository scan.";
    return NextResponse.json({ error: message }, { status });
  }
}
