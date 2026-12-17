// Shared domain types for RepoIntel.
// These plain serializable interfaces are used by the DB schema, API routes and client components.

export type ScanStatus = "pending" | "scanning" | "ready" | "error";

export interface LanguageStat {
  name: string;
  bytes: number;
  percent: number;
}

export interface TreeNode {
  name: string;
  /** POSIX-style path relative to the repository root. Empty string for the synthetic root. */
  path: string;
  type: "file" | "directory" | "symlink";
  size?: number;
  fileCount?: number;
  dirCount?: number;
  children?: TreeNode[];
}

export interface EvidenceFile {
  path: string;
  size: number;
  kind: string;
  content: string;
}

export interface DomainInfo {
  domain: string;
  url: string;
  kind: "official" | "docs" | "demo" | "package" | "community" | "discovered";
  source: string;
}

export interface TechItem {
  name: string;
  category: string;
  version?: string;
  evidence: string;
}

export interface TechCategory {
  id: string;
  label: string;
  items: TechItem[];
}

export interface ManifestInfo {
  kind: string;
  path: string;
  name?: string;
}

export interface DependencyEstimate {
  ecosystem: string;
  directDependencies: number;
  note: string;
  minBytes?: number;
  maxBytes?: number;
}

export interface EvidenceRef {
  path: string;
  excerpt?: string;
  url?: string;
}

export interface UseCase {
  title: string;
  description: string;
  evidence: EvidenceRef[];
}

export interface Audience {
  name: string;
  why: string;
}

export interface MerqatoUse {
  title: string;
  detail: string;
  groundedIn: string[];
}

export interface ProductOpportunity {
  title: string;
  detail: string;
  complexity: "Low" | "Medium" | "High";
  basis: string;
}

export interface Improvement {
  title: string;
  detail: string;
  effort: "S" | "M" | "L";
  trigger: string;
}

export interface ReusablePart {
  part: string;
  detail: string;
  licenseNote?: string;
}

export interface BuildNeed {
  part: string;
  detail: string;
}

export interface Capability {
  capability: string;
  evidence: string;
}

export interface NewIdea {
  idea: string;
  detail: string;
}

export type LicenseCategory =
  | "permissive"
  | "weak-copyleft"
  | "strong-copyleft"
  | "network-copyleft"
  | "source-available"
  | "public-domain"
  | "proprietary"
  | "unknown";

export interface LicenseRight {
  label: string;
  allowed: boolean | "conditional";
  note: string;
}

export interface WhiteLabelLegal {
  verdict: "Favorable" | "Conditional" | "Restrictive" | "Unverified";
  score: number;
  summary: string;
  conditions: string[];
  limitations: string[];
}

export interface LicenseAssessment {
  spdxId: string | null;
  name: string;
  category: LicenseCategory;
  confidence: "high" | "medium" | "low";
  plainEnglish: string;
  rights: LicenseRight[];
  obligations: string[];
  restrictions: string[];
  attributionRequired: boolean;
  attributionText?: string;
  whiteLabelLegal: WhiteLabelLegal;
  evidence: EvidenceRef[];
}

export type CostCategory =
  | "paid-api-required"
  | "optional-paid-integration"
  | "self-hosted-infrastructure"
  | "hosted-enterprise"
  | "usage-based-service"
  | "credential-needed"
  | "unverifiable";

export interface CostFinding {
  id: string;
  category: CostCategory;
  severity: "critical" | "warning" | "info";
  title: string;
  detail: string;
  evidence: EvidenceRef[];
  sourceLinks: { label: string; url: string }[];
  confidence: "verified-in-repo" | "inferred" | "unverifiable";
}

export interface CostAssessment {
  findings: CostFinding[];
  requiredPaidServices: string[];
  optionalServices: string[];
  selfHostable: string[];
  unverifiable: string[];
  summary: string;
}

export interface TechnicalReason {
  label: string;
  score: number;
  detail: string;
}

export interface WhiteLabelAssessment {
  legalScore: number;
  technicalScore: number;
  overallScore: number;
  verdict: string;
  legalVerdict: string;
  technicalVerdict: string;
  legal: WhiteLabelLegal;
  technicalReasons: TechnicalReason[];
  conditions: string[];
  limitations: string[];
}

export interface SafetyAssessment {
  kind: "authorized-security-testing" | "dual-use-security" | "standard";
  headline: string;
  summary: string;
  projectDisclaimer?: { quote: string; source: string; url?: string };
  legal: string[];
  operational: string[];
  merqatoBoundary: string[];
}

export interface AnalysisResult {
  version: number;
  engine: "rules" | "openrouter";
  model?: string | null;
  generatedAt: string;
  safety?: SafetyAssessment | null;
  elevatorPitch: string;
  whatItDoes: string;
  problemSolved: string;
  useCases: UseCase[];
  audiences: Audience[];
  merqatoUses: MerqatoUse[];
  productOpportunities: ProductOpportunity[];
  improvements: Improvement[];
  reusableParts: ReusablePart[];
  needsDevelopment: BuildNeed[];
  existingCapabilities: Capability[];
  newIdeas: NewIdea[];
  license: LicenseAssessment;
  costs: CostAssessment;
  whiteLabel: WhiteLabelAssessment;
  keywords: string[];
  evidenceNotes: string[];
  agent?: {
    attempted: boolean;
    ok: boolean;
    model?: string;
    error?: string;
    enriched?: string[];
  };
}

export interface BrandColors {
  paper: string;
  ink: string;
  slate: string;
  crimson: string;
  sand: string;
  ochre: string;
}

export interface BrandingData {
  productName: string;
  tagline: string;
  logoDataUrl: string | null;
  domain: string;
  colors: BrandColors;
  description: string;
  rebrandingNotes: string;
}

export interface AgentSettings {
  baseUrl: string;
  apiKey: string;
  model: string;
  hasKey?: boolean;
  keySource?: "db" | "env" | null;
}

export interface OpenRouterModel {
  id: string;
  name: string;
  free: boolean;
  contextLength?: number;
}
