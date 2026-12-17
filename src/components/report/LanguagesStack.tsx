import type { Scan } from "@/db/schema";
import type { TechCategory } from "@/lib/types";
import { buildAlsoFound, buildLanguageRows } from "@/lib/language-ui";
import { formatBytes, cn } from "@/lib/format";

// Visual replica of the MerQato "LANGUAGES & TECHNOLOGY STACK" dossier block.
// Left: GitHub Linguist percentages + file counts from the real Gitingest tree.
// Right: canonical, versioned stack pills grouped like the reference design.

type GroupId = "framework" | "runtime" | "database" | "ui" | "infrastructure" | "library" | "build";

const GROUP_ORDER: Array<{ id: GroupId; label: string }> = [
  { id: "framework", label: "Framework" },
  { id: "runtime", label: "Runtime" },
  { id: "database", label: "Database" },
  { id: "ui", label: "UI" },
  { id: "infrastructure", label: "Infrastructure" },
  { id: "library", label: "Library" },
  { id: "build", label: "Build Tool" },
];

const UI_NAMES = new Set(["react", "react dom", "tailwind css", "lucide icons", "radix ui", "shadcn/ui", "framer motion", "gsap", "headless ui", "mui", "chakra ui", "vue.js", "svelte", "angular", "svelte"]);
const BUILD_NAMES = new Set(["typescript", "vite", "webpack", "esbuild", "rollup", "turbopack", "swc", "babel", "eslint", "prettier", "postcss", "turbo", "nx", "gradle", "maven"]);
const INFRA_NAMES = new Set(["docker", "docker compose", "github actions", "github actions ci", "kubernetes", "terraform", "vercel", "netlify", "cloudflare", "fly.io", "render", "railway", "nginx", "caddy", "helm"]);
const RUNTIME_NAMES = new Set(["node.js", "go", "python", "rust", "java (jvm)", "java", "ruby", "php", ".net", "c++", "c", "kotlin", "swift", "scala"]);
const FRAMEWORK_NAMES = new Set(["next.js", "nuxt", "sveltekit", "astro", "remix", "express", "fastify", "koa", "nestjs", "hono", "elysia", "fastapi", "django", "flask", "ruby on rails", "laravel", "symfony", "gin", "fiber", "actix web", "axum", "spring boot", "spring"]);
const DATABASE_HINT = /postgres|mysql|maria|mongo|redis|sqlite|elastic|neo4j|cassandra|dynamo|supabase|firebase|prisma|drizzle|typeorm|sequelize|mongoose|sqlalchemy|orm|database|storage|qdrant|weaviate|chroma|pinecone|influx/i;

function classifyName(rawName: string, sourceCategory?: string): GroupId {
  const name = rawName.toLowerCase().trim();
  if (UI_NAMES.has(name)) return "ui";
  if (BUILD_NAMES.has(name)) return "build";
  if (INFRA_NAMES.has(name)) return "infrastructure";
  if (RUNTIME_NAMES.has(name)) return "runtime";
  if (FRAMEWORK_NAMES.has(name)) return "framework";
  if (DATABASE_HINT.test(name) || (sourceCategory ?? "").toLowerCase().includes("data")) return "database";
  if ((sourceCategory ?? "").toLowerCase().includes("infrastructure") || (sourceCategory ?? "").toLowerCase().includes("devops")) return "infrastructure";
  if ((sourceCategory ?? "").toLowerCase().includes("runtime") || (sourceCategory ?? "").toLowerCase().includes("language")) return "runtime";
  return "library";
}

const LABEL_TO_PACKAGE: Record<string, string> = {
  "Next.js": "next",
  React: "react",
  "React DOM": "react-dom",
  "Tailwind CSS": "tailwindcss",
  "Lucide icons": "lucide-react",
  "TanStack Query": "@tanstack/react-query",
  Zustand: "zustand",
  TypeScript: "typescript",
  Vite: "vite",
};

function cleanVersion(v: unknown): string | null {
  if (!v || typeof v !== "string") return null;
  const cleaned = v.replace(/^[\^~>=<\s]+/, "").split(" ")[0];
  return cleaned || null;
}

interface Pill {
  label: string;
  version: string | null;
}

function parseAllPackageVersions(scan: Scan): { versions: Map<string, string>; runtime: number; dev: number } {
  const versions = new Map<string, string>();
  let best: { runtime: number; dev: number } = { runtime: 0, dev: 0 };
  for (const f of scan.evidenceFiles ?? []) {
    if (!f.path.endsWith("package.json")) continue;
    try {
      const pkg = JSON.parse(f.content) as Record<string, any>;
      const deps = (pkg.dependencies ?? {}) as Record<string, string>;
      const dev = (pkg.devDependencies ?? {}) as Record<string, string>;
      for (const [n, v] of Object.entries({ ...deps, ...dev })) {
        const cv = cleanVersion(v);
        if (cv && !versions.has(n)) versions.set(n, cv);
      }
      const rc = Object.keys(deps).length;
      const dc = Object.keys(dev).length;
      if (rc + dc > best.runtime + best.dev) best = { runtime: rc, dev: dc };
    } catch {
      /* skip */
    }
  }
  return { versions, runtime: best.runtime, dev: best.dev };
}

