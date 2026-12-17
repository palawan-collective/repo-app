import type { Scan } from "@/db/schema";
import type { CombinedCost, CombinedLanguage, CombinedStackItem, CombinedUseCase, CodeMapRow, LicensePosture, MergedProjectIdentity, MergedRepoInfo, WorkstationBrief } from "./types";
import { LINGUIST_COLORS, LANG_EXTENSIONS, computeExtCounts } from "@/lib/language-ui";
import { clamp } from "@/lib/format";

// Cross-repository synthesis for the Workstation. Everything here is derived
// deterministically from the real reports — no invented capabilities.

function norm(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function repoName(scan: Scan): string {
  return scan.fullName ?? scan.url;
}

function primaryLicense(scan: Scan): string {
  const licenseName = scan.licenseSpdxId ?? scan.licenseName ?? "Unknown";
  return licenseName;
}

function categoryOf(scan: Scan): string {
  return scan.analysis?.license?.category ?? "unknown";
}

function topLevelDirs(scan: Scan): Array<{ name: string; files: number; bytes: number }> {
  const out: Array<{ name: string; files: number; bytes: number }> = [];
  const children = scan.tree?.children ?? [];
  for (const child of children) {
    if (child.type !== "directory") continue;
    const files = countFiles(child);
    const bytes = countBytes(child);
    out.push({ name: child.name, files, bytes });
  }
  return out.sort((a, b) => b.files - a.files).slice(0, 12);
}

function countFiles(node: { type: string; children?: Array<any> }): number {
  if (node.type === "file" || node.type === "symlink") return 1;
  if (node.type === "directory" && node.children) {
    return node.children.reduce((n, c) => n + countFiles(c), 0);
  }
  return 0;
}

function countBytes(node: { type: string; size?: number; children?: Array<any> }): number {
  if (node.type === "file" || node.type === "symlink") return node.size ?? 0;
  if (node.type === "directory" && node.children) {
    return node.children.reduce((n, c) => n + countBytes(c), 0);
  }
  return 0;
}

function roleForDir(dirName: string): { role: string; action: CodeMapRow["action"]; note: string } {
  const n = dirName.toLowerCase();
  if (/^(packages|lib|core|internal|pkg|src|app|server|backend|src-core)$/.test(n))
    return { role: "Core library / platform", action: "Adopt as-is", note: "Primary module — the reusable logic worth lifting." };
  if (/^(app|web|client|frontend|ui|components|pages|site|frontend|apps|dashboard)$/.test(n) || /^(web|client|ui)$/.test(n))
    return { role: "User interface", action: "Adapt / integrate", note: "UI layer — rebrand, theme and re-wire to the combined stack." };
  if (/^(api|backend|server|services|worker|workers|functions|gateway)$/.test(n))
    return { role: "Backend / API", action: "Adapt / integrate", note: "API surface — match endpoints to the combined application." };
  if (/^(db|database|migrations|models|schema)$/.test(n))
    return { role: "Data layer", action: "Reconcile", note: "Schema — must be merged/reconciled with the combined project's data model." };
  if (/^(docs?|documentation|guides?)$/.test(n))
    return { role: "Documentation", action: "Adopt as-is", note: "Docs — merge and adapt; keep AI-generated/third-party attribution." };
  if (/^(tests?|__tests__|e2e|specs?)$/.test(n))
    return { role: "Tests", action: "Adopt as-is", note: "Test suite — reuse as the contract for the combined project." };
  if (/^(scripts|bin|tools|cli)$/.test(n))
    return { role: "Automation", action: "Adapt / integrate", note: "Scripts — port to the combined tooling, update paths & names." };
  if (/^(docker|containers|infra|deployment|deploy|k8s|helm)$/.test(n))
    return { role: "Infrastructure", action: "Adapt / integrate", note: "Deployment & infra — merge with the combined stack." };
  if (/^(assets|public|static|images|media|fonts)$/.test(n))
    return { role: "Assets", action: "Adopt as-is", note: "Static assets — license-check before redistribution." };
  if (/^(config|configuration|settings|env)$/.test(n))
    return { role: "Configuration", action: "Reconcile", note: "Env/config — merge with the combined project's variables." };
  return { role: "Project module", action: "Review", note: "Inspect contents before merging into the combined project." };
}

function actionForManifest(name: string): { action: CodeMapRow["action"]; note: string } {
  if (/package\.json|go\.mod|Cargo\.toml|pyproject\.toml|setup\.py|requirements/i.test(name))
    return { action: "Reconcile", note: "Manifest — set namespace, owner, licensing and pinned versions for the combined project." };
  if (/dockerfile|docker-compose|compose\.y/i.test(name))
    return { action: "Adapt / integrate", note: "Container config — rebuild image, check service names and network topology." };
  if (/\.github\/workflows/i.test(name))
    return { action: "Adapt / integrate", note: "CI workflow — repurpose for combined pipelines." };
  if (/^readme/i.test(name))
    return { action: "Review", note: "README — rewrite for the combined project." };
  return { action: "Review", note: "Inspect before merging." };
}

function tagsAcross(scans: Scan[]): string[] {
  const count = new Map<string, number>();
  for (const s of scans) {
    const a = s.analysis;
    for (const t of a?.keywords ?? []) {
      const k = t.toLowerCase();
      if (k.length < 2 || k.length > 40) continue;
      count.set(k, (count.get(k) ?? 0) + 1);
    }
    for (const t of s.topics ?? []) {
      const k = t.toLowerCase();
      if (k.length < 2 || k.length > 40) continue;
      count.set(k, (count.get(k) ?? 0) + 1);
    }
  }
  return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 16).map(([k]) => k);
}

