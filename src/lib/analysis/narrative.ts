import type {
  Audience,
  Capability,
  EvidenceRef,
  Improvement,
  MerqatoUse,
  NewIdea,
  ProductOpportunity,
  ReusablePart,
  BuildNeed,
  SafetyAssessment,
  UseCase,
} from "../types";
import type { GitHubMetadata } from "../github";
import type { EngineeringInsights, EngineeringProfile } from "./engineering";
import type { CostAssessment, LicenseAssessment } from "../types";
import { buildPurposeInsight, engineeringReadiness } from "./purpose";

// Evidence-grounded narrative generator. Every generated claim is anchored to a
// real README section, manifest dependency, config file or tree path. Sections
// that are MerQato proposals are explicitly labelled as such.

export interface NarrativeSections {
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
  keywords: string[];
  evidenceNotes: string[];
  safety?: SafetyAssessment | null;
  purposeId?: string;
  purposeSignals?: string[];
}

interface Section {
  heading: string | null;
  level: number;
  body: string;
  bullets: string[];
}

function cleanInline(md: string): string {
  return md
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function splitSections(readme: string): { preamble: string; sections: Section[] } {
  const lines = readme.split(/\r?\n/);
  const preambleLines: string[] = [];
  const sections: Section[] = [];
  let current: Section | null = null;
  let inFence = false;

  for (const rawLine of lines) {
    const line = rawLine;
    if (/^\s*```/.test(line)) inFence = !inFence;
    const h = line.match(/^(#{1,4})\s+(.+?)\s*#*\s*$/);
    if (h && !inFence) {
      current = { heading: cleanInline(h[2]), level: h[1].length, body: "", bullets: [] };
      sections.push(current);
      continue;
    }
    const bullet = line.match(/^\s*(?:[-*+]|\d+\.)\s+(.+)$/);
    if (bullet && current && !inFence) {
      const text = cleanInline(bullet[1]);
      if (text.length > 3) current.bullets.push(text);
      current.body += `${text}\n`;
    } else if (current) {
      current.body += `${line}\n`;
    } else {
      preambleLines.push(line);
    }
  }

  const preamble = preambleLines
    .join("\n")
    .replace(/```[\s\S]*?```/g, " ")
    .split(/\n\s*\n/)
    .map((p) => cleanInline(p))
    .filter((p) => p.length > 24 && !/^!\[/.test(p))
    .join("\n\n");

  return { preamble, sections };
}

function sentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'`])/)
    .map((s) => s.trim())
    .filter((s) => s.length > 30 && s.length < 320);
}

function titleFrom(text: string, maxWords = 9): string {
  const words = cleanInline(text).split(/\s+/).slice(0, maxWords);
  let title = words.join(" ");
  if (cleanInline(text).split(/\s+/).length > maxWords) title += "…";
  return title.replace(/[:—-]+$/, "").trim();
}

