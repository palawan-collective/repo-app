import type { AnalysisResult, WhiteLabelAssessment, WhiteLabelLegal } from "../types";
import type { GitHubMetadata } from "../github";
import type { GitingestPythonResult } from "../gitingest";
import { buildEngineering, type EngineeringInsights } from "./engineering";
import { assessLicense } from "./licenses";
import { analyzeCosts } from "./costs";
import { buildNarrative } from "./narrative";
import type { EngineeringProfile } from "./engineering";

// Orchestrates the deterministic, evidence-based analysis pipeline.
// License / cost / white-label scoring stay rules-based for auditability;
// optional agent enrichment is layered on separately in src/lib/agent/openrouter.ts.

export interface ScanIntelligence {
  analysis: AnalysisResult;
  engineering: EngineeringInsights;
}

export function buildScanIntelligence(input: {
  meta: GitHubMetadata;
  gitingest: GitingestPythonResult;
}): ScanIntelligence {
  const { meta, gitingest } = input;
  const files = gitingest.files ?? [];
  const tree = gitingest.tree ?? null;

  const engineering = buildEngineering({ meta, tree, files });
  const license = assessLicense({
    metaLicense: meta.license,
    files,
    tree,
    owner: meta.owner,
    repo: meta.name,
    defaultBranch: meta.defaultBranch,
  });
  const costs = analyzeCosts({ files, owner: meta.owner, repo: meta.name, defaultBranch: meta.defaultBranch, homepage: meta.homepage });
  const narrative = buildNarrative({
    meta,
    eng: engineering,
    license,
    costs,
    gitingestVersion: gitingest.gitingestVersion,
    fileCount: gitingest.metrics?.worktreeFiles ?? gitingest.tree?.fileCount ?? 0,
    dirCount: gitingest.tree?.dirCount ?? 0,
  });
  const whiteLabel = scoreWhiteLabel({
    legal: license.whiteLabelLegal,
    legalScore: license.whiteLabelLegal.score,
    profile: engineering.profile,
    meta,
  });

  const analysis: AnalysisResult = {
    version: 1,
    engine: "rules",
    model: null,
    generatedAt: new Date().toISOString(),
    ...narrative,
    license,
    costs,
    whiteLabel,
    agent: { attempted: false, ok: false },
  };

  return { analysis, engineering };
}

export function buildRulesAnalysis(input: {
  meta: GitHubMetadata;
  gitingest: GitingestPythonResult;
}): AnalysisResult {
  return buildScanIntelligence(input).analysis;
}

function scoreWhiteLabel(input: {
  legal: WhiteLabelLegal;
  legalScore: number;
  profile: EngineeringProfile;
  meta: GitHubMetadata;
}): WhiteLabelAssessment {
  const { legal, legalScore, profile: p, meta } = input;

  const reasons: Array<{ label: string; score: number; detail: string }> = [];
  const add = (label: string, score: number, gained: boolean, detailYes: string, detailNo: string) => {
    reasons.push({ label, score: gained ? score : 0, detail: gained ? detailYes : detailNo });
  };

  add("Documentation", 12, Boolean(p.readme), "README captured and parsed for setup/features.", "No README detected — onboarding and handover would need authorship.");
  add("User interface", 14, p.kinds.has("web-frontend"), "Frontend/UI framework or component structure detected.", "No clear web UI — likely a library/API/CLI without a product surface.");
  add("Backend / API", 9, p.kinds.has("web-backend") || p.hasPath(/(^|\/)api\//), "Server/API structure detected.", "No obvious backend service layer.");
  add("Containerization", 12, p.hasPath(/Dockerfile/) || p.kinds.has("self-hostable"), "Docker/self-host artifacts exist for reproducible deployment.", "No Dockerfile/Compose — deployment automation must be built.");
  add("Automated tests", 9, p.kinds.has("has-tests"), "Test runner or tests/ directory present.", "No automated tests detected — risk when modifying core code.");
  add("CI pipeline", 7, p.hasPath(/^\.github\/workflows\//), "GitHub Actions workflows present.", "No CI workflows detected.");
  add("Configuration model", 7, p.hasPath(/\.env\.example/) || [...p.paths].some((x) => /config/i.test(x)), "Environment/config files indicate 12-factor style setup.", "Configuration approach is unclear from the tree.");
  add("Type safety", 5, p.hasDep("typescript") || p.paths.has("tsconfig.json"), "TypeScript/typed configuration detected.", "No TypeScript signal — refactoring safety is lower.");
  add("Developer docs", 6, p.kinds.has("documented"), "A docs/ directory exists.", "No dedicated docs/ folder.");
  add("Modular structure", 4, p.topDirs.length >= 3 || p.hasPath(/^packages\//), "Multiple top-level modules/packages suggest reusable boundaries.", "Very flat or single-purpose structure.");
  const recentlyPushed = meta.pushedAt ? Date.now() - new Date(meta.pushedAt).getTime() < 365 * 86400_000 : false;
  add("Active maintenance", 8, recentlyPushed, "Last push within the past year.", "No recent push date or stale repository — maintenance risk.");

  const technicalScore = Math.min(100, reasons.reduce((sum, r) => sum + r.score, 0));
  const technicalVerdict =
    technicalScore >= 75
      ? "Strong technical readiness"
      : technicalScore >= 55
        ? "Good foundation — productization layer needed"
        : technicalScore >= 35
          ? "Needs significant development"
          : "Early / substantial technical gaps";

  const overallScore = Math.round(legalScore * 0.5 + technicalScore * 0.5);

  let verdict: string;
  if (legalScore < 35) {
    verdict =
      legal.verdict === "Unverified"
        ? "Legally unverified — obtain permission before white-labeling"
        : "Legal constraints dominate — not a ready white-label";
  } else if (overallScore >= 72) {
    verdict = "Strong white-label candidate";
  } else if (overallScore >= 58) {
    verdict = "Promising with conditions";
  } else if (overallScore >= 45) {
    verdict = "Possible — substantial work and conditions";
  } else {
    verdict = "Weak white-label fit today";
  }

  const technicalConditions: string[] = [];
  if (!p.kinds.has("web-frontend")) technicalConditions.push("Design and build the customer-facing branded product UI.");
  if (!p.hasPath(/Dockerfile/)) technicalConditions.push("Create reproducible deployment, backup and update tooling.");
  if (!p.kinds.has("has-tests")) technicalConditions.push("Add regression tests before deep modifications.");
  technicalConditions.push("Build the MerQato branding/themе layer (name, logo, domain, colors, email and legal pages).");
  technicalConditions.push("Verify every dependency license with a full SBOM scan before redistribution.");

  const technicalGaps: string[] = [];
  reasons
    .filter((r) => r.score === 0)
    .slice(0, 5)
    .forEach((r) => technicalGaps.push(r.detail));
  technicalGaps.push("Technical readiness measures the existing codebase; it does not include go-to-market, support or operations effort.");

  return {
    legalScore,
    technicalScore,
    overallScore,
    verdict,
    legalVerdict: legal.verdict,
    technicalVerdict,
    legal,
    technicalReasons: reasons,
    conditions: [...new Set([...legal.conditions, ...technicalConditions])],
    limitations: [...new Set([...legal.limitations, ...technicalGaps])],
  };
}