function priorityScore(title: string, sources: string[], scans: Scan[]): number {
  const srcScans = scans.filter((s) => sources.includes(repoName(s)));
  const stars = srcScans.reduce((n, s) => n + (s.stars ?? 0), 0);
  return sources.length * 60 + stars / 50000 + title.length % 7;
}

export function buildWorkstationBrief(input: { workstationName: string; description: string | null; scans: Scan[]; roles: Record<string, string> }): WorkstationBrief {
  const { workstationName, description, scans, roles } = input;
  const namedScans = scans.filter((s) => Boolean(s) && s.status === "ready" && s.analysis);
  const sources = namedScans.map((s) => repoName(s));

  // ---- language aggregation (byte weighted)
  const langBytes = new Map<string, { bytes: number; files: number; sources: Set<string> }>();
  for (const s of namedScans) {
    const treeFiles = countFiles(s.tree ?? { type: "directory", children: [] });
    for (const l of s.languages ?? []) {
      const e = langBytes.get(l.name) ?? { bytes: 0, files: 0, sources: new Set<string>() };
      e.bytes += l.bytes;
      e.sources.add(repoName(s));
      langBytes.set(l.name, e);
    }
  }
  // files count per language by tree extension — reuse computeExtCounts from language-ui
  const extPerRepo = namedScans.map((s) => ({ name: repoName(s), ext: computeExtCounts(s.tree).ext }));
  const totalBytes = [...langBytes.values()].reduce((n, v) => n + v.bytes, 0);
  const languages: CombinedLanguage[] = [...langBytes.entries()]
    .map(([name, v]) => {
      let files = 0;
      const exts = LANG_EXTENSIONS[name];
      if (exts) files = extPerRepo.reduce((n, r) => n + exts.reduce((m, e) => m + (r.ext.get(e) ?? 0), 0), 0);
      return {
        name,
        bytes: v.bytes,
        files: files || 0,
        percent: totalBytes > 0 ? Math.round((v.bytes / totalBytes) * 1000) / 10 : 0,
        color: LINGUIST_COLORS[name] ?? "#8a8f98",
        sources: [...v.sources],
      };
    })
    .sort((a, b) => b.bytes - a.bytes);

  // ---- stack aggregation
  const stack = new Map<string, CombinedStackItem>();
  for (const s of namedScans) {
    const a = s.analysis;
    for (const cat of s.techStack ?? []) {
      for (const item of cat.items ?? []) {
        const key = item.name.toLowerCase();
        const e = stack.get(key) ?? { name: item.name, version: null, sources: [], category: cat.label ?? cat.id };
        if (!e.sources.includes(repoName(s))) e.sources.push(repoName(s));
        if (!e.version && item.version) e.version = item.version;
        stack.set(key, e);
      }
    }
  }
  const stackItems = [...stack.values()].sort((a, b) => b.sources.length - a.sources.length || a.name.localeCompare(b.name)).slice(0, 32);

  // ---- use cases
  const ucMap = new Map<string, { title: string; description: string; sources: Set<string>; themes: Set<string> }>();
  for (const s of namedScans) {
    const a = s.analysis;
    const tags = new Set([...(a?.keywords ?? []), ...(s.topics ?? [])].map((t) => t.toLowerCase()));
    for (const uc of a?.useCases ?? []) {
      const key = norm(uc.title).slice(0, 60);
      if (!key) continue;
      const e = ucMap.get(key) ?? { title: uc.title, description: "", sources: new Set<string>(), themes: new Set<string>() };
      e.sources.add(repoName(s));
      if (uc.description.length > e.description.length) e.description = uc.description;
      for (const t of tags) e.themes.add(t);
      ucMap.set(key, e);
    }
  }
  const useCases: CombinedUseCase[] = [...ucMap.values()]
    .map((e) => ({
      title: e.title,
      description: e.description.slice(0, 520),
      sources: [...e.sources],
      themes: [...e.themes].slice(0, 8),
      priority: priorityScore(e.title, [...e.sources], namedScans),
    }))
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 14);

  // ---- code map (top directories + root manifests)
  const codeMap: CodeMapRow[] = [];
  const seenManifests = new Set<string>();
  for (const s of namedScans) {
    const name = repoName(s);
    const dirs = topLevelDirs(s);
    for (const d of dirs) {
      const { role, action, note } = roleForDir(d.name);
      codeMap.push({ repo: name, type: "directory", path: `${d.name}/`, role, action, note, files: d.files, bytes: d.bytes });
    }
    for (const m of s.manifests ?? []) {
      const key = `${name}::${m.path}`;
      if (seenManifests.has(key)) continue;
      seenManifests.add(key);
      const { action, note } = actionForManifest(m.path);
      codeMap.push({ repo: name, type: "manifest", path: m.path, role: "Build & runtime config", action, note, files: 1, bytes: 0 });
    }
  }

  // ---- licenses
  const licenses: LicensePosture[] = namedScans.map((s) => {
    const cat = categoryOf(s) as LicensePosture["category"];
    const legalScore = s.analysis?.whiteLabel?.legalScore ?? 50;
    let verdict = "";
    if (cat === "permissive" || cat === "public-domain") verdict = "Reuse with attribution";
    else if (cat === "weak-copyleft") verdict = "Use with relinking / file-level copyleft compliance";
    else if (cat === "strong-copyleft") verdict = "Copyleft — derivative must stay open";
    else if (cat === "network-copyleft") verdict = "Do NOT host/resale as closed service — open-source derivative";
    else if (cat === "source-available") verdict = "Review grant terms before use";
    else if (cat === "proprietary" || cat === "unknown") verdict = "Obtain permission or avoid";
    return { repo: repoName(s), license: primaryLicense(s), category: cat, legalScore, verdict };
  });

  const anyCopyleft = licenses.some((l) => l.category === "strong-copyleft" || l.category === "network-copyleft");
  const anyProprietary = licenses.some((l) => l.category === "proprietary" || l.category === "unknown");
  const anySourceAvailable = licenses.some((l) => l.category === "source-available");
  let licenseVerdict: string;
  if (anyProprietary) licenseVerdict = "Blocked — obtain permission for the unlicensed projects before merging into a closed-source product.";
  else if (anyCopyleft) licenseVerdict = "Not for a closed-source product — keep any GPL/AGPL-covered components open-source with attribution.";
  else if (anySourceAvailable) licenseVerdict = "Review the source-available grant before combining or redistributing.";
  else licenseVerdict = "Compatible — permissive/weak-copyleft terms; retain attribution and preserve notices.";

  // ---- combined costs
  const costMap = new Map<string, CombinedCost>();
  for (const s of namedScans) {
    for (const f of s.analysis?.costs?.findings ?? []) {
      const key = f.id || norm(f.title);
      const e = costMap.get(key) ?? { id: f.id, title: f.title, severity: f.severity, category: f.category, sources: [] };
      if (!e.sources.includes(repoName(s))) e.sources.push(repoName(s));
      if (f.severity === "critical" || e.severity !== "critical") e.severity = f.severity;
      costMap.set(key, e);
    }
  }
  const costs = [...costMap.values()].sort((a, b) => (a.severity === "critical" ? -1 : 0) - (b.severity === "critical" ? -1 : 0)).slice(0, 14);

  // ---- identity
  const allTags = tagsAcross(namedScans);
  const uniqueLangs = [...new Set(namedScans.map((s) => s.primaryLanguage).filter(Boolean) as string[])];
  const totalFiles = namedScans.reduce((n, s) => n + (s.fileCount ?? 0), 0);
  const totalStars = namedScans.reduce((n, s) => n + (s.stars ?? 0), 0);
  const purposeTag = allTags.slice(0, 2).join(" / ") || "open-source tooling";
  const identity: MergedProjectIdentity = {
    name: workstationName,
    tagline: `A combined ${uniqueLangs.length}-language stack integrating ${namedScans.length} open-source repos — ${purposeTag}.`,
    purpose:
      description ||
      `Merge the strengths of ${namedScans.slice(0, 2).map((s) => s.repo).join(" and ")} into one project.`,
    audience: namedScans[0]?.analysis?.audiences?.[0]?.name ?? "Small-business operators & engineering teams",
    architecture: [
      "One superproject, one repo layout per source project (packages instead of forks).",
      "Shared dependency/lockfile reconciliation + CI pipeline replacing per-repo CI.",
      "A merged README and /docs set, rewritten for the combined identity.",
      "Branding/theming layer from the Our Branding workspace, not upstream logos.",
      "Single license statement — mixed licenses reconciled in a NOTICE file.",
    ],
    stackSummary: `${uniqueLangs.join(" · ") || "Mixed"} · ${codeMap.filter((r) => r.type === "directory").length} module areas · ${totalFiles.toLocaleString()} files`,
    counts: {
      repos: namedScans.length,
      files: totalFiles,
      stars: totalStars,
      languages: languages.length,
      languagesBytes: totalBytes,
    },
  };

  // ---- the plan
  const primary = namedScans.find((s) => (roles?.[repoName(s)] ?? "source") === "primary")
    || [...namedScans].sort((a, b) => (b.stars ?? 0) - (a.stars ?? 0))[0];
  const primaryName = primary ? repoName(primary) : "the primary repo";
  const plan = [
    { step: 1, title: "Reconcile names & namespaces", detail: "Decide the superproject name, module names and package scopes; rename each source repo to a clearly-owned package (e.g. `@my-project/agent`, `@my-project/core`)." },
    { step: 2, title: "Inventory licenses & attribution", detail: `Check every repo's license and NOTICE files; build a single THIRD-PARTY-LICENSES statement before any code move.` },
    { step: 3, title: "Pick the primary repo", detail: `Select ${primaryName} as the foundation (primary by role or highest-starred); port the others as packages or parallel services.` },
    { step: 4, title: "Extract modules, not vendored copies", detail: "Lift the reusable directories (per the code map below) into the combined project; keep source-of-truth comments pointing at the upstream repo." },
    { step: 5, title: "Rewrite the README & docs", detail: "Merge the docs set; document what changed, why and attribut-part per license obligations." },
    { step: 6, title: "Rebrand & verify", detail: "Build a checklist-driven verification: build, run the test suites, scan re-uses, confirm license/cost positions, then ship as a new product." },
  ];

  const keywords = tagsAcross(namedScans);
  const repos: MergedRepoInfo[] = namedScans.map((s) => ({
    fullName: repoName(s),
    role: roles?.[repoName(s)] ?? "source",
    languageBar: (s.languages ?? []).slice(0, 5).map((l) => ({ name: l.name, percent: l.percent, color: LINGUIST_COLORS[l.name] ?? "#8a8f98" })),
    stars: s.stars ?? 0,
    license: primaryLicense(s),
    primaryLanguage: s.primaryLanguage ?? null,
  }));

  return {
    identity,
    repos,
    languages,
    stack: stackItems,
    useCases,
    codeMap,
    plan,
    licenses,
    licenseVerdict,
    costs,
    keywords,
    generatedAt: new Date().toISOString(),
    sourceScans: namedScans.map((s) => ({
      fullName: repoName(s),
      stars: s.stars ?? 0,
      description: s.description ?? null,
      primaryLanguage: s.primaryLanguage ?? null,
      license: primaryLicense(s),
      purpose: s.analysis?.elevatorPitch ?? s.description ?? null,
    })),
  };
}