function extractRuntimePills(scan: Scan): Array<{ group: GroupId; pill: Pill }> {
  const blob = (scan.evidenceFiles ?? []).map((f) => f.content).join("\n");
  const out: Array<{ group: GroupId; pill: Pill }> = [];
  const seen = new Set<string>();
  const add = (group: GroupId, label: string, version: string | null) => {
    const key = `${group}:${label}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ group, pill: { label, version } });
  };
  const first = (re: RegExp): string | null => {
    const m = blob.match(re);
    return m ? m[1] : null;
  };
  const node = first(/\bnode:(\d+(?:\.\d+)*(?:-[a-z0-9.]+)?)/i);
  if (node) add("runtime", "Node.js", node);
  const golang = first(/\bgolang:(\d+(?:\.\d+)*(?:-[a-z0-9.]+)?)/i);
  if (golang) add("runtime", "Go", golang);
  const python = first(/\bpython:(\d+(?:\.\d+)*(?:-[a-z0-9.]+)?)/i);
  if (python) add("runtime", "Python", python);
  const temurin = first(/\beclipse-temurin:(\d+)/i);
  if (temurin) add("runtime", "Java", `${temurin} JDK`);
  const pg = first(/image:\s*["']?postgres:?([0-9.]+)?/i) || first(/\bpostgres:(\d+(?:\.\d+)?)/i);
  if (pg) add("database", "PostgreSQL", pg);
  else if (/postgres(?:ql)?|pgx|postgrest/i.test(blob)) add("database", "PostgreSQL", null);
  if (/\bredis:|image:\s*["']?redis/i.test(blob)) add("database", "Redis", first(/\bredis:(\d+(?:\.\d+)?)/i));
  return out;
}

function deriveGroups(scan: Scan): Map<GroupId, Pill[]> {
  const { versions } = parseAllPackageVersions(scan);
  const groups = new Map<GroupId, Map<string, Pill>>();
  const ensure = (g: GroupId) => {
    if (!groups.has(g)) groups.set(g, new Map());
    return groups.get(g)!;
  };
  const put = (g: GroupId, label: string, version: string | null) => {
    const map = ensure(g);
    const existing = map.get(label);
    if (!existing || (!existing.version && version)) map.set(label, { label, version: version ?? existing?.version ?? null });
  };

  for (const cat of (scan.techStack ?? []) as TechCategory[]) {
    for (const item of cat.items) {
      const g = classifyName(item.name, cat.id);
      let version = item.version ? cleanVersion(item.version) : null;
      if (!version) {
        const pkg = LABEL_TO_PACKAGE[item.name];
        if (pkg) version = versions.get(pkg) ?? null;
      }
      // The reference treats the TypeScript compiler as a Build Tool.
      const group = item.name.toLowerCase() === "typescript" ? "build" : g;
      put(group, item.name, version);
    }
  }

  for (const rt of extractRuntimePills(scan)) put(rt.group, rt.pill.label, rt.pill.version);

  // Guarantee canonical core labels when the language row exists.
  for (const lang of scan.languages ?? []) {
    if (lang.name === "Go" && !groups.get("runtime")?.has("Go")) put("runtime", "Go", null);
    if (lang.name === "Python" && !groups.get("runtime")?.has("Python")) put("runtime", "Python", null);
  }

  const result = new Map<GroupId, Pill[]>();
  for (const g of GROUP_ORDER.map((x) => x.id)) {
    const pills = [...(groups.get(g)?.values() ?? [])];
    if (pills.length) result.set(g, pills);
  }
  return result;
}

export function LanguagesStack({ scan }: { scan: Scan }) {
  const rows = buildLanguageRows(scan.languages ?? [], scan.tree);
  const alsoFound = buildAlsoFound(scan.tree, scan.languages ?? []);
  const groups = deriveGroups(scan);
  const stackCount = [...groups.values()].reduce((n, pills) => n + pills.length, 0);
  const { runtime: npmRuntime, dev: npmDev } = parseAllPackageVersions(scan);

  // Count Go/Rust/Ruby/PHP manifest dependencies for the estimate footnote.
  const polyglot = (scan.evidenceFiles ?? [])
    .filter((f) => ["manifest-go", "manifest-rust", "manifest-ruby", "manifest-php"].includes(f.kind))
    .reduce((n, f) => {
      if (f.kind === "manifest-go") {
        const block = f.content;
        const requireBlock = block.match(/require\s*\(([\s\S]*?)\)/)?.[1] ?? "";
        const inBlock = (requireBlock.match(/^\s*[\w./-]+\s+v?[\d.]/gm) ?? []).length;
        const single = (block.match(/^require\s+[\w./-]+\s+v?[\d.]/gm) ?? []).length;
        return n + inBlock + single;
      }
      return n + (f.content.match(/^[a-zA-Z0-9_@./"-]+\s*[=:>~^]/gm) ?? []).length;
    }, 0);

  const sizeLabel = formatBytes(scan.downloadBytes ?? (scan.githubSizeKb ? scan.githubSizeKb * 1024 : null));
  const estimate = `Rough estimate: ${sizeLabel} repository download${npmRuntime || npmDev ? ` plus ${npmRuntime} npm runtime + ${npmDev} dev dependencies` : ""}${polyglot ? `, ${polyglot} Go/Rust/Ruby/PHP dependencies` : ""} (transitive packages vary widely).`;

  return (
    <section className="animate-fade-up">
      <h2 className="h-display border-b-[3px] border-ink pb-4 text-[34px] uppercase sm:text-[52px]">
        Languages <span className="text-crimson">&amp;</span> Technology Stack
      </h2>

      <div className="mt-8 grid gap-6 xl:grid-cols-[0.92fr_1.08fr]">
        {/* ------------------------------------------------ LANGUAGES CARD */}
        <div className="card p-7 sm:p-9">
          <p className="text-[15px] font-extrabold uppercase tracking-[0.14em] text-muted">Languages ({rows.length})</p>

          <div className="mt-5 flex h-3 w-full overflow-hidden rounded-full bg-surface-2">
            {rows.map((r) => (
              <span key={r.name} style={{ width: `${Math.max(r.percent, 0.6)}%`, background: r.color }} title={`${r.name} ${r.percent}%`} />
            ))}
          </div>

          <div className="mt-7 grid gap-x-10 gap-y-4 sm:grid-cols-2">
            {rows.map((r) => (
              <div key={r.name} className="flex items-baseline gap-3">
                <span className="h-3.5 w-3.5 shrink-0 self-center rounded-full ring-1 ring-black/5" style={{ background: r.color }} />
                <span className="w-[118px] shrink-0 truncate text-[18px] font-extrabold leading-tight text-ink" title={r.name}>{r.name}</span>
                <span className="ml-auto whitespace-nowrap text-[15px] font-semibold tabular-nums text-muted">
                  {r.percent}%
                  {typeof r.fileCount === "number" && <span className="font-medium text-muted/75"> · {r.fileCount.toLocaleString()} files</span>}
                </span>
              </div>
            ))}
          </div>

          {alsoFound.length > 0 && (
            <>
              <div className="my-7 border-t border-line" />
              <p className="text-[13px] font-extrabold uppercase tracking-[0.12em] text-muted">Also found in the Gitingest tree (by file extension)</p>
              <div className="mt-4 flex flex-wrap gap-2.5">
                {alsoFound.map((c) => (
                  <span key={c.label} className="inline-flex items-center gap-2 rounded-full border border-line bg-paper px-4 py-2 text-[14px] font-extrabold text-ink dark:bg-white/[0.05]">
                    {c.label}
                    <span className="font-bold text-muted">{c.count}</span>
                  </span>
                ))}
              </div>
            </>
          )}

          <p className="mt-7 text-[13.5px] font-semibold text-muted">Percentages: GitHub Linguist byte counts.</p>
        </div>

        {/* ------------------------------------------------ STACK CARD */}
        <div className="card p-7 sm:p-9">
          <p className="text-[15px] font-extrabold uppercase tracking-[0.14em] text-muted">Stack ({stackCount} detected)</p>

          <div className="mt-6 space-y-5">
            {GROUP_ORDER.filter((g) => groups.has(g.id)).map((g) => (
              <div key={g.id} className="grid grid-cols-[132px_1fr] items-start gap-3 sm:grid-cols-[150px_1fr] sm:gap-4">
                <p className="pt-2 text-[14.5px] font-extrabold uppercase tracking-[0.08em] text-muted">{g.label}</p>
                <div className="flex flex-wrap gap-2.5">
                  {groups.get(g.id)!.map((pill) => (
                    <span
                      key={pill.label}
                      className={cn(
                        "inline-flex max-w-full items-baseline gap-1.5 rounded-[10px] border border-line bg-[#EFE7D6] px-3.5 py-2 text-[15px] font-bold text-ink shadow-[0_1px_0_rgba(21,23,25,0.04)] dark:bg-white/[0.07]",
                      )}
                    >
                      <span className="whitespace-nowrap">{pill.label}</span>
                      {pill.version && (
                        <span className="max-w-[132px] truncate font-mono text-[12px] font-semibold text-muted" title={pill.version}>{pill.version}</span>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-8 border-t border-line pt-6">
            <p className="text-[14.5px] font-semibold leading-[1.7] text-muted">{estimate}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
