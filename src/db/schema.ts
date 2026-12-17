import {
  boolean,
  bigint,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type {
  AnalysisResult,
  BrandColors,
  DependencyEstimate,
  DomainInfo,
  EvidenceFile,
  LanguageStat,
  ManifestInfo,
  TechCategory,
  TreeNode,
} from "../lib/types";

// One row per scanned GitHub repository. Scans are cached intelligence reports;
// a repository only enters the team library once it is saved (library_entries).
export const scans = pgTable(
  "scans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    url: text("url").notNull().unique(),
    owner: text("owner").notNull(),
    repo: text("repo").notNull(),
    status: text("status", { enum: ["pending", "scanning", "ready", "error"] })
      .notNull()
      .default("pending"),
    stage: text("stage"),
    progress: integer("progress").notNull().default(0),
    errorMessage: text("error_message"),

    // GitHub metadata
    fullName: text("full_name"),
    name: text("name"),
    description: text("description"),
    homepage: text("homepage"),
    avatarUrl: text("avatar_url"),
    ownerType: text("owner_type"),
    githubUrl: text("github_url"),
    stars: integer("stars").notNull().default(0),
    forks: integer("forks").notNull().default(0),
    openIssues: integer("open_issues").notNull().default(0),
    subscribers: integer("subscribers").notNull().default(0),
    primaryLanguage: text("primary_language"),
    languages: jsonb("languages")
      .$type<LanguageStat[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    licenseKey: text("license_key"),
    licenseName: text("license_name"),
    licenseSpdxId: text("license_spdx_id"),
    defaultBranch: text("default_branch"),
    topics: jsonb("topics")
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    archived: boolean("archived").notNull().default(false),
    isFork: boolean("is_fork").notNull().default(false),
    githubSizeKb: integer("github_size_kb"),
    downloadBytes: bigint("download_bytes", { mode: "number" }),
    gitBytes: bigint("git_bytes", { mode: "number" }),
    worktreeBytes: bigint("worktree_bytes", { mode: "number" }),
    installedBytes: bigint("installed_bytes", { mode: "number" }),
    dependencyEstimate: jsonb("dependency_estimate").$type<DependencyEstimate | null>(),
    lastPushedAt: timestamp("last_pushed_at", { withTimezone: true }),
    ghUpdatedAt: timestamp("gh_updated_at", { withTimezone: true }),
    ghCreatedAt: timestamp("gh_created_at", { withTimezone: true }),
    headCommitSha: text("head_commit_sha"),
    headCommitDate: timestamp("head_commit_date", { withTimezone: true }),

    // Gitingest output
    gitingestSummary: text("gitingest_summary"),
    gitingestVersion: text("gitingest_version"),
    tree: jsonb("tree").$type<TreeNode | null>(),
    treeText: text("tree_text"),
    evidenceFiles: jsonb("evidence_files")
      .$type<EvidenceFile[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    fileCount: integer("file_count").notNull().default(0),
    dirCount: integer("dir_count").notNull().default(0),

    // Derived intelligence
    domains: jsonb("domains")
      .$type<DomainInfo[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    techStack: jsonb("tech_stack")
      .$type<TechCategory[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    manifests: jsonb("manifests")
      .$type<ManifestInfo[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    analysis: jsonb("analysis").$type<AnalysisResult | null>(),
    analysisEngine: text("analysis_engine").notNull().default("rules"),
    agentModel: text("agent_model"),
    agentAnalyzedAt: timestamp("agent_analyzed_at", { withTimezone: true }),
    agentError: text("agent_error"),
    scanDurationMs: integer("scan_duration_ms"),
    scannedAt: timestamp("scanned_at", { withTimezone: true }),

    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("scans_status_idx").on(table.status),
    index("scans_stars_idx").on(table.stars),
    index("scans_owner_repo_idx").on(table.owner, table.repo),
  ],
);

export const libraryEntries = pgTable("library_entries", {
  id: uuid("id").primaryKey().defaultRandom(),
  scanId: uuid("scan_id")
    .notNull()
    .unique()
    .references(() => scans.id, { onDelete: "cascade" }),

  collection: text("collection"),
  category: text("category"),
  tags: jsonb("tags")
    .$type<string[]>()
    .notNull()
    .default(sql`'[]'::jsonb`),
  teamShared: boolean("team_shared").notNull().default(true),
  savedByName: text("saved_by_name"),
  rating: integer("rating"),

  // Per-repository branding / development workspace
  ourConcept: text("our_concept"),
  ourChanges: text("our_changes"),
  licenseMustKeep: text("license_must_keep"),
  opportunities: text("opportunities"),

  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// Singleton "Our Branding" workspace row (id = 1).
export const brandingSettings = pgTable("branding_settings", {
  id: integer("id").primaryKey().default(1),
  productName: text("product_name").notNull().default("RepoIntel"),
  tagline: text("tagline"),
  logoDataUrl: text("logo_data_url"),
  domain: text("domain"),
  colors: jsonb("colors").$type<BrandColors>(),
  description: text("description"),
  rebrandingNotes: text("rebranding_notes"),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// Simple key/value settings store (OpenRouter config, team profile).
export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<Record<string, unknown>>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// A named cross-repository workspace: a set of similar repos analyzed together,
// plus an activity log (notes + images) and an exportable merged "output".
export const workstations = pgTable(
  "workstations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    description: text("description"),
    goal: text("goal"),
    synthesis: jsonb("synthesis").$type<unknown>(),
    synthesisAt: timestamp("synthesis_at", { withTimezone: true }),
    synthesisModel: text("synthesis_model"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("workstations_created_idx").on(t.createdAt)],
);

export const workstationRepos = pgTable(
  "workstation_repos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workstationId: uuid("workstation_id")
      .notNull()
      .references(() => workstations.id, { onDelete: "cascade" }),
    scanId: uuid("scan_id")
      .notNull()
      .references(() => scans.id, { onDelete: "cascade" }),
    role: text("role").notNull().default("source"),
    addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("workstation_repos_unique").on(t.workstationId, t.scanId)],
);

export const workstationChatMessages = pgTable("workstation_chat_messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  workstationId: uuid("workstation_id")
    .notNull()
    .references(() => workstations.id, { onDelete: "cascade" }),
  role: text("role").notNull(), // "user" | "assistant"
  content: text("content").notNull().default(""),
  images: jsonb("images").$type<Array<{ dataUrl: string; caption?: string }>>().notNull().default(sql`'[]'::jsonb`),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const workstationEntries = pgTable("workstation_entries", {
  id: uuid("id").primaryKey().defaultRandom(),
  workstationId: uuid("workstation_id")
    .notNull()
    .references(() => workstations.id, { onDelete: "cascade" }),
  kind: text("kind").notNull().default("note"), // "note" | "image"
  body: text("body"),
  caption: text("caption"),
  imageDataUrl: text("image_data_url"),
  author: text("author").notNull().default("MerQato team"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Workstation = typeof workstations.$inferSelect;
export type WorkstationChatMessage = typeof workstationChatMessages.$inferSelect;
export type WorkstationRepo = typeof workstationRepos.$inferSelect;
export type WorkstationEntry = typeof workstationEntries.$inferSelect;

export type Scan = typeof scans.$inferSelect;
export type NewScan = typeof scans.$inferInsert;
export type LibraryEntry = typeof libraryEntries.$inferSelect;
export type BrandingRow = typeof brandingSettings.$inferSelect;
export type AppSettingRow = typeof appSettings.$inferSelect;