// Keeps descriptive product bullets; drops shell/command snippets and badges.
function isProseBullet(raw: string): boolean {
  const t = cleanInline(raw);
  if (t.length < 20 || t.length > 280) return false;
  const letters = (t.match(/[A-Za-z]/g) ?? []).length;
  if (letters / Math.max(1, t.length) < 0.55) return false;
  if (/^https?:\/\//.test(t)) return false;
  if (/(docker compose|docker run|npm run|npm install|pnpm install|yarn add|pip install|git clone|curl -|wget |```|\.\/manage\.py|cargo (run|build)|go run|kubectl )/i.test(t)) return false;
  if (/^(run|install|setup|set up|start|deploy|build|clone|download|execute)\b[^.]{0,60}(docker|npm|pnpm|yarn|pip|git|bash|curl|terminal|command)/i.test(t)) return false;
  if (/!\[/.test(raw) || /shields\.io|badge/i.test(t)) return false;
  return true;
}

function ev(path: string, excerpt?: string): EvidenceRef {
  return { path, excerpt: excerpt ? excerpt.slice(0, 240) : undefined };
}

const KIND_LABELS: Record<string, string> = {
  cli: "command-line tool",
  "web-frontend": "web interface",
  "web-backend": "server/API application",
  fullstack: "full-stack application",
  library: "reusable code library",
  desktop: "desktop application",
  mobile: "mobile application",
  agent: "Agent-powered application",
  "self-hostable": "self-hostable service",
  "browser-extension": "browser extension",
  "vscode-extension": "editor extension",
};

export function buildNarrative(input: {
  meta: GitHubMetadata;
  eng: EngineeringInsights;
  license: LicenseAssessment;
  costs: CostAssessment;
  gitingestVersion?: string;
  fileCount: number;
  dirCount: number;
}): NarrativeSections {
  const { meta, eng, license, costs, fileCount, dirCount } = input;
  const p: EngineeringProfile = eng.profile;
  const readme = p.readme;
  const { preamble, sections } = readme ? splitSections(p.readmeText) : { preamble: "", sections: [] as Section[] };
  const purpose = buildPurposeInsight({ meta, p });

  const readmePath = readme?.path ?? "README (not found)";
  const featureSections = sections.filter((s) => s.heading && /feature|highlight|capabilit|why|what you get|includes?|built[- ]in|powerful/i.test(s.heading));
  const useCaseSections = sections.filter((s) => s.heading && /use cases?|use-cases|usecases?|examples?|scenarios?|when to use|applications?|recipes?/i.test(s.heading));

  const featureBullets = unique(featureSections.flatMap((s) => s.bullets)).filter(isProseBullet).slice(0, 14);
  const allBullets = unique(sections.flatMap((s) => s.bullets)).filter((b) => b.length > 18 && b.length < 300 && isProseBullet(b));

  // ---- What it does -------------------------------------------------------
  const kindPhrase = [...p.kinds].map((k) => KIND_LABELS[k]).filter(Boolean).slice(0, 3);
  const topTech = eng.techStack
    .flatMap((c) => c.items.slice(0, 3).map((i) => i.name))
    .slice(0, 5)
    .join(", ");

  const introParagraphs = preamble.split("\n\n").filter(Boolean);
  const whatParts: string[] = [];
  if (meta.description) whatParts.push(meta.description.trim());
  if (introParagraphs[0] && norm(introParagraphs[0]) !== norm(meta.description ?? "")) {
    whatParts.push(introParagraphs[0].slice(0, 760));
  } else if (introParagraphs[1]) {
    whatParts.push(introParagraphs[1].slice(0, 760));
  }
  const shapeParts: string[] = [];
  if (kindPhrase.length) shapeParts.push(`The repository is structured as a ${kindPhrase.join(" + ") }`);
  if (topTech) shapeParts.push(`its detected stack includes ${topTech}`);
  if (shapeParts.length) whatParts.push(`${shapeParts.join("; ")}.`);
  if (!readme) whatParts.push("No README was captured, so this summary is inferred from the repository metadata, manifests and real file tree rather than documentation.");
  const purposeLead =
    purpose.primary === "security-offensive"
      ? `${meta.name} is an autonomous offensive-security / Red Team agent that plans and executes authorized attack chains (reconnaissance, exploitation, privilege escalation, lateral movement and C2) with operator approval and sandbox isolation.`
      : purpose.primary === "security-defensive"
        ? `${meta.name} is defensive cybersecurity tooling used to scan, audit, detect or remediate security risks.`
        : purpose.primary === "agent"
          ? `${meta.name} is an autonomous agent / agentic-workflow project that plans and uses tools across multi-step tasks.`
          : "";
  const whatItDoes = [purposeLead, whatParts.join(" ")]
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

  const elevatorPitch = meta.description
    ? `${meta.fullName} — ${meta.description}`
    : `${meta.fullName} is a ${kindPhrase[0] ?? "software repository"} (${meta.languages.map((l) => l.name).slice(0, 3).join(", ") || "mixed codebase"}).`;

  // ---- Problem solved -----------------------------------------------------
  const problemSignals = /instead of|tired of|pain[- ]?point|problem|solves?|without (?:having|needing|writing)|difficult|complex|boilerplate|time[- ]consuming|manual(?:ly)?|slow|expensive|fragmented|repetitive|frustrat/i;
  const candidateSentences = [...sentences(introParagraphs.join(" ")), ...sentences(meta.description ?? "")];
  const problemSentences = candidateSentences.filter((s) => problemSignals.test(s)).slice(0, 2);
  let problemSolved: string;
  if (problemSentences.length) {
    problemSolved = problemSentences.join(" ");
  } else if (introParagraphs[0]) {
    problemSolved = `The documentation does not state a pain point explicitly. From its opening description, the project positions itself around: “${introParagraphs[0].slice(0, 300)}” The practical problem it addresses should be validated against the running tool before internal commitment.`;
  } else {
    problemSolved = `The repository lacks an explanatory README. Based on its detected structure (${[...p.domainTags].slice(0, 3).join(", ") || kindPhrase.join(", ") || "source code"}), it appears to provide a technical building block rather than a documented end-user product; the exact problem solved cannot be verified from the repository alone.`;
  }

  // ---- Use cases ----------------------------------------------------------
  const useCases: UseCase[] = [];
  const usedTitles = new Set<string>();
  const addUseCase = (title: string, description: string, evidence: EvidenceRef[]) => {
    const key = norm(title).slice(0, 60);
    if (!key || usedTitles.has(key)) return;
    usedTitles.add(key);
    useCases.push({ title: title.slice(0, 110), description: description.slice(0, 520), evidence: evidence.slice(0, 3) });
  };

  // 0) Purpose-aware curated use cases (accurate for security / agent / tool projects)
  for (const uc of purpose.useCases) addUseCase(uc.title, uc.description, uc.evidence);

  // 1) Explicit use-case / example sections
  for (const section of useCaseSections.slice(0, 3)) {
    const refs = [ev(readmePath, section.heading ? `## ${section.heading}` : undefined)];
    const proseBullets = section.bullets.filter(isProseBullet);
    if (proseBullets.length) {
      for (const b of proseBullets.slice(0, 5)) {
        addUseCase(titleFrom(b), b, refs);
      }
    } else {
      for (const s of sentences(section.body.replace(/[#*`]/g, "")).filter((x) => isProseBullet(x)).slice(0, 3)) {
        addUseCase(titleFrom(s), s, refs);
      }
    }
  }

  // 2) Feature bullets become practical capabilities/use cases
  for (const b of featureBullets.slice(0, 6)) {
    const section = featureSections.find((s) => s.bullets.includes(b));
    addUseCase(titleFrom(b), b, [ev(readmePath, section?.heading ? `## ${section.heading}` : "Feature list")]);
  }

  // 4) Honest fallback grounded in tree/manifests
  if (useCases.length < 4) {
    addUseCase(
      "Study and reuse its architecture",
      `Engineering team reads the real code tree (${dirCount} folders, ${fileCount} files analyzed by Gitingest), manifests and configuration to understand patterns worth reusing in MerQato client projects.`,
      [ev("Gitingest tree", `${fileCount} files / ${dirCount} directories`), ...p.manifests.slice(0, 2).map((m) => ev(m.path))],
    );
    addUseCase(
      "Evaluate as a client-delivery building block",
      "Before adopting it, the team validates the setup path, license obligations and external costs documented in this report, then builds a small proof-of-concept for a resort, café or tour-operator scenario.",
      [ev(meta.githubUrl, meta.fullName)],
    );
  }

  // ---- Audiences ----------------------------------------------------------
  const audiences = purpose.audiences.length ? purpose.audiences : buildAudiences(p);

  // ---- MerQato uses (purpose-aware, never unrelated verticals) ------------
  const merqatoUses = purpose.merqatoUses;

  // ---- Product opportunities ---------------------------------------------
  const productOpportunities = purpose.productOpportunities;

  // ---- Improvements / our own version ------------------------------------
  const improvements = [...purpose.improvements, ...engineeringReadiness(p)];

  // ---- Reusable vs needs development -------------------------------------
  const reusableParts = buildReusableParts(p, license);
  const needsDevelopment = buildNeeds(p);

  // ---- Existing capabilities ---------------------------------------------
  const existingCapabilities: Capability[] = [];
  for (const b of featureBullets.slice(0, 9)) {
    const section = featureSections.find((s) => s.bullets.includes(b));
    existingCapabilities.push({
      capability: b.length > 170 ? `${b.slice(0, 167)}…` : b,
      evidence: `${readmePath}${section?.heading ? ` — “${section.heading}”` : ""}`,
    });
  }
  const scripts = p.pkg?.scripts as Record<string, string> | undefined;
  if (scripts) {
    for (const key of ["dev", "build", "start", "test", "lint", "migrate", "generate", "seed", "deploy"]) {
      if (scripts[key]) {
        existingCapabilities.push({ capability: `\`npm run ${key}\` — ${scripts[key].slice(0, 120)}`, evidence: "package.json scripts" });
      }
    }
  }
  if (p.pkg?.bin) {
    const bins = typeof p.pkg.bin === "string" ? [p.pkg.name] : Object.keys(p.pkg.bin);
    existingCapabilities.push({ capability: `Installable CLI command(s): ${bins.join(", ")}`, evidence: "package.json bin" });
  }
  if (p.hasPath(/docker-compose[\w.-]*\.ya?ml$|^compose\.ya?ml$/)) existingCapabilities.push({ capability: "One-command local/self-hosted stack via Docker Compose", evidence: "docker-compose configuration" });
  if (p.hasPath(/^\.github\/workflows\//)) existingCapabilities.push({ capability: "Automated CI workflows in GitHub Actions", evidence: ".github/workflows/" });
  if (p.kinds.has("has-tests")) existingCapabilities.push({ capability: "Automated test suite is present", evidence: "test files / test runner dependency" });
  if (existingCapabilities.length === 0) {
    for (const t of eng.techStack.flatMap((c) => c.items).slice(0, 8)) {
      existingCapabilities.push({ capability: `${t.name} detected in the project (${t.category})`, evidence: t.evidence });
    }
  }
  // Purpose-specific, evidence-backed capabilities (security agents, sandbox, etc.)
  for (const c of purpose.extraCapabilities) {
    if (!existingCapabilities.some((e) => e.capability === c.capability)) {
      existingCapabilities.push({ capability: c.capability, evidence: c.evidence });
    }
  }

  // ---- New MerQato ideas (purpose-aware, explicitly ours) ------------------
  const newIdeas = purpose.newIdeas;

  // ---- Keywords -----------------------------------------------------------
  const keywords = unique([
    ...meta.topics,
    ...(Array.isArray(p.pkg?.keywords) ? p.pkg.keywords.map(String) : []),
    purpose.primary,
    ...eng.techStack.flatMap((c) => c.items.slice(0, 2).map((i) => i.name.toLowerCase())),
    meta.name,
  ].map((k) => k.toLowerCase().trim()).filter((k) => k.length > 1 && k.length < 48)).slice(0, 28);

  // ---- Evidence notes -----------------------------------------------------
  const evidenceNotes: string[] = [];
  evidenceNotes.push(`Real repository tree retrieved with Gitingest${input.gitingestVersion ? ` ${input.gitingestVersion}` : ""}: ${fileCount} files across ${dirCount} folders (VCS internals excluded).`);
  if (readme) evidenceNotes.push(`README evidence: ${readme.path} (${(readme.size / 1024).toFixed(1)} KB) parsed for features and use cases.`);
  else evidenceNotes.push("No README file was captured; narrative relies on manifests, configuration and the real file tree.");
  if (eng.manifests.length) evidenceNotes.push(`Parsed manifest/config evidence: ${eng.manifests.map((m) => m.path).slice(0, 6).join(", ")}${eng.manifests.length > 6 ? ` +${eng.manifests.length - 6} more` : ""}.`);
  evidenceNotes.push(`GitHub metadata source: ${meta.source === "api" ? "official GitHub REST API" : "GitHub HTML fallback (API rate-limited)"}.`);
  if (costs.findings.length) evidenceNotes.push(`${costs.findings.length} cost/vendor signal(s) located in repository evidence.`);

  return {
    elevatorPitch,
    whatItDoes,
    problemSolved,
    useCases: useCases.slice(0, 10),
    audiences,
    merqatoUses,
    productOpportunities,
    improvements: improvements.slice(0, 8),
    reusableParts: reusableParts.slice(0, 8),
    needsDevelopment: needsDevelopment.slice(0, 7),
    existingCapabilities: existingCapabilities.slice(0, 18),
    newIdeas: newIdeas.slice(0, 6),
    keywords,
    evidenceNotes,
    safety: purpose.safety,
    purposeId: purpose.primary,
    purposeSignals: purpose.matchedSignals,
  };
}

function norm(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function unique<T>(arr: T[]): T[] {
  return [...new Set(arr)];
}

function buildProfileUseCases(p: EngineeringProfile, meta: GitHubMetadata): UseCase[] {
  const out: UseCase[] = [];
  const has = (tag: string) => p.domainTags.has(tag);
  const depEvidence = (dep: string): EvidenceRef => ev("package.json", `Dependency: ${dep}`);

  if (has("web-scraping")) {
    out.push({
      title: "Collect market and listing data at scale",
      description: "Use the project's extraction/crawling capabilities to gather public business listings, venue and tour-operator information, reviews or menu data for MerQato lead generation and market research in Palawan.",
      evidence: [p.hasDep("playwright", "puppeteer") ? depEvidence(p.hasDep("playwright") ? "playwright" : "puppeteer") : ev("README / dependencies", "Scraping-related dependency or description detected")],
    });
  }
  if (has("agent-assistant")) {
    out.push({
      title: "Build an agent concierge or internal knowledge assistant",
      description: "Apply its LLM/RAG/agent patterns to a resort guest concierge, a client-facing FAQ assistant, or an internal knowledge base over SOPs, bookings and client documents. Verify which model/API keys are required first.",
      evidence: [ev("dependency manifest", "Agent/LLM integration detected"), ev("README", meta.description ?? "Agent capability indicated")],
    });
  }
  if (has("booking-scheduling") || has("travel-hospitality")) {
    out.push({
      title: "Power direct bookings for tours and stays",
      description: "Adapt its scheduling/booking concepts for Palawan tour operators, resorts and cafés: availability, reservations, confirmations and guest messaging, reducing commission dependence on large marketplaces.",
      evidence: [ev("README / project topics", "Booking, travel or hospitality domain signals detected")],
    });
  }
  if (has("ecommerce") || has("retail-hospitality-ops")) {
    out.push({
      title: "Launch online ordering or a shop for a café/restaurant",
      description: "Use its cart/checkout/product patterns as the basis for a café or restaurant online menu, ordering and payment flow, with local payment and pickup/delivery options added by MerQato.",
      evidence: [ev("README / dependencies", "Commerce or hospitality-operations signals detected")],
    });
  }
  if (has("automation-workflow") || p.kinds.has("cli")) {
    out.push({
      title: "Automate follow-ups, imports and admin work",
      description: "Run its workflows/CLI against repetitive small-business operations: inbound inquiry parsing, CRM updates, proposal generation, scheduled reports, file conversions and customer follow-up sequences.",
      evidence: [p.pkg?.bin ? ev("package.json bin", "CLI command declared") : ev("README / scripts", "Automation/workflow capability detected")],
    });
  }
  if (has("content-cms")) {
    out.push({
      title: "Deliver editable client websites and landing pages faster",
      description: "Use its CMS/content or page-building foundation to give resort, café and tour-operator clients editable websites, campaign landing pages and menus without rebuilding content infrastructure each time.",
      evidence: [ev("README / dependencies", "CMS/content tooling signals detected")],
    });
  }
  if (has("dashboard-analytics")) {
    out.push({
      title: "Create client portals and operational dashboards",
      description: "Deploy its dashboard/charting patterns for bookings, inquiries, occupancy, campaign performance or review monitoring — giving small-business owners a clear weekly operational view.",
      evidence: [ev("README / dependencies", "Dashboard/analytics signals detected")],
    });
  }
  if (has("crm-leads")) {
    out.push({
      title: "Track and convert inbound inquiries",
      description: "Adapt its CRM/lead/data models to capture website and social inquiries, assign follow-up tasks and measure conversion — directly targeting the MerQato goal of spending less time on follow-ups and admin.",
      evidence: [ev("README / dependencies", "CRM/lead signals detected")],
    });
  }
  if (has("payments-billing")) {
    out.push({
      title: "Add billing, invoices or subscription packages",
      description: "Leverage its payment/billing integration for client retainers, deposits, tour payments or maintenance plans. Check the payment provider fees and add local methods such as GCash/Maya where needed.",
      evidence: [p.hasDep("stripe") ? depEvidence("stripe") : ev("dependency/config", "Billing/payment signals detected")],
    });
  }
  if (has("documents")) {
    out.push({
      title: "Automate documents, invoices and data extraction",
      description: "Use its PDF/OCR/form capabilities for invoices, booking forms, permits and client onboarding documents — reducing manual data entry for MerQato and its clients.",
      evidence: [ev("README / dependencies", "Document-processing signals detected")],
    });
  }
  if (has("messaging-notifications") || has("email-messaging")) {
    out.push({
      title: "Set up guest and customer messaging",
      description: "Combine its email/SMS/notification tooling with booking and CRM events to send confirmations, reminders, review requests and re-engagement messages. Account for per-message provider costs.",
      evidence: [ev("environment/config or dependencies", "Messaging/email integration detected")],
    });
  }
  if (p.kinds.has("self-hostable")) {
    out.push({
      title: "Self-host for cost control and data ownership",
      description: "Run the stack on a MerQato-managed VPS or client cloud account using its container/self-host setup, keeping client data in a controlled environment and avoiding per-seat SaaS fees.",
      evidence: [p.hasPath(/docker-compose/) ? ev("docker-compose file", "Container orchestration included") : ev("README", "Self-hosting documented")],
    });
  }
  if (out.length === 0) {
    out.push({
      title: "Use as a technical reference for a client project",
      description: "The team studies its architecture, dependencies and setup to decide whether to adopt, fork for a specific engagement, or build a lighter MerQato-native equivalent.",
      evidence: [ev(meta.githubUrl, meta.fullName)],
    });
  }
  return out;
}

function buildAudiences(p: EngineeringProfile): Audience[] {
  const out: Audience[] = [];
  const add = (name: string, why: string) => out.push({ name, why });
  if (p.kinds.has("cli") || p.kinds.has("library") || p.domainTags.has("developer-tools")) add("Software developers & engineering teams", "They integrate, extend or operate the tool as part of their development workflow.");
  if (p.kinds.has("web-backend") || p.kinds.has("self-hostable")) add("DevOps / platform operators", "They deploy, configure, monitor and self-host the service and its infrastructure dependencies.");
  if (p.kinds.has("agent") || p.domainTags.has("agent-assistant")) add("Product & agent teams", "They use its models, prompts, retrieval or agent patterns to build agent-assisted features.");
  if (p.domainTags.has("web-scraping") || p.domainTags.has("data-infrastructure")) add("Data & research teams", "They collect, process and analyze structured data using its pipelines.");
  if (p.domainTags.has("travel-hospitality") || p.domainTags.has("booking-scheduling")) add("Resorts, tour operators & hospitality teams", "They manage bookings, guest communication and operations for tourism businesses.");
  if (p.domainTags.has("ecommerce") || p.domainTags.has("retail-hospitality-ops")) add("Café, restaurant & retail operators", "They run menus, orders, inventory and customer sales.");
  if (p.domainTags.has("content-cms") || p.domainTags.has("media-design")) add("Marketers & content creators", "They produce, edit and publish digital content and creative assets.");
  if (p.domainTags.has("dashboard-analytics") || p.domainTags.has("crm-leads")) add("Small-business owners & operations staff", "They need leads, reporting and follow-up workflows without heavy admin.");
  if (out.length === 0) add("Technical founders and agency teams", "They evaluate whether the project can accelerate a product or client delivery.");
  return out.slice(0, 5);
}

function buildMerqatoUses(p: EngineeringProfile, meta: GitHubMetadata): MerqatoUse[] {
  const out: MerqatoUse[] = [];
  const add = (title: string, detail: string, groundedIn: string[]) => out.push({ title, detail, groundedIn });
  const stack = [...p.pkgDeps.keys()].slice(0, 6).join(", ");

  if (p.domainTags.has("web-scraping")) {
    add("Palawan market & lead intelligence", "Scrape and structure public listings of resorts, cafés, restaurants and tour operators (contacts, reviews, services) to feed MerQato's outbound research and proposal targeting.", ["Scraping/automation signals in repository", stack ? `Dependencies: ${stack}` : "Tree/manifest evidence"]);
  }
  if (p.domainTags.has("agent-assistant")) {
    add("Agent-assisted client research & proposals", "Use its agent patterns inside MerQato's own workflow: summarize client websites/reviews, draft proposals and generate content — extending the RepoIntel 'scan → understand → write' pipeline.", ["Agent integration detected in manifests/README"]);
    add("Guest concierge product for tourism clients", "Package a branded guest FAQ/concierge for resorts and tour operators using local knowledge bases (tours, pickup points, weather, ferry schedules).", ["Agent/knowledge capabilities evidenced in repo"]);
  }
  if (p.domainTags.has("booking-scheduling") || p.domainTags.has("travel-hospitality")) {
    add("Direct-booking product for Palawan operators", "Rebrand and localize the booking/scheduling foundation for tours, island-hopping, rooms and café reservations, with deposits via Stripe/GCash/Maya and guest reminders.", ["Booking/travel domain evidenced in README/topics"]);
  }
  if (p.domainTags.has("ecommerce") || p.domainTags.has("retail-hospitality-ops")) {
    add("Café & restaurant ordering starter", "Create a MerQato-branded online menu/ordering starter for Palawan cafés and restaurants, integrated with messaging order notifications and simple admin.", ["Commerce/ops domain signals"]);
  }
  if (p.domainTags.has("automation-workflow") || p.kinds.has("cli")) {
    add("Internal admin automation", "Automate MerQato's repetitive delivery work: repository/client research, content repurposing, report generation, lead enrichment and follow-up reminders — matching the studio's goal to cut admin time.", ["CLI/workflow capabilities detected", p.pkg?.bin ? "package.json bin entry" : "scripts/workflow code present"]);
  }
  if (p.domainTags.has("content-cms")) {
    add("Faster website delivery for small-business clients", "Use its CMS/content features as a reusable MerQato starter so resorts, cafés and tour operators can edit their own pages, menus and tour listings.", ["CMS/content signals in dependencies/README"]);
  }
  if (p.domainTags.has("dashboard-analytics") || p.domainTags.has("crm-leads")) {
    add("Client reporting & lead dashboard", "Offer a branded portal where clients see inquiries, bookings, review scores and campaign results — a tangible monthly retainer deliverable for MerQato Digital.", ["Dashboard/CRM domain signals"]);
  }
  if (p.domainTags.has("documents")) {
    add("Paperwork automation for bookings & permits", "Process booking forms, invoices and guest documents into structured records and automated emails.", ["Document/OCR/PDF signals"]);
  }
  if (p.kinds.has("self-hostable")) {
    add("MerQato-managed hosting package", "Deploy the project on behalf of clients with backups, updates and monitoring as a monthly care plan — a repeatable service rather than one-off code.", ["Docker/self-host artifacts in tree"]);
  }
  // Always-valid baseline
  add("Delivery accelerator evaluation", `Treat ${meta.fullName} as a candidate building block for MerQato client work: run a proof-of-concept against one real Palawan small-business scenario before any fork or commitment.`, [`Repository: ${meta.fullName}`, `Primary language: ${meta.primaryLanguage ?? "mixed"}`, stack ? `Stack: ${stack}` : "Stack inferred from tree"]);
  return out.slice(0, 6);
}

function buildOpportunities(p: EngineeringProfile, meta: GitHubMetadata, license: LicenseAssessment): ProductOpportunity[] {
  const out: ProductOpportunity[] = [];
  const legalOk = license.whiteLabelLegal.score >= 60;

  out.push({
    title: "Done-for-you deployment & branding package",
    detail: `Offer Palawan small businesses a launched, branded version of this software: hosting setup, logo/colors/domain, initial configuration, data import and training. ${legalOk ? "The repository license appears to permit rebranding with attribution." : "Resolve the license constraints in this report before selling a rebranded version."}`,
    complexity: "Medium",
    basis: "MerQato proposal — grounded in the project's detected stack and self-host/readiness evidence",
  });
  if (p.domainTags.has("travel-hospitality") || p.domainTags.has("booking-scheduling")) {
    out.push({ title: "Palawan tourism vertical product", detail: "Turn it into a tour/resort booking and guest-engagement product with local payments, ferry/weather info and multilingual guest messaging, sold to operators across El Nido, Coron and Puerto Princesa.", complexity: "High", basis: "MerQato proposal — booking/travel domain evidenced in repository" });
  }
  if (p.domainTags.has("agent-assistant")) {
    out.push({ title: "Agent concierge / knowledge-base subscription", detail: "Sell a managed agent assistant subscription to resorts and cafés, including knowledge setup, model-key management, prompt tuning and usage monitoring.", complexity: "Medium", basis: "MerQato proposal — agent integrations detected in manifests" });
  }
  if (p.domainTags.has("web-scraping")) {
    out.push({ title: "Market intelligence & lead lists as a service", detail: "Package cleaned Palawan business/tourism datasets and monitored competitor/review tracking as a subscription for MerQato clients and the studio's own sales.", complexity: "Medium", basis: "MerQato proposal — extraction capabilities detected" });
  }
  if (p.domainTags.has("ecommerce") || p.domainTags.has("retail-hospitality-ops")) {
    out.push({ title: "Branded ordering system for food & beverage", detail: "Offer cafés/restaurants a branded online ordering + order-notification + menu-management package with local payment rails.", complexity: "High", basis: "MerQato proposal — commerce/ops signals detected" });
  }
  out.push({
    title: "Care & maintenance retainer",
    detail: "Provide updates, security patches, backups, uptime monitoring, dependency upgrades and small feature changes as a monthly retainer — open-source projects need ongoing ownership clients usually lack.",
    complexity: "Low",
    basis: "MerQato proposal — service layer around the detected codebase",
  });
  out.push({
    title: "Internal MerQato tooling",
    detail: "Fork and adapt it for the studio's own research, proposal and client-delivery workflows (including RepoIntel-style intelligence), improving delivery speed before productizing externally.",
    complexity: "Medium",
    basis: "MerQato proposal — internal productivity",
  });
  return out;
}

function buildImprovements(p: EngineeringProfile, costs: CostAssessment): Improvement[] {
  const out: Improvement[] = [];
  const hasPaidAi = costs.findings.some((f) => /openai|anthropic|replicate|fal|gemini/i.test(f.id) && f.severity === "critical");
  if (hasPaidAi) {
    out.push({ title: "Provider-agnostic agent layer with local/free model fallback", detail: "Add a model adapter so customers can use OpenRouter free models, their own keys, or a self-hosted Ollama model — removing hard vendor cost and making the product sellable without per-client API bills.", effort: "M", trigger: "Paid model API dependencies/keys detected in repository evidence" });
  }
  if (!p.hasDep("next-auth", "@clerk/nextjs", "@auth0/nextjs-auth0", "lucia", "better-auth") && (p.kinds.has("web-frontend") || p.kinds.has("web-backend"))) {
    out.push({ title: "Accounts, roles & multi-tenant workspaces", detail: "Add authentication, organizations/workspaces, roles and per-client data isolation required to sell a branded SaaS or client portal.", effort: "L", trigger: "No mainstream auth library detected in package manifests" });
  }
  if (!p.hasPath(/Dockerfile/) && (p.pkg || p.manifests.some((m) => ["python", "go", "ruby", "php"].includes(m.kind)))) {
    out.push({ title: "Containerize for one-command deployment", detail: "Add a production Dockerfile and docker-compose (app + database + volumes + backups) so MerQato can deploy predictably on a VPS and hand over a reproducible stack.", effort: "S", trigger: "Application manifest present but no Dockerfile found in tree" });
  }
  if (!p.kinds.has("has-tests")) {
    out.push({ title: "Add a safety test suite and CI checks", detail: "Introduce unit/integration tests for the core flows plus GitHub Actions for lint/test/build before rapid white-label modification.", effort: "M", trigger: "No test runner dependency or tests/ directory detected" });
  }
  if (!p.hasPath(/\.github\/workflows\//)) {
    out.push({ title: "Automate CI, releases and dependency updates", detail: "Add CI workflows, Dependabot/Renovate and semantic releases to keep the maintained fork secure and current.", effort: "S", trigger: "No .github/workflows directory in the real tree" });
  }
  out.push({ title: "White-label theming & branding configuration", detail: "Add a brand settings layer (name, logo, domain, colors, email templates, favicon, legal pages) stored per deployment or tenant, so each MerQato client gets a distinct product without code forks.", effort: "M", trigger: "Required for the MerQato rebranding workspace" });
  if (p.domainTags.has("travel-hospitality") || p.domainTags.has("ecommerce") || p.domainTags.has("booking-scheduling")) {
    out.push({ title: "Philippine market integrations", detail: "Add GCash/Maya payments, local SMS providers (e.g. Semaphore), email deliverability, Google Maps/Place details and multilingual guest messaging for Palawan customers.", effort: "M", trigger: "Commerce/travel domain profile" });
  }
  out.push({ title: "Onboarding, documentation & admin analytics", detail: "Add non-technical onboarding, setup wizards, in-app help, audit logs, backup/export and basic usage analytics so resort/café owners can operate it without engineering help.", effort: "M", trigger: "Small-business target users per MerQato brand brief" });
  if (!p.kinds.has("documented")) {
    out.push({ title: "Operator-level documentation and runbooks", detail: "Write deployment runbooks, backup/restore guides and client-facing help articles; the upstream README is developer-oriented or missing.", effort: "S", trigger: "No docs/ folder captured in tree" });
  }
  return out;
}

function roleForDir(name: string): string {
  const n = name.toLowerCase();
  if (/^(src|lib|core|packages|internal|pkg)$/.test(n)) return "Core source/library of the product — the main reusable logic.";
  if (/components|ui/.test(n)) return "Reusable UI components and interface building blocks.";
  if (/pages|app|routes|views|screens/.test(n)) return "Application screens, routes and user flows.";
  if (/api|server|backend|services|functions/.test(n)) return "Backend/API surface and business services.";
  if (/db|database|prisma|drizzle|migrations|models/.test(n)) return "Data models, schema and migrations.";
  if (/docs?/.test(n)) return "Project documentation — useful for understanding and handover.";
  if (/scripts|bin|cli/.test(n)) return "Automation scripts or CLI entry points.";
  if (/tests?|__tests__|e2e/.test(n)) return "Automated tests documenting expected behavior.";
  if (/config|configuration/.test(n)) return "Build/runtime configuration.";
  if (/public|assets|static/.test(n)) return "Static assets, images and fonts.";
  return `Project module “${name}” — inspect its contents for reusable logic.`;
}

function buildReusableParts(p: EngineeringProfile, license: LicenseAssessment): ReusablePart[] {
  const out: ReusablePart[] = [];
  const licenseNote =
    license.category === "permissive" || license.category === "public-domain"
      ? `${license.spdxId ?? license.name} permits reuse with the required attribution.`
      : license.category.includes("copyleft")
        ? `${license.spdxId ?? license.name} is copyleft: reused/modified parts must comply with source-sharing obligations.`
        : license.category === "unknown"
          ? "License unverified — confirm reuse rights before extracting code."
          : "No reuse right is granted by the detected license — treat as reference only.";

  for (const dir of p.topDirs.slice(0, 6)) {
    out.push({ part: `${dir}/`, detail: roleForDir(dir), licenseNote });
  }
  if (p.pkg?.name) {
    out.push({ part: `Package “${p.pkg.name}”${p.pkg.version ? ` v${p.pkg.version}` : ""}`, detail: p.pkg.description ? cleanInline(String(p.pkg.description)) : "The published package/module itself can be depended on or forked.", licenseNote });
  }
  if (out.length === 0) {
    for (const f of p.topFiles.slice(0, 5)) out.push({ part: f, detail: "Top-level source/config file in a compact repository.", licenseNote });
  }
  out.push({ part: "Manifest-defined dependencies", detail: `The dependency choices (${[...p.pkgDeps.keys()].slice(0, 5).join(", ") || "see manifests"}) provide a proven stack to reuse in MerQato starters.`, licenseNote: "Each dependency has its own license — verify via an SBOM scan." });
  return out;
}

function buildNeeds(p: EngineeringProfile): BuildNeed[] {
  const out: BuildNeed[] = [];
  if (!p.hasDep("next-auth", "@clerk/nextjs", "@auth0/nextjs-auth0", "lucia", "better-auth", "@supabase/supabase-js", "firebase-admin")) {
    out.push({ part: "Authentication & accounts", detail: "No complete auth solution detected; sign-up, login, roles, password reset and session security must be built or integrated." });
  } else {
    out.push({ part: "Product-grade multi-tenancy & roles", detail: "An auth/vendor SDK exists, but organization/workspace isolation, role models and per-client branding still need design." });
  }
  if (!p.hasDep("stripe", "paddle-sdk", "@lemonsqueezy/lemonsqueezy.js")) {
    out.push({ part: "Billing & packaging", detail: "No billing integration detected; subscriptions, invoices, deposits (GCash/Maya/Stripe) and plan enforcement must be added for a sellable product." });
  }
  out.push({ part: "MerQato brand & marketing layer", detail: "New product name, logo, domain, landing page, legal pages, email templates and onboarding copy — captured in the Our Branding workspace." });
  if (!p.hasPath(/Dockerfile/)) out.push({ part: "Deployment & operations", detail: "Production containerization, CI/CD, backups, monitoring, error tracking and runbooks need to be established." });
  if (!p.kinds.has("has-tests")) out.push({ part: "Quality assurance", detail: "Tests and staging environment are missing; build a regression suite before modifying core flows." });
  out.push({ part: "Local-market integrations & support", detail: "Philippine payments/SMS, tourism data, content migration, staff training and ongoing support are net-new services MerQato provides." });
  return out;
}

function buildNewIdeas(p: EngineeringProfile): NewIdea[] {
  const ideas: NewIdea[] = [];
  ideas.push({ idea: "MerQato-branded vertical starter", detail: "Productize the evaluation as a ready-to-sell Palawan small-business package with branded client portal, onboarding wizard and care plan." });
  if (p.domainTags.has("agent-assistant") || p.kinds.has("agent")) {
    ideas.push({ idea: "Agent proposal & research copilot for MerQato", detail: "Extend the same scan/analysis pipeline to client websites and RFP documents so the studio can produce evidence-based proposals in minutes." });
  }
  ideas.push({ idea: "Community & partnership distribution", detail: "Release a localized free tier for Palawan tourism associations and cooperatives, converting operators to managed hosting and custom features." });
  ideas.push({ idea: "Data partnership with local tourism", detail: "With consent, aggregate anonymized booking/review demand signals to advise tour operators and create a differentiated market-intelligence product." });
  if (p.domainTags.has("web-scraping")) {
    ideas.push({ idea: "Lead-enrichment micro-service", detail: "Wrap the extraction capability in an internal API that feeds MerQato's CRM with fresh business and contact data." });
  }
  return ideas;
}
