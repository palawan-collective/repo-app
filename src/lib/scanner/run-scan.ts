import { db } from "@/db";
import { scans } from "@/db/schema";
import { eq } from "drizzle-orm";
import { parseGitHubUrl, fetchGitHubMetadata, type GitHubMetadata } from "@/lib/github";
import { ensureGitingestInstalled, runGitingestScan, type GitingestPythonResult } from "@/lib/gitingest";
import { buildScanIntelligence } from "@/lib/analysis";
import { buildEvidenceBundle, getAgentSettings, runAgentEnrichment } from "@/lib/agent/openrouter";

// Scan job orchestration. A scan row is created immediately and the heavy work
// runs fire-and-forget inside the same Node process; the report page polls the
// row for stage/progress. Single-instance preview deployment makes this safe.

const running = new Set<string>();

export class ScanRequestError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "ScanRequestError";
    this.status = status;
  }
}

export interface StartScanResult {
  id: string;
  alreadyReady: boolean;
  alreadyRunning: boolean;
}

export async function startScan(rawUrl: string, force = false): Promise<StartScanResult> {
  const parsed = parseGitHubUrl(rawUrl);
  if ("error" in parsed) throw new ScanRequestError(parsed.error, 400);

  const existing = await db.select().from(scans).where(eq(scans.url, parsed.canonicalUrl)).limit(1);
  const row = existing[0];

  if (row && !force && row.status === "ready") {
    return { id: row.id, alreadyReady: true, alreadyRunning: false };
  }
  if (row && (row.status === "scanning" || row.status === "pending") && running.has(row.id)) {
    return { id: row.id, alreadyReady: false, alreadyRunning: true };
  }

  let id: string;
  if (row) {
    id = row.id;
    await db
      .update(scans)
      .set({ status: "scanning", stage: "Queued — starting scan…", progress: 3, errorMessage: null, updatedAt: new Date() })
      .where(eq(scans.id, id));
  } else {
    const inserted = await db
      .insert(scans)
      .values({
        url: parsed.canonicalUrl,
        owner: parsed.owner,
        repo: parsed.repo,
        status: "scanning",
        stage: "Queued — starting scan…",
        progress: 3,
      })
      .returning({ id: scans.id });
    id = inserted[0].id;
  }

  void executeScan(id).catch((err) => console.error("[RepoIntel scan] unhandled failure:", err));
  return { id, alreadyReady: false, alreadyRunning: false };
}

async function progress(id: string, patch: { stage?: string; progress?: number }) {
  await db.update(scans).set({ ...patch, updatedAt: new Date() }).where(eq(scans.id, id));
}

