import type { Scan } from "@/db/schema";

// Domain types for the cross-repository Workstation.

export interface MergedRepoInfo {
  fullName: string;
  role: string; // "source" | "primary"
  languageBar: Array<{ name: string; percent: number; color: string }>;
  stars: number;
  license: string | null;
  primaryLanguage: string | null;
}

export interface CombinedLanguage {
  name: string;
  bytes: number;
  files: number;
  percent: number;
  color: string;
  sources: string[];
}

export interface CombinedStackItem {
  name: string;
  version: string | null;
  sources: string[];
  category: string;
}

export interface CombinedUseCase {
  title: string;
  description: string;
  sources: string[];
  themes: string[];
  priority: number;
}

export interface CodeMapRow {
  repo: string;
  type: "directory" | "manifest" | "root-file";
  path: string;
  role: string;
  action: "Adopt as-is" | "Adapt / integrate" | "Rework" | "Review" | "Reconcile";
  note: string;
  files: number;
  bytes: number;
}

export interface LicensePosture {
  repo: string;
  license: string;
  category: "permissive" | "weak-copyleft" | "strong-copyleft" | "network-copyleft" | "source-available" | "public-domain" | "proprietary" | "unknown";
  legalScore: number;
  verdict: string;
}

export interface CombinedCost {
  id: string;
  title: string;
  severity: string;
  category: string;
  sources: string[];
}

export interface MergedProjectIdentity {
  name: string;
  tagline: string;
  purpose: string;
  audience: string;
  architecture: string[];
  stackSummary: string;
  counts: {
    repos: number;
    files: number;
    stars: number;
    languages: number;
    languagesBytes: number;
  };
}

export interface WorkstationBrief {
  identity: MergedProjectIdentity;
  repos: MergedRepoInfo[];
  languages: CombinedLanguage[];
  stack: CombinedStackItem[];
  useCases: CombinedUseCase[];
  codeMap: CodeMapRow[];
  plan: Array<{ step: number; title: string; detail: string }>;
  licenses: LicensePosture[];
  licenseVerdict: string;
  costs: CombinedCost[];
  keywords: string[];
  generatedAt: string;
  sourceScans: Array<{
    fullName: string;
    stars: number;
    description: string | null;
    primaryLanguage: string | null;
    license: string;
    purpose: string | null;
  }>;
}
