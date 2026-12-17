import type {
  DependencyEstimate,
  DomainInfo,
  EvidenceFile,
  ManifestInfo,
  TechCategory,
  TechItem,
  TreeNode,
} from "../types";
import type { GitHubMetadata } from "../github";

// Extracts the factual engineering profile from Gitingest's real file tree and
// captured manifest/config/README files. Nothing here invents features.

export interface EngineeringProfile {
  kinds: Set<string>;
  domainTags: Set<string>;
  pkg: Record<string, any> | null;
  pkgDeps: Map<string, string>;
  readme: EvidenceFile | null;
  readmeText: string;
  readmeHeadings: Array<{ level: number; title: string }>;
  paths: Set<string>;
  topDirs: string[];
  topFiles: string[];
  hasPath: (re: RegExp) => boolean;
  hasDep: (...names: string[]) => boolean;
  fileText: (path: string) => string;
  manifests: ManifestInfo[];
}

export interface EngineeringInsights {
  profile: EngineeringProfile;
  techStack: TechCategory[];
  domains: DomainInfo[];
  manifests: ManifestInfo[];
  dependencyEstimate: DependencyEstimate | null;
}

function cleanMarkdown(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/^\s*\[!\][^\n]*/gm, "")
    .replace(/[*_~#>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractHeadings(readme: string): Array<{ level: number; title: string }> {
  const out: Array<{ level: number; title: string }> = [];
  for (const line of readme.split(/\r?\n/)) {
    const m = line.match(/^(#{1,4})\s+(.+?)\s*#*\s*$/);
    if (m) out.push({ level: m[1].length, title: cleanMarkdown(m[2]) });
  }
  return out;
}

export function buildEngineering(input: {
  meta: GitHubMetadata;
  tree: TreeNode | null;
  files: EvidenceFile[];
}): EngineeringInsights {
  const { meta, tree, files } = input;
  const paths = new Set<string>();
  const walk = (node: TreeNode | null | undefined) => {
    if (!node) return;
    if (node.path) paths.add(node.path);
    node.children?.forEach(walk);
  };
  walk(tree);

  const fileMap = new Map(files.map((f) => [f.path.toLowerCase(), f]));
  const fileText = (p: string) => fileMap.get(p.toLowerCase())?.content ?? "";

  const readme = files.find((f) => f.kind === "readme") ?? null;
  const readmeText = readme?.content ?? "";
  const readmeHeadings = readme ? extractHeadings(readme.content) : [];

  // Collect EVERY package.json captured at any depth (monorepo web apps often
  // live under clients/web, packages/ui, etc.). The root one is primary; the
  // dependency map is merged across all so nested UI stacks are detected.
  const pkgFiles: Array<{ path: string; pkg: Record<string, any> }> = [];
  for (const f of files.filter((x) => x.kind === "manifest-node" || x.path.endsWith("package.json"))) {
    try {
      pkgFiles.push({ path: f.path, pkg: JSON.parse(f.content) });
    } catch {
      /* skip unparseable manifest */
    }
  }
  const rootPkg = pkgFiles.find((x) => x.path === "package.json");
  const pkg: Record<string, any> | null = rootPkg?.pkg ?? pkgFiles[0]?.pkg ?? null;
  const pkgDeps = new Map<string, string>();
  for (const { pkg: manifest } of pkgFiles) {
    for (const section of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) {
      const deps = manifest[section];
      if (deps && typeof deps === "object") {
        for (const [name, version] of Object.entries(deps as Record<string, unknown>)) {
          if (!pkgDeps.has(name)) pkgDeps.set(name, String(version));
        }
      }
    }
  }

  const topDirs = (tree?.children ?? []).filter((c) => c.type === "directory").map((c) => c.name);
  const topFiles = (tree?.children ?? []).filter((c) => c.type === "file").map((c) => c.name);

  const hasPath = (re: RegExp) => [...paths].some((p) => re.test(p));
  const hasDep = (...names: string[]) => names.some((n) => pkgDeps.has(n));

  const manifests: ManifestInfo[] = files
    .filter((f) => f.kind.startsWith("manifest-"))
    .map((f) => {
      let name: string | undefined;
      if (f.kind === "manifest-node" && pkg?.name) name = pkg.name;
      return { kind: f.kind.replace("manifest-", ""), path: f.path, name };
    });

  const profile: EngineeringProfile = {
    kinds: new Set<string>(),
    domainTags: new Set<string>(),
    pkg,
    pkgDeps,
    readme,
    readmeText,
    readmeHeadings,
    paths,
    topDirs,
    topFiles,
    hasPath,
    hasDep,
    fileText,
    manifests,
  };

  detectKindsAndDomains(profile, meta);
  const techStack = detectTech(profile);
  const domains = extractDomains({ meta, files, readmeText });
  const dependencyEstimate = estimateDependencies(profile, input.meta);

  return { profile, techStack, domains, manifests, dependencyEstimate };
}

function addTagByText(profile: EngineeringProfile, patterns: Array<[RegExp, string]>) {
  const haystack = `${profile.pkg?.name ?? ""} ${profile.pkg?.description ?? ""} ${profile.readmeText.slice(0, 12000)}`.toLowerCase();
  for (const [re, tag] of patterns) {
    if (re.test(haystack)) profile.domainTags.add(tag);
  }
}

function detectKindsAndDomains(profile: EngineeringProfile, meta: GitHubMetadata) {
  const p = profile;

  // Project kinds
  if (p.pkg?.bin) p.kinds.add("cli");
  if (p.hasDep("next", "react", "vue", "nuxt", "@sveltejs/kit", "svelte", "@angular/core", "astro", "solid-js", "preact", "vite")) {
    if (p.hasPath(/^(src\/)?app\//) || p.hasPath(/^pages\//) || p.hasPath(/^(src\/)?components\//) || p.hasDep("react", "vue", "@angular/core", "svelte")) {
      p.kinds.add("web-frontend");
    }
  }
  if (p.hasDep("express", "fastify", "koa", "@nestjs/core", "hono", "elysia", "restify")) p.kinds.add("web-backend");
  if (p.hasPath(/(^|\/)(main|app|server|index)\.(py)$/) && /fastapi|flask|django/.test(p.readmeText + p.fileText("requirements.txt") + p.fileText("pyproject.toml"))) {
    p.kinds.add("web-backend");
  }
  if (p.hasDep("@tauri-apps/api", "@tauri-apps/cli", "electron")) p.kinds.add("desktop");
  if (p.hasDep("react-native", "expo")) p.kinds.add("mobile");
  if (p.hasPath(/(^|\/)manifest\.json$/) && /manifest_version/.test(p.fileText("manifest.json"))) p.kinds.add("browser-extension");
  if (p.pkg?.engines?.vscode || p.hasPath(/^\.vscode\//) && /vscode/.test(p.readmeText.toLowerCase())) p.kinds.add("vscode-extension");
  if (p.hasDep("openai", "@anthropic-ai/sdk", "langchain", "@langchain/core", "llama-index", "transformers", "@huggingface/transformers", "replicate", "@fal-ai/client") || /\b(llm|gpt|chatbot|rag|vector|embedding|agent)\b/.test(`${meta.description ?? ""} ${meta.topics.join(" ")}`.toLowerCase())) {
    p.kinds.add("agent");
  }
  if (p.hasPath(/Dockerfile/) || p.hasPath(/docker-compose.*\.ya?ml$/)) p.kinds.add("self-hostable");
  if (p.pkg?.main || p.pkg?.exports || p.hasPath(/^index\.(js|ts|mjs)$/) || p.hasPath(/^src\/index\.(ts|js)$/)) {
    if (!p.kinds.has("web-frontend") && !p.kinds.has("cli")) p.kinds.add("library");
  }
  if (p.hasPath(/\.github\/workflows\//)) p.kinds.add("ci-tested");
  if (p.hasPath(/(^|\/)(tests?|__tests__)\//) || p.hasDep("jest", "vitest", "mocha", "playwright", "@playwright/test", "pytest")) p.kinds.add("has-tests");
  if (p.hasPath(/^docs?\//)) p.kinds.add("documented");

  // Domain tags from description + topics + README + dependencies
  const text = `${meta.description ?? ""}\n${meta.topics.join(" ")}\n${p.readmeText.slice(0, 16000)}`.toLowerCase();
  const domainPatterns: Array<[RegExp, string]> = [
    [/scrap|crawl|spider|extract.*(web|page|url)|cheerio|puppeteer|playwright/, "web-scraping"],
    [/e-?commerce|shop|storefront|cart|checkout|product catalog|woocommerce|shopify/, "ecommerce"],
    [/booking|reservation|appointment|schedule|availability/, "booking-scheduling"],
    [/cms|content management|headless|blog(?:ging)?|markdown editor|page builder/, "content-cms"],
    [/chatbot|conversational|agent assistant|copilot|llm|gpt|claude|openai|rag\b|retrieval-augmented/, "agent-assistant"],
    [/workflow|automation|zapier|n8n|pipe(?:line)?|orchestrat|task queue|background job|trigger/, "automation-workflow"],
    [/dashboard|admin panel|analytics|metrics|reporting|bi\b|visualization|chart/, "dashboard-analytics"],
    [/crm|customer relationship|lead|contacts?|pipeline/, "crm-leads"],
    [/email|newsletter|smtp|transactional mail/, "email-messaging"],
    [/sms|whatsapp|messaging|notification|push/, "messaging-notifications"],
    [/payment|billing|invoice|stripe|subscription|checkout/, "payments-billing"],
    [/auth|login|oauth|sso|identity|user management/, "authentication"],
    [/search|elasticsearch|meilisearch|typesense|algolia|vector search/, "search"],
    [/image|photo|video|media|ffmpeg|render|canvas|design|logo/, "media-design"],
    [/map|geograph|location|travel|tour|hotel|resort|booking|tourism/, "travel-hospitality"],
    [/pdf|document|ocr|scan|invoice|contract|form/, "documents"],
    [/database|postgres|mysql|mongo|redis|sqlite|orm|prisma|drizzle/, "data-infrastructure"],
    [/devtool|developer tool|cli|sdk|api|framework|library|boilerplate|starter/, "developer-tools"],
    [/education|course|learning|quiz|lms|school/, "education"],
    [/social|community|forum|chat|discord/, "community-social"],
    [/finance|accounting|bookkeeping|expense|budget/, "finance"],
    [/inventory|pos\b|point of sale|restaurant|cafe|menu/, "retail-hospitality-ops"],
  ];
  for (const [re, tag] of domainPatterns) if (re.test(text)) p.domainTags.add(tag);

  // Dependency-driven domain tags
  if (p.hasDep("stripe", "@stripe/stripe-js", "paddle-sdk")) p.domainTags.add("payments-billing");
  if (p.hasDep("twilio")) p.domainTags.add("messaging-notifications");
  if (p.hasDep("playwright", "puppeteer", "cheerio", "crawlee")) p.domainTags.add("web-scraping");
  if (p.hasDep("langchain", "@langchain/core", "openai", "@anthropic-ai/sdk", "llama-index")) p.domainTags.add("agent-assistant");
  if (p.hasDep("@prisma/client", "drizzle-orm", "typeorm", "mongoose", "pg")) p.domainTags.add("data-infrastructure");
}

function item(name: string, category: string, evidence: string, version?: string): TechItem {
  return { name, category, evidence, version };
}

function detectTech(p: EngineeringProfile): TechCategory[] {
  const categories: TechCategory[] = [];
  const frameworks: TechItem[] = [];
  const runtimes: TechItem[] = [];
  const data: TechItem[] = [];
  const infra: TechItem[] = [];
  const agentItems: TechItem[] = [];
  const libraries: TechItem[] = [];

  const v = (dep: string) => p.pkgDeps.get(dep)?.replace(/^[\^~>=<]/, "");
  const addNode = (dep: string, label: string, bucket: TechItem[], category: string) => {
    if (p.pkgDeps.has(dep)) bucket.push(item(label, category, "package.json", v(dep)));
  };

  // Frameworks / UI
  addNode("next", "Next.js", frameworks, "Framework");
  addNode("react", "React", frameworks, "UI library");
  addNode("vue", "Vue.js", frameworks, "UI framework");
  addNode("nuxt", "Nuxt", frameworks, "Meta-framework");
  addNode("@sveltejs/kit", "SvelteKit", frameworks, "Meta-framework");
  addNode("svelte", "Svelte", frameworks, "UI framework");
  addNode("@angular/core", "Angular", frameworks, "UI framework");
  addNode("astro", "Astro", frameworks, "Meta-framework");
  addNode("remix", "Remix", frameworks, "Meta-framework");
  addNode("@remix-run/react", "Remix", frameworks, "Meta-framework");
  addNode("solid-js", "SolidJS", frameworks, "UI framework");
  addNode("express", "Express", frameworks, "Backend framework");
  addNode("fastify", "Fastify", frameworks, "Backend framework");
  addNode("koa", "Koa", frameworks, "Backend framework");
  addNode("@nestjs/core", "NestJS", frameworks, "Backend framework");
  addNode("hono", "Hono", frameworks, "Backend framework");
  addNode("elysia", "Elysia", frameworks, "Backend framework");
  addNode("react-native", "React Native", frameworks, "Mobile framework");
  addNode("expo", "Expo", frameworks, "Mobile platform");
  addNode("electron", "Electron", frameworks, "Desktop framework");
  addNode("@tauri-apps/cli", "Tauri", frameworks, "Desktop framework");

  // Other language frameworks from manifests
  const py = p.fileText("pyproject.toml") + "\n" + p.fileText("requirements.txt");
  if (/fastapi/i.test(py)) frameworks.push(item("FastAPI", "Backend framework", p.fileText("pyproject.toml") ? "pyproject.toml" : "requirements.txt"));
  if (/django/i.test(py)) frameworks.push(item("Django", "Backend framework", /django/i.test(p.fileText("pyproject.toml")) ? "pyproject.toml" : "requirements.txt"));
  if (/flask/i.test(py)) frameworks.push(item("Flask", "Backend framework", "Python manifest"));
  const gem = p.fileText("Gemfile");
  if (/rails|gem ['"]rails/.test(gem)) frameworks.push(item("Ruby on Rails", "Full-stack framework", "Gemfile"));
  const composer = p.fileText("composer.json");
  if (/laravel\/framework/.test(composer)) frameworks.push(item("Laravel", "PHP framework", "composer.json"));
  if (/symfony\//.test(composer)) frameworks.push(item("Symfony", "PHP framework", "composer.json"));
  const cargo = p.fileText("Cargo.toml");
  if (/actix-web/.test(cargo)) frameworks.push(item("Actix Web", "Rust web framework", "Cargo.toml"));
  if (/axum/.test(cargo)) frameworks.push(item("Axum", "Rust web framework", "Cargo.toml"));
  const gomod = p.fileText("go.mod");
  if (/github\.com\/gin-gonic\/gin/.test(gomod)) frameworks.push(item("Gin", "Go web framework", "go.mod"));
  if (/github\.com\/gofiber\/fiber/.test(gomod)) frameworks.push(item("Fiber", "Go web framework", "go.mod"));

  // Major Python ecosystem packages (FastAPI/Django/Flask handled above).
  const pyPackages: Array<[RegExp, string, "framework" | "data" | "agent" | "lib"]> = [
    [/\buvicorn\b/i, "Uvicorn", "framework"],
    [/\bstarlette\b/i, "Starlette", "framework"],
    [/\bpydantic\b/i, "Pydantic", "lib"],
    [/\bsqlalchemy\b/i, "SQLAlchemy", "data"],
    [/\balembic\b/i, "Alembic", "data"],
    [/\bcelery\b/i, "Celery", "framework"],
    [/\bredis\b/i, "Redis client", "data"],
    [/\bhttpx\b/i, "HTTPX", "lib"],
    [/\brequests\b/i, "Requests", "lib"],
    [/\bopenai\b/i, "OpenAI SDK", "agent"],
    [/\banthropic\b/i, "Anthropic SDK", "agent"],
    [/\blangchain\b/i, "LangChain", "agent"],
    [/\bllama[-_ ]?index\b/i, "LlamaIndex", "agent"],
    [/\btransformers\b/i, "Hugging Face Transformers", "agent"],
    [/\btorch\b/i, "PyTorch", "agent"],
    [/\btensorflow\b/i, "TensorFlow", "agent"],
    [/\bpandas\b/i, "pandas", "data"],
    [/\bnumpy\b/i, "NumPy", "data"],
    [/\bjinja2?\b/i, "Jinja templates", "framework"],
    [/\belasticsearch\b/i, "Elasticsearch client", "data"],
    [/\bpsycopg2?\b|\bpsycopg\b/i, "PostgreSQL driver", "data"],
    [/\bpymongo\b/i, "MongoDB driver", "data"],
    [/\bboto3\b/i, "AWS SDK (boto3)", "lib"],
    [/\bplaywright\b/i, "Playwright", "lib"],
    [/\bbeautifulsoup4?\b|\bbs4\b/i, "BeautifulSoup", "lib"],
    [/\bscrapy\b/i, "Scrapy", "framework"],
    [/\bclick\b/i, "Click CLI", "lib"],
    [/\btyper\b/i, "Typer CLI", "framework"],
    [/\brich\b/i, "Rich terminal", "lib"],
  ];
  for (const [re, label, bucket] of pyPackages) {
    if (!re.test(py)) continue;
    if (bucket === "framework") frameworks.push(item(label, "Python framework", "Python manifest"));
    else if (bucket === "data") data.push(item(label, "Data & storage", "Python manifest"));
    else if (bucket === "agent") agentItems.push(item(label, "Agents & Machine Learning", "Python manifest"));
    else libraries.push(item(label, "Python library", "Python manifest"));
  }

  // Runtimes / languages
  if (p.pkg) runtimes.push(item("Node.js", "Runtime", "package.json", p.pkg.engines?.node ? String(p.pkg.engines.node) : undefined));
  if (p.manifests.some((m) => m.kind === "python")) runtimes.push(item("Python", "Runtime", p.manifests.find((m) => m.kind === "python")!.path));
  if (p.manifests.some((m) => m.kind === "go")) runtimes.push(item("Go", "Runtime", "go.mod"));
  if (p.manifests.some((m) => m.kind === "rust")) runtimes.push(item("Rust", "Runtime", "Cargo.toml"));
  if (p.manifests.some((m) => m.kind === "ruby")) runtimes.push(item("Ruby", "Runtime", "Gemfile"));
  if (p.manifests.some((m) => m.kind === "php")) runtimes.push(item("PHP", "Runtime", "composer.json"));
  if (p.manifests.some((m) => m.kind === "java")) runtimes.push(item("JVM (Java/Kotlin)", "Runtime", "build manifest"));
  if (p.hasPath(/\.csproj$/)) runtimes.push(item(".NET", "Runtime", ".csproj"));
  if (p.hasDep("typescript")) runtimes.push(item("TypeScript", "Language", "package.json", v("typescript")));

  // Data layer
  const dataDeps: Array<[string, string]> = [
    ["@prisma/client", "Prisma ORM"], ["drizzle-orm", "Drizzle ORM"], ["typeorm", "TypeORM"],
    ["sequelize", "Sequelize"], ["knex", "Knex.js"], ["mongoose", "Mongoose"],
    ["mongodb", "MongoDB driver"], ["pg", "PostgreSQL driver"], ["mysql2", "MySQL driver"],
    ["better-sqlite3", "SQLite"], ["sqlite3", "SQLite"], ["redis", "Redis client"], ["ioredis", "Redis (ioredis)"],
    ["@supabase/supabase-js", "Supabase"], ["firebase", "Firebase"], ["firebase-admin", "Firebase Admin"],
    ["elasticsearch", "Elasticsearch"], ["@elastic/elasticsearch", "Elasticsearch"],
    ["algoliasearch", "Algolia"], ["@pinecone-database/pinecone", "Pinecone"],
    ["chromadb", "Chroma"], ["@qdrant/js-client-rest", "Qdrant"], ["weaviate-ts-client", "Weaviate"],
    ["neo4j-driver", "Neo4j"], ["d3", "D3.js"],
  ];
  for (const [dep, label] of dataDeps) addNode(dep, label, data, "Data & storage");
  if (/sqlalchemy/i.test(py)) data.push(item("SQLAlchemy", "Python ORM", "Python manifest"));
  if (/psycopg|asyncpg/.test(py)) data.push(item("PostgreSQL driver (Python)", "Data & storage", "Python manifest"));
  if (/pymongo/.test(py)) data.push(item("MongoDB (Python)", "Data & storage", "Python manifest"));
  if (/redis/.test(py)) data.push(item("Redis (Python)", "Data & storage", "Python manifest"));

  // Agents & ML — handled by the agent-aware section
  const agentDeps: Array<[string, string]> = [
    ["openai", "OpenAI SDK"], ["@anthropic-ai/sdk", "Anthropic SDK"], ["@google/generative-ai", "Google Generative AI"],
    ["langchain", "LangChain"], ["@langchain/core", "LangChain.js"], ["llama-index", "LlamaIndex"],
    ["@huggingface/transformers", "Transformers.js"], ["transformers", "Hugging Face Transformers"],
    ["torch", "PyTorch"], ["tensorflow", "TensorFlow"], ["replicate", "Replicate"], ["@fal-ai/client", "fal.ai"],
    ["@mendable/firecrawl-js", "Firecrawl"], ["express-openid-connect", "Auth"],
  ];
  for (const [dep, label] of agentDeps) addNode(dep, label, agentItems, "Agents & Machine Learning");

  // Infrastructure
  if (p.hasPath(/(^|\/)Dockerfile[\w.-]*$/)) infra.push(item("Docker", "Containerization", [...p.paths].find((x) => /Dockerfile/.test(x)) ?? "Dockerfile"));
  if (p.hasPath(/docker-compose[\w.-]*\.ya?ml$|^compose\.ya?ml$/)) infra.push(item("Docker Compose", "Local orchestration", "compose file"));
  if (p.hasPath(/^\.github\/workflows\//)) infra.push(item("GitHub Actions", "CI/CD", ".github/workflows/"));
  if (p.hasPath(/(^|\/)vercel\.json$/)) infra.push(item("Vercel", "Deployment", "vercel.json"));
  if (p.hasPath(/(^|\/)netlify\.toml$/)) infra.push(item("Netlify", "Deployment", "netlify.toml"));
  if (p.hasPath(/(^|\/)wrangler\.(toml|jsonc?)$/)) infra.push(item("Cloudflare Workers", "Edge platform", "wrangler config"));
  if (p.hasPath(/(^|\/)fly\.toml$/)) infra.push(item("Fly.io", "Deployment", "fly.toml"));
  if (p.hasPath(/(^|\/)render\.yaml$/)) infra.push(item("Render", "Deployment", "render.yaml"));
  if (p.hasPath(/(^|\/)railway\.(json|toml)$/)) infra.push(item("Railway", "Deployment", "railway config"));
  if (p.hasPath(/\.tf$/)) infra.push(item("Terraform", "Infrastructure as code", ".tf files"));
  if (p.hasPath(/(^|\/)kubernetes\/|k8s\/|deployment\.ya?ml$/)) infra.push(item("Kubernetes", "Orchestration", "manifests"));

  // Notable libraries
  const libDeps: Array<[string, string]> = [
    ["axios", "Axios"], ["zod", "Zod"], ["tailwindcss", "Tailwind CSS"], ["@radix-ui/react-dialog", "Radix UI"],
    ["three", "Three.js"], ["socket.io", "Socket.IO"], ["graphql", "GraphQL"], ["@trpc/server", "tRPC"],
    ["zustand", "Zustand"], ["@reduxjs/toolkit", "Redux Toolkit"], ["react-hook-form", "React Hook Form"],
    ["prisma", "Prisma"], ["drizzle-kit", "Drizzle Kit"], ["playwright", "Playwright"], ["puppeteer", "Puppeteer"],
    ["cheerio", "Cheerio"], ["crawlee", "Crawlee"], ["celery", "Celery"], ["pandas", "pandas"], ["numpy", "NumPy"],
    ["stripe", "Stripe SDK"], ["twilio", "Twilio SDK"], ["@clerk/nextjs", "Clerk Auth"], ["next-auth", "NextAuth.js"],
    ["@auth0/nextjs-auth0", "Auth0"], ["resend", "Resend"], ["@react-email/components", "React Email"],
    ["tiptap", "Tiptap editor"], ["@tiptap/react", "Tiptap editor"], ["slate", "Slate editor"], ["monaco-editor", "Monaco Editor"],
    ["leaflet", "Leaflet maps"], ["mapbox-gl", "Mapbox GL"], ["recharts", "Recharts"], ["chart.js", "Chart.js"],
    ["framer-motion", "Framer Motion"], ["gsap", "GSAP"], ["shadcn-ui", "shadcn/ui"],
    ["lucide-react", "Lucide icons"], ["lucide", "Lucide icons"],
    ["@tanstack/react-query", "TanStack Query"], ["zustand", "Zustand"],
    ["react-dom", "React DOM"], ["class-variance-authority", "CVA"],
    ["@radix-ui/react-icons", "Radix Icons"],
  ];
  for (const [dep, label] of libDeps) addNode(dep, label, libraries, "Library");

  const pushCategory = (id: string, label: string, items: TechItem[]) => {
    if (items.length) categories.push({ id, label, items: dedupeItems(items) });
  };
  pushCategory("frameworks", "Frameworks & UI", frameworks);
  pushCategory("runtimes", "Languages & Runtimes", runtimes);
  pushCategory("data", "Databases & Data", data);
  pushCategory("agent-ml", "Agents & Machine Learning", agentItems);
  pushCategory("infrastructure", "Infrastructure & DevOps", infra);
  pushCategory("libraries", "Major Libraries", libraries);
  return categories;
}

function dedupeItems(items: TechItem[]): TechItem[] {
  const seen = new Set<string>();
  return items.filter((i) => {
    const key = `${i.name}-${i.evidence}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const BLOCKED_DOMAIN_SUFFIXES = [
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "example.com",
  "github.com",
  "githubusercontent.com",
  "github.dev",
  "githubassets.com",
  "shields.io",
  "badgen.net",
  "codecov.io",
  "coveralls.io",
  "travis-ci.org",
  "travis-ci.com",
  "scorecard.dev",
  "securityscorecards.dev",
  "bestpractices.dev",
  "pepy.tech",
  "trendshift.io",
  "readme-i18n.com",
  "hits.seeyoufarm.com",
  "visitor-badge.laobi.icu",
  "github-readme-stats.vercel.app",
  "camo.githubusercontent.com",
  "img.shields.io",
];

function classifyDomain(host: string, url: string): DomainInfo["kind"] {
  if (/^docs?\./.test(host) || host.includes("readthedocs.io") || host.includes("gitbook.io") || host.includes("docusaurus") || host.includes("mkdocs") || /\/docs?\//.test(url)) return "docs";
  if (host.endsWith(".vercel.app") || host.endsWith(".netlify.app") || host.endsWith(".github.io") || host.startsWith("demo.") || host.startsWith("playground.")) return "demo";
  if (
    ["npmjs.com", "pypi.org", "crates.io", "pkg.go.dev", "rubygems.org", "packagist.org", "nuget.org", "chromewebstore.google.com", "addons.mozilla.org", "microsoftedge.microsoft.com", "extensions.gnome.org", "marketplace.visualstudio.com"].some(
      (h) => host === h || host.endsWith(`.${h}`),
    )
  )
    return "package";
  if (["discord.gg", "discord.com", "slack.com", "twitter.com", "x.com", "linkedin.com", "youtube.com", "youtu.be", "reddit.com", "t.me", "telegram.org"].some((h) => host === h || host.endsWith(`.${h}`))) return "community";
  if (host.startsWith("app.") || host.endsWith(".app") || host.endsWith(".io") || host.endsWith(".com")) return "discovered";
  return "discovered";
}

function extractDomains(input: { meta: GitHubMetadata; files: EvidenceFile[]; readmeText: string }): DomainInfo[] {
  const { meta, files, readmeText } = input;
  const domains: DomainInfo[] = [];
  const seenHosts = new Set<string>();

  const add = (rawUrl: string, kind: DomainInfo["kind"], source: string) => {
    try {
      const u = new URL(rawUrl);
      if (!/^https?:$/.test(u.protocol)) return;
      const host = u.hostname.replace(/^www\./, "").toLowerCase();
      if (!host || seenHosts.has(host)) return;
      if (BLOCKED_DOMAIN_SUFFIXES.some((blocked) => host === blocked || host.endsWith(`.${blocked}`))) return;
      seenHosts.add(host);
      domains.push({ domain: host, url: u.toString(), kind, source });
    } catch {
      /* ignore invalid URLs */
    }
  };

  // Only explicit owner-provided properties earn the "official" label.
  if (meta.homepage) add(meta.homepage, "official", "GitHub repository homepage");

  const cname = files.find((f) => f.path.toUpperCase() === "CNAME");
  if (cname?.content.trim()) {
    const host = cname.content.trim().split(/\s+/)[0];
    if (host) add(`https://${host}`, "official", "CNAME file");
  }

  const urlRe = /https?:\/\/[^\s)"'`><\\]+/g;
  const urls = readmeText.match(urlRe) ?? [];
  for (const raw of urls) {
    const url = raw.replace(/[.,;!?]+$/, "");
    let host = "";
    try {
      host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    } catch {
      continue;
    }
    if (BLOCKED_DOMAIN_SUFFIXES.some((blocked) => host === blocked || host.endsWith(`.${blocked}`))) continue;
    add(url, classifyDomain(host, url), "README link");
  }

  const rank: Record<DomainInfo["kind"], number> = { official: 0, docs: 1, demo: 2, package: 3, community: 4, discovered: 5 };
  return domains.sort((a, b) => rank[a.kind] - rank[b.kind] || a.domain.localeCompare(b.domain)).slice(0, 14);
}

function estimateDependencies(p: EngineeringProfile, meta: GitHubMetadata): DependencyEstimate | null {
  const runtimeDeps = [...p.pkgDeps.keys()].filter((d) => !d.startsWith("@types/"));
  if (p.pkg) {
    const direct = runtimeDeps.length;
    if (direct === 0) {
      return {
        ecosystem: "npm (Node.js)",
        directDependencies: 0,
        note: "No runtime npm dependencies declared — the package is self-contained; only the source checkout size applies.",
      };
    }
    return {
      ecosystem: "npm (Node.js)",
      directDependencies: direct,
      note: `Source checkout is ${meta.sizeKb ? `reported by GitHub at ${(meta.sizeKb / 1024).toFixed(1)} MB` : "measured below"}. A typical node_modules tree for ${direct} direct runtime dependencies adds roughly ${direct * 2}–${direct * 12} MB (native packages, build tooling and lockfile resolution can make it much larger). Treat this as a planning range, not a measurement.`,
      minBytes: direct * 2 * 1024 * 1024,
      maxBytes: direct * 12 * 1024 * 1024,
    };
  }
  const req = p.fileText("requirements.txt") + "\n" + p.fileText("pyproject.toml");
  if (p.manifests.some((m) => m.kind === "python") || req.trim()) {
    const names = req
      .split(/\r?\n/)
      .map((l) => l.replace(/#.*/, "").trim())
      .filter((l) => l && !l.startsWith("-") && !l.startsWith("["))
      .map((l) => l.split(/[<>=~\[]/)[0].trim())
      .filter(Boolean);
    const direct = new Set(names).size;
    return {
      ecosystem: "Python (pip)",
      directDependencies: direct,
      note: `Rough planning estimate: ${direct} direct Python dependencies commonly add ${direct * 5}–${direct * 40} MB to a virtual environment (ML/data packages such as torch, pandas or CUDA wheels can exceed 1–2 GB).`,
      minBytes: direct * 5 * 1024 * 1024,
      maxBytes: direct * 40 * 1024 * 1024,
    };
  }
  if (p.manifests.some((m) => m.kind === "go")) {
    return { ecosystem: "Go modules", directDependencies: 0, note: "Go compiles to a single static binary; downloaded module cache and build output are the main additional disk use." };
  }
  return null;
}