export async function executeScan(id: string): Promise<void> {
  if (running.has(id)) return;
  running.add(id);
  const started = Date.now();

  try {
    const row = (await db.select().from(scans).where(eq(scans.id, id)).limit(1))[0];
    if (!row) return;

    const parsed = parseGitHubUrl(row.url);
    if ("error" in parsed) throw new ScanRequestError(parsed.error);

    await progress(id, { stage: "Fetching repository metadata from GitHub…", progress: 12 });
    const meta = await fetchGitHubMetadata(parsed);

    await progress(id, { stage: "Preparing the Gitingest engine…", progress: 24 });
    const engineReady = await ensureGitingestInstalled();
    if (!engineReady) {
      throw new Error("The Gitingest Python engine is not available and automatic installation failed. Ensure python3 and pip are available to the server.");
    }

    await progress(id, { stage: "Cloning and reading the real directory tree with Gitingest…", progress: 44 });
    const gitingest = await runGitingestScan(meta.githubUrl);
    if (!gitingest.ok || !gitingest.tree) {
      throw new Error(gitingest.error || "Gitingest could not read this repository.");
    }

    await progress(id, { stage: "Analyzing use cases, stack, license, costs and white-label potential…", progress: 72 });
    const intelligence = buildScanIntelligence({ meta, gitingest });
    let analysis = intelligence.analysis;

    let analysisEngine: "rules" | "openrouter" = "rules";
    let agentModel: string | null = null;
    let agentError: string | null = null;
    let agentAnalyzedAt: Date | null = null;

    try {
      const agentSettings = await getAgentSettings();
      if (agentSettings.apiKey && agentSettings.model) {
        await progress(id, { stage: `Enhancing the brief with ${agentSettings.model}…`, progress: 86 });
        const bundle = buildEvidenceBundle({
          fullName: meta.fullName,
          description: meta.description,
          stars: meta.stars,
          forks: meta.forks,
          primaryLanguage: meta.primaryLanguage,
          languages: meta.languages,
          topics: meta.topics,
          licenseName: meta.license?.name ?? null,
          defaultBranch: meta.defaultBranch,
          tree: gitingest.tree,
          evidenceFiles: gitingest.files ?? [],
          analysis,
        });
        const enriched = await runAgentEnrichment({ analysis, evidenceBundle: bundle });
        analysis = enriched.analysis;
        analysisEngine = "openrouter";
        agentModel = enriched.model;
        agentAnalyzedAt = new Date();
      }
    } catch (agentErr) {
      agentError = agentErr instanceof Error ? agentErr.message : "Optional agent enrichment failed.";
      analysis = { ...analysis, agent: { attempted: true, ok: false, error: agentError } };
      console.warn("[RepoIntel scan] agent enrichment skipped:", agentError);
    }

    await progress(id, { stage: "Saving the intelligence report…", progress: 96 });

    await db
      .update(scans)
      .set({
        status: "ready",
        stage: "Complete",
        progress: 100,
        errorMessage: null,
        ...metadataPatch(meta, gitingest),
        domains: intelligence.engineering.domains,
        techStack: intelligence.engineering.techStack,
        manifests: intelligence.engineering.manifests,
        dependencyEstimate: intelligence.engineering.dependencyEstimate,
        analysis,
        analysisEngine,
        agentModel,
        agentError,
        agentAnalyzedAt,
        scanDurationMs: Date.now() - started,
        scannedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(scans.id, id));
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown scan failure.";
    console.error(`[RepoIntel scan ${id}] failed:`, message);
    await db
      .update(scans)
      .set({ status: "error", stage: "Scan failed", errorMessage: message, updatedAt: new Date() })
      .where(eq(scans.id, id))
      .catch(() => undefined);
  } finally {
    running.delete(id);
  }
}

function metadataPatch(meta: GitHubMetadata, gt: GitingestPythonResult) {
  return {
    owner: meta.owner,
    repo: meta.name,
    fullName: meta.fullName,
    name: meta.name,
    description: meta.description,
    homepage: meta.homepage,
    avatarUrl: meta.avatarUrl,
    ownerType: meta.ownerType,
    githubUrl: meta.githubUrl,
    stars: meta.stars,
    forks: meta.forks,
    openIssues: meta.openIssues,
    subscribers: meta.subscribers,
    primaryLanguage: meta.primaryLanguage,
    languages: meta.languages,
    licenseKey: meta.license?.key ?? null,
    licenseName: meta.license?.name ?? null,
    licenseSpdxId: meta.license?.spdxId ?? null,
    defaultBranch: meta.defaultBranch,
    topics: meta.topics,
    archived: meta.archived,
    isFork: meta.isFork,
    githubSizeKb: meta.sizeKb,
    downloadBytes: meta.sizeKb ? meta.sizeKb * 1024 : gt.metrics?.gitBytes ?? null,
    gitBytes: gt.metrics?.gitBytes ?? null,
    worktreeBytes: gt.metrics?.worktreeBytes ?? null,
    installedBytes: gt.metrics?.installedBytes ?? null,
    lastPushedAt: meta.pushedAt ? new Date(meta.pushedAt) : null,
    ghUpdatedAt: meta.updatedAt ? new Date(meta.updatedAt) : null,
    ghCreatedAt: meta.createdAt ? new Date(meta.createdAt) : null,
    headCommitSha: gt.git?.headCommitSha || gt.commit || null,
    headCommitDate: gt.git?.headCommitDate ? new Date(gt.git.headCommitDate) : null,
    gitingestSummary: gt.summary ?? null,
    gitingestVersion: gt.gitingestVersion ?? null,
    tree: gt.tree ?? null,
    treeText: gt.treeText ?? null,
    evidenceFiles: gt.files ?? [],
    fileCount: gt.tree?.fileCount ?? gt.metrics?.worktreeFiles ?? 0,
    dirCount: gt.tree?.dirCount ?? 0,
  };
}
