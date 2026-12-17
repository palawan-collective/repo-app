import type {
  Audience,
  EvidenceRef,
  Improvement,
  MerqatoUse,
  NewIdea,
  ProductOpportunity,
  SafetyAssessment,
  UseCase,
} from "@/lib/types";
import type { GitHubMetadata } from "@/lib/github";
import type { EngineeringProfile } from "@/lib/analysis/engineering";

// Purpose-aware intelligence. The old keyword soup mapped every repository to
// the same tourism / lead-gen template. This module classifies the project's
// real purpose from authoritative signals (GitHub topics, title/H1, headings,
// manifests, real paths) and supplies accurate, evidence-grounded narratives —
// with a dedicated, responsible cybersecurity / red-team playbook.

export type PurposeId =
  | "security-offensive"
  | "security-defensive"
  | "agent"
  | "developer-tool"
  | "generic-software";

export interface PurposeContext {
  meta: GitHubMetadata;
  p: EngineeringProfile;
}

export interface PurposeInsight {
  primary: PurposeId;
  matchedSignals: string[];
  safety: SafetyAssessment | null;
  useCases: UseCase[];
  audiences: Audience[];
  merqatoUses: MerqatoUse[];
  productOpportunities: ProductOpportunity[];
  improvements: Improvement[];
  newIdeas: NewIdea[];
  extraCapabilities: Array<{ capability: string; evidence: string }>;
}

function blob(meta: GitHubMetadata, path: string): EvidenceRef {
  return { path, url: `https://github.com/${meta.owner}/${meta.name}/blob/${meta.defaultBranch ?? "HEAD"}/${path}` };
}

function cleanProse(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[*_`>#-]/g, " ")
    .replace(/\s+/g, " ");
}

function countRegex(text: string, patterns: RegExp[]): number {
  return patterns.reduce((n, re) => n + (re.test(text) ? 1 : 0), 0);
}

export function classifyPurpose({ meta, p }: PurposeContext): { primary: PurposeId; matched: string[] } {
  const topics = (meta.topics ?? []).map((t) => t.toLowerCase());
  const h1 = (p.readmeHeadings.find((h) => h.level === 1)?.title ?? "").toLowerCase();
  const description = (meta.description ?? "").toLowerCase();
  const headings = p.readmeHeadings.map((h) => h.title.toLowerCase()).join(" | ");
  const body = cleanProse(p.readmeText).slice(0, 14000).toLowerCase();
  const deps = [...p.pkgDeps.keys()].join(" ").toLowerCase();
  const authority = `${topics.join(" ")} ${description} ${h1}`;

  const matched: string[] = [];

  const offensiveTopicHits = topics.filter((t) =>
    ["pentest", "pentesting", "penetration-testing", "ai-penetration-testing", "autonomous-exploit-testing", "hacking", "red-team", "redteam", "offensive-security", "exploit", "exploit-development", "c2", "post-exploitation", "adversarial"].includes(t),
  );
  const offensivePatterns: RegExp[] = [
    /autonomous red team/,
    /red team agent/,
    /\bred team\b/,
    /penetration test/,
    /\bpentest/,
    /offensive security/,
    /exploit chain/,
    /autonomous exploit/,
    /kill chain/,
    /privilege escalation/,
    /lateral movement/,
    /command and control/,
    /\bc2\b/,
    /metasploit|msfconsole/,
    /sliver[- ]client|\bsliver c2\b/,
    /evil-winrm/,
    /bloodhound/,
    /attack chain/,
    /adversary (simulation|emulation)/,
  ];
  const secOff = offensiveTopicHits.length * 3 + countRegex(authority, offensivePatterns) * 3 + countRegex(headings, offensivePatterns) * 2 + countRegex(body, offensivePatterns);
  if (secOff >= 3) matched.push(...offensiveTopicHits.map((t) => `GitHub topic: ${t}`), "Offensive-security / red-team language in README");

  const defensiveTopicHits = topics.filter((t) =>
    ["cybersecurity", "security", "vulnerability-scanner", "vulnerability-management", "sast", "dast", "devsecops", "appsec", "security-tools", "detection", "supply-chain-security"].includes(t),
  );
  const defensivePatterns: RegExp[] = [
    /vulnerability (scanner|management|assessment|disclosure)/,
    /\bsast\b/,
    /\bdast\b/,
    /dependency (audit|scan)/,
    /secret scan/,
    /\bsbom\b/,
    /security audit/,
    /security hardening/,
    /\bcve\b/,
    /responsible disclosure/,
    /security remediation/,
  ];
  const secDef = defensiveTopicHits.length * 3 + countRegex(authority, defensivePatterns) * 3 + countRegex(headings, defensivePatterns) * 2 + countRegex(body, defensivePatterns);
  if (secDef >= 3) matched.push(...defensiveTopicHits.map((t) => `GitHub topic: ${t}`), "Defensive-security language in repository");

  const agentTopicHits = topics.filter((t) => ["agent", "agents", "autonomous-agents", "multi-agent", "llm-agent", "agentic", "autonomous-agent"].includes(t));
  const agentPatterns: RegExp[] = [/autonomous agent/, /multi[- ]agent/, /agent orchestration/, /tool[- ]use agents?/, /\blanggraph\b/, /\blangchain\b/, /agentic workflow/, /specialist agents?/];
  const agentScore = agentTopicHits.length * 3 + countRegex(authority, agentPatterns) * 3 + countRegex(headings, agentPatterns) * 2 + countRegex(`${body} ${deps}`, agentPatterns);
  if (agentScore >= 3) matched.push(...agentTopicHits.map((t) => `GitHub topic: ${t}`), "Agent orchestration evidence (LangGraph/multi-agent/tool use)");

  let primary: PurposeId = "generic-software";
  if (secOff >= 3 && secOff >= secDef) primary = "security-offensive";
  else if (secDef >= 3) primary = "security-defensive";
  else if (agentScore >= 3) primary = "agent";
  else if (p.kinds.has("cli") || p.kinds.has("library") || p.domainTags.has("developer-tools")) primary = "developer-tool";

  return { primary, matched: [...new Set(matched)].slice(0, 8) };
}

export function buildPurposeInsight(ctx: PurposeContext): PurposeInsight {
  const { primary, matched } = classifyPurpose(ctx);
  if (primary === "security-offensive") return offensiveSecurityInsight(ctx.meta, matched);
  if (primary === "security-defensive") return defensiveSecurityInsight(ctx.meta, matched);
  if (primary === "agent") return agentInsight(ctx.meta, matched);
  if (primary === "developer-tool") return developerToolInsight(ctx.meta, matched);
  return genericInsight(ctx.meta, matched);
}

/* ------------------------------------------------------- SECURITY (OFFENSIVE) */

function offensiveSecurityInsight(meta: GitHubMetadata, matched: string[]): PurposeInsight {
  const readme = (path: string): EvidenceRef => blob(meta, path);
  const readmeAnchor = (anchor: string): EvidenceRef => ({
    path: `README.md · ${anchor}`,
    url: `https://github.com/${meta.owner}/${meta.name}/blob/${meta.defaultBranch ?? "HEAD"}/README.md`,
  });

  const safety: SafetyAssessment = {
    kind: "authorized-security-testing",
    headline: "Dual-use offensive security tool — explicit written authorization is mandatory",
    summary:
      "This is a professional autonomous Red Team / penetration-testing agent that executes realistic attack chains (reconnaissance, exploitation, privilege escalation, lateral movement, C2). It is legitimate security tooling for authorized engagements, but it is dual-use: running it against systems you do not own or lack written permission to test can be a serious crime. The project ships its own Rules-of-Engagement (RoE) / operator-approval workflow and an isolated Kali sandbox — those controls must be used, not bypassed.",
    projectDisclaimer: {
      quote:
        "Do not use this project on any system or network without explicit written authorization from the system owner. Unauthorized access to computer systems is illegal. You are solely responsible for your actions. The authors and contributors assume no liability for misuse.",
      source: "README.md · Disclaimer",
      url: `https://github.com/${meta.owner}/${meta.name}/blob/${meta.defaultBranch ?? "HEAD"}/README.md#disclaimer`,
    },
    legal: [
      "Only target systems/networks named in a signed Rules of Engagement / authorization with the asset owner (scope, windows, allowed techniques, emergency contacts).",
      "Unauthorized scanning, intrusion, exploitation, credential access or lateral movement may violate computer-misuse laws — in the Philippines this includes R.A. 10175 (Cybercrime Prevention Act); equivalents such as the CFAA apply in the US and similar statutes elsewhere.",
      "Apache-2.0 code licensing does NOT authorize attacks on third parties, and does not cover the third-party offensive tools it orchestrates (Metasploit, Sliver, BloodHound, Ghidra, etc.) or any model-provider terms.",
      "Capture and store evidence of authorization for every engagement; respect bug-bounty program rules and responsible-disclosure paths.",
    ],
    operational: [
      "Run only inside the project's isolated Kali/sandbox network; keep the operational sandbox network separate from management and production/corporate networks.",
      "Keep a human in the loop: operator-approved target + RoE/OPPLAN, and explicit confirmation for high-impact actions (active exploitation, C2, destructive commands, lateral movement).",
      "Start with read-only/recon and non-destructive validation; set rate, time and resource limits; ensure logging/audit trail of every agent action.",
      "Bring-your-own LLM keys drive agent decisions and token cost — use a sanctioned provider/key, budgets and, where possible, local models; do not send sensitive target data to unapproved models.",
      "Autonomous exploit agents can destabilize targets or persist tooling — never run them against production or live client systems without backups, rollback and an incident plan.",
    ],
    merqatoBoundary: [
      "MerQato Digital is a small web studio, not a licensed penetration-testing firm. We should NOT run autonomous exploitation against arbitrary client, resort, café or tour-operator websites.",
      "We MAY use this class of tool on MerQato-owned systems, local labs and staging environments, or on client assets only under a signed scope/authorization and — for active exploitation — in partnership with a certified security professional.",
      "Our client-facing offer should be defensive and consent-based: security hygiene, pre-launch checks, dependency/secret scanning, hardening, backups, monitoring and plain-language remediation, with active pentesting referred to qualified partners.",
    ],
  };

  const useCases: UseCase[] = [
    {
      title: "Run an operator-approved autonomous red-team engagement",
      description:
        "Security teams use the agent to execute a full adversary-style engagement against an in-scope, authorized target: it starts from an operator-approved target and Rules of Engagement, then orchestrates reconnaissance, exploitation, privilege escalation, lateral movement and C2 through a kill chain rather than a checkbox vulnerability scan. An orchestrator owns the operational plan (OPPLAN).",
      evidence: [readmeAnchor("What is Decepticon?"), readme("docs/engagement-workflow.md"), readme("docs/agents.md")],
    },
    {
      title: "Automate reconnaissance and attack-surface mapping",
      description:
        "The Reconnaissance specialist agent maps targets, services and paths from inside an isolated Kali sandbox, reducing the repetitive manual recon phase while keeping every action within the approved RoE scope.",
      evidence: [readmeAnchor("Agents"), readme("docs/agents.md")],
    },
    {
      title: "Drive interactive offensive tools without manual prompt wrangling",
      description:
        "Persistent tmux sessions with automatic prompt detection let the agent operate real interactive tools such as msfconsole/Metasploit, sliver-client (C2) and evil-winrm, sending follow-up commands when tools drop into interactive prompts.",
      evidence: [readmeAnchor("Why Decepticon?")],
    },
    {
      title: "Analyze Active Directory and attack paths",
      description:
        "BloodHound CE and a dual-homed Neo4j knowledge graph persist findings from inside the sandbox, while the Domain Specialist (AD) agent interprets attack paths and privilege relationships for defenders and red operators.",
      evidence: [readmeAnchor("Architecture"), readme("docs/knowledge-graph.md")],
    },
    {
      title: "Perform vulnerability research and reverse engineering",
      description:
        "Vulnerability Research and Reversing specialist agents pair with dynamically spawned REA/Ghidra workloads to analyze binaries, discover weaknesses and validate exploitability in the isolated lab.",
      evidence: [readmeAnchor("Agents"), readmeAnchor("Architecture")],
    },
    {
      title: "Train red-team operators and run CTF / range exercises",
      description:
        "In a owned lab range or CTF environment, the agent provides realistic adversary simulation and guided kill-chain practice for training security staff, with the sandbox containing all tooling and network activity.",
      evidence: [readmeAnchor("Why Decepticon?"), readme("docker-compose.havoc.yml")],
    },
    {
      title: "Turn offensive findings into defensive fixes",
      description:
        "The planned Offensive Vaccine / attack→defend→verify loop converts validated attack paths into remediation and re-tests that the fix works, giving blue teams prioritized, evidence-backed hardening.",
      evidence: [readmeAnchor("Why Decepticon?")],
    },
    {
      title: "Generate engagement plans and reports",
      description:
        "Optional Plan mode adds a discussion agent and seven planning documents alongside the read-only RoE, and the Analyst specialist turns captured findings into structured engagement documentation.",
      evidence: [readmeAnchor("What is Decepticon?"), readmeAnchor("Agents")],
    },
  ];

  const audiences: Audience[] = [
    { name: "Red team & penetration-test engineers", why: "They orchestrate authorized, realistic kill chains and interactive offensive tooling with agent assistance." },
    { name: "AppSec / DevSecOps & vulnerability researchers", why: "They validate exploitability, research weaknesses and verify fixes in isolated sandboxed runs." },
    { name: "SOC / blue-team & AD security engineers", why: "They use attack-path and BloodHound/Neo4j findings to understand and close lateral-movement risk." },
    { name: "Bug-bounty & CTF practitioners", why: "Within program rules and isolated ranges, they accelerate recon, exploitation practice and reporting." },
    { name: "Security educators & students", why: "They teach adversary tactics in a contained, reproducible lab with guardrails." },
  ];

  const merqatoUses: MerqatoUse[] = [
    {
      title: "Security self-checks of MerQato-owned and staging systems",
      detail:
        "Use this class of agent only on infrastructure MerQato owns, local labs, RepoIntel itself and staging environments — running read-only recon, dependency/secret checks and controlled lab exploitation to understand real attacker risk before clients rely on our deliverables.",
      groundedIn: ["Project Disclaimer (written authorization required)", "RoE / operator-approval workflow", "Hardened two-network Kali sandbox"],
    },
    {
      title: "Consent-based website security health-check for our small-business clients",
      detail:
        "For the resort, café and tour-operator websites MerQato builds, offer a defensive, non-destructive health check: dependency vulnerabilities, exposed secrets, security headers/TLS, backups, update posture and a plain-language remediation plan. Active exploitation or pentesting of client production sites is referred to a certified security partner under a signed RoE.",
      groundedIn: ["The studio builds and maintains client websites", "Repository ships SECURITY.md, .semgrep and .pip-audit-ignore hygiene", "MerQato service adjacency"],
    },
    {
      title: "OSS due-diligence for RepoIntel recommendations",
      detail:
        "Before the team adopts or white-labels security-sensitive open source for a client, inspect its agent capabilities, orchestrated third-party offensive tools, telemetry (TELEMETRY.md), model providers and license inventory (LICENSE + THIRD_PARTY_LICENSES.md) — exactly the hidden-cost/trust assessment RepoIntel provides.",
      groundedIn: ["TELEMETRY.md", "THIRD_PARTY_LICENSES.md", "Apache-2.0 LICENSE"],
    },
    {
      title: "Study safe agent-orchestration patterns for our own automation",
      detail:
        "Learn from its LangGraph orchestration, Docker-socket sandbox lifecycle, persistent-shell/tool adapters and human-approval (RoE/OPPLAN) design to make RepoIntel's scan runner and future client automations more robust and safe — without shipping offensive capabilities to non-security customers.",
      groundedIn: ["langgraph.json", "runtime/ and packages/ modules", "docs/architecture.md"],
    },
  ];

  const productOpportunities: ProductOpportunity[] = [
    {
      title: "Small-business website security check & hardening package",
      detail:
        "A fixed-scope, consent-based MerQato service for Palawan SMEs: non-intrusive external checks, dependency/secret scanning, headers/TLS and backup review, a plain-language risk report and prioritized cleanup. Active penetration testing is scoped separately and delivered with a certified security partner under written authorization.",
      complexity: "Medium",
      basis: "MerQato proposal — grounded in the repository's security tooling/hygiene and its explicit authorization disclaimer",
    },
    {
      title: "Security care & maintenance retainer",
      detail:
        "Monthly patching, dependency updates, secret scanning, backups, uptime and monitoring plus quarterly non-intrusive verification — the defensive operations small-business owners cannot do themselves.",
      complexity: "Low",
      basis: "MerQato proposal — repository demonstrates the ongoing tooling (Semgrep, pip-audit, pre-commit, containers) required for maintained software",
    },
    {
      title: "White-label security reporting portal for a partner security firm",
      detail:
        "MerQato supplies the branded RepoIntel-style reporting portal, evidence archive, scheduling and client communication; a licensed security partner supplies authorized testing and sign-off. Apache-2.0 permits reuse with attribution, but professional liability and qualifications remain with the security firm.",
      complexity: "High",
      basis: "MerQato proposal — Apache-2.0 license and the project's report/plan artifacts; service/partnership model",
    },
    {
      title: "Internal Trust & Safety layer for RepoIntel",
      detail:
        "Add the responsible-use banner, dual-use classification and legal-boundary guidance this report now demonstrates, so the library correctly labels security tooling and never pitches unauthorized attacks or unrelated verticals.",
      complexity: "Medium",
      basis: "MerQato proposal — directly motivated by this misclassification and the project's own Disclaimer",
    },
  ];

  const improvements: Improvement[] = [
    {
      title: "Hard scope and authorization guardrails",
      detail: "Enforce a target allowlist plus a stored, signed Rules-of-Engagement/engagement record; block public-internet targets by default; require an operator-approved OPPLAN before any active phase; keep an immutable audit log.",
      effort: "L",
      trigger: "Project's own Disclaimer and RoE/operator-approval model require explicit written authorization",
    },
    {
      title: "Human-in-the-loop for high-impact actions",
      detail: "Add explicit confirmation gates for exploitation, C2, credential use, lateral movement and destructive commands, with a read-only/recon-only safe mode and one-click emergency stop.",
      effort: "M",
      trigger: "Autonomous kill-chain and interactive offensive-tool control evidenced in README",
    },
    {
      title: "Safe-by-default sandbox and egress controls",
      detail: "Replicate the two-network isolation (management plane vs. operational sandbox), ephemeral Kali workloads, no route to production/corporate networks, rate limits, resource caps and egress logging for any MerQato-built variant.",
      effort: "M",
      trigger: "README Architecture: dedicated sandbox-net separated from decepticon-net; Docker-driven workload lifecycle",
    },
    {
      title: "Bring-your-own-model cost and data controls",
      detail: "Consolidate the ~40 provider keys behind one gateway (the project uses LiteLLM), support local/Ollama models, set per-engagement token budgets and block sending sensitive target data to unapproved providers.",
      effort: "M",
      trigger: ".env.example lists dozens of LLM provider keys; README Models & Providers + TELEMETRY.md",
    },
    {
      title: "Plain-language remediation reports for non-expert clients",
      detail: "Translate technical findings into prioritized, branded remediation steps with re-test verification — the bridge between a red-team tool and the small-business clients MerQato serves.",
      effort: "M",
      trigger: "Analyst/reporting agents and attack→defend→verify loop already described",
    },
  ];

  const newIdeas: NewIdea[] = [
    { idea: "Consent-based Website Safety Check for Palawan SMEs", detail: "A clearly non-offensive product: owner authorizes a hygiene/security check of their own website, receives a simple score and fixed-price cleanup." },
    { idea: "Authorization & Scope intake workflow", detail: "A reusable RoE/authorization template, scope checklist and signed-record archive any security engagement requires before tools run." },
    { idea: "RepoIntel dual-use trust labels", detail: "Automatically tag security/dual-use repositories and render the responsible-use and legal-boundary panel instead of generic commercialization advice." },
    { idea: "Certified-partner referral network", detail: "Refer active exploitation/pentest work to trusted certified testers; MerQato retains reporting, hardening, maintenance and the client relationship." },
  ];

  const extraCapabilities = [
    { capability: "16 specialist agents organized by kill-chain phase with a fresh context window per objective", evidence: "README.md · Agents / docs/agents.md" },
    { capability: "Operator-approved target with Rules of Engagement (RoE) and OPPLAN orchestration; optional 7-document Plan mode", evidence: "README.md · What is Decepticon?" },
    { capability: "Hardened Kali sandbox with two-network isolation (management plane vs. operational sandbox network)", evidence: "README.md · Why Decepticon? / Architecture" },
    { capability: "Interactive offensive-tool control via persistent tmux prompt detection (msfconsole, sliver-client, evil-winrm)", evidence: "README.md · Why Decepticon?" },
    { capability: "Bring-your-own LLM across ~40 providers through LiteLLM/LangGraph, including local-model paths", evidence: ".env.example · langgraph.json · README Models & Providers" },
    { capability: "Security hygiene in the repository itself: Semgrep, pip-audit ignores, pre-commit, SECURITY.md and Code of Conduct", evidence: ".semgrep/ · .pip-audit-ignore · .pre-commit-config.yaml · SECURITY.md" },
    { capability: "Apache-2.0 licensed with a third-party license inventory and telemetry documentation", evidence: "LICENSE · THIRD_PARTY_LICENSES.md · TELEMETRY.md" },
  ];

  return { primary: "security-offensive", matchedSignals: matched, safety, useCases, audiences, merqatoUses, productOpportunities, improvements, newIdeas, extraCapabilities };
}

/* -------------------------------------------------------- SECURITY (DEFENSIVE) */

function defensiveSecurityInsight(meta: GitHubMetadata, matched: string[]): PurposeInsight {
  const safety: SafetyAssessment = {
    kind: "standard",
    headline: "Defensive security tooling — verify scope and handling of findings",
    summary:
      "This is defensive security tooling (scanning, audit, detection or remediation). It is normally safe to run against your own assets, but scans can still generate load or surface sensitive vulnerabilities — run them only against systems you own or are authorized to assess, and handle disclosed findings responsibly.",
    legal: ["Only scan systems you own or have permission to test.", "Follow responsible disclosure for any vulnerabilities found in third-party software.", "Respect data-protection obligations when scan results contain personal data."],
    operational: ["Run in staging or with rate limits to avoid service impact.", "Restrict access to vulnerability reports and secrets.", "Keep scanner definitions/dependencies updated and review false positives."],
    merqatoBoundary: ["Use it to harden MerQato and client websites under maintenance contracts; do not overstate certification or compliance outcomes."],
  };
  const useCases: UseCase[] = [
    { title: "Continuously scan our own and client code for vulnerabilities", description: "Run dependency, secret, SAST/DAST or configuration checks in CI and maintenance windows, triage findings and verify fixes.", evidence: [blob(meta, "README.md")] },
    { title: "Produce a plain-language security posture report", description: "Turn scanner output into prioritized remediation guidance for small-business clients.", evidence: [blob(meta, "SECURITY.md")] },
  ];
  const audiences: Audience[] = [
    { name: "DevSecOps & platform engineers", why: "They integrate scanning and policy checks into pipelines and operations." },
    { name: "Small-business owners & agencies", why: "They need understandable risk visibility and maintained, patched websites." },
  ];
  return {
    primary: "security-defensive",
    matchedSignals: matched,
    safety,
    useCases,
    audiences,
    merqatoUses: [
      { title: "Client website hardening & maintenance", detail: "Use the tool to keep MerQato-built resorts/café/tour sites patched, secret-free and backed up, reported in plain language.", groundedIn: ["Defensive security tooling detected"] },
      { title: "Secure the RepoIntel delivery pipeline", detail: "Scan our own dependencies and deployments before shipping client work.", groundedIn: ["MerQato internal use"] },
    ],
    productOpportunities: [
      { title: "Website security care plan for SMEs", detail: "Monthly scanning, patching, backups and a simple risk report as a retainer.", complexity: "Low", basis: "MerQato proposal — defensive tooling evidence" },
    ],
    improvements: [
      { title: "Plain-language triage & remediation", detail: "Group findings by real-world risk and provide copy-paste fixes and re-test verification.", effort: "M", trigger: "Scanner outputs are usually developer-oriented" },
    ],
    newIdeas: [{ idea: "Client security dashboard", detail: "A branded, read-only view of site health and remediation progress for owners." }],
    extraCapabilities: [],
  };
}

/* -------------------------------------------------------------- AGENT (agentic) */

function agentInsight(meta: GitHubMetadata, matched: string[]): PurposeInsight {
  return {
    primary: "agent",
    matchedSignals: matched,
    safety: null,
    useCases: [
      { title: "Automate multi-step digital workflows with an autonomous agent", description: "Use the agent's planning, tool-use and orchestration to automate research, code or operations tasks with human review of important actions.", evidence: [blob(meta, "README.md")] },
      { title: "Build tailored internal assistants", description: "Connect the agent to internal documents, APIs and tools for research, summarization, data handling or developer productivity.", evidence: [blob(meta, "README.md")] },
    ],
    audiences: [
      { name: "Product & engineering teams", why: "They embed agentic automation into products and internal tooling." },
      { name: "Operations & research teams", why: "They delegate repetitive multi-step digital work with oversight." },
    ],
    merqatoUses: [
      { title: "Accelerate MerQato research and delivery", detail: "Use agentic automation for repository/client research, proposal drafting, content repurposing and internal ops — with human verification and evidence links.", groundedIn: ["Agent orchestration evidence in repository"] },
      { title: "Add guided assistants to client projects", detail: "Where a resort/café/tour client benefits, build a scoped assistant (FAQ, bookings support) grounded in their real content, with clear escalation to humans.", groundedIn: ["MerQato builds client websites and tools"] },
    ],
    productOpportunities: [
      { title: "Done-for-you agent setup & branding package", detail: "Configure the agent, prompts, tools, model provider and branding for a client or internal team, with training and a care plan.", complexity: "Medium", basis: "MerQato proposal — detected agent framework" },
      { title: "Internal MerQato automation retainer", detail: "Maintain and extend agent workflows as the studio's needs evolve.", complexity: "Medium", basis: "MerQato internal productivity" },
    ],
    improvements: [
      { title: "Guardrails, approvals and audit trail", detail: "Add human approval for external actions, scoped tool permissions, cost budgets and full run logs.", effort: "M", trigger: "Autonomous agent behavior" },
      { title: "Provider choice and local-model option", detail: "Support OpenRouter/free or local models to avoid hard API costs.", effort: "M", trigger: "Model-provider configuration" },
    ],
    newIdeas: [{ idea: "Evidence-first research copilot", detail: "Extend RepoIntel-style grounded analysis to client websites and documents with citations." }],
    extraCapabilities: [],
  };
}

/* ------------------------------------------------------------- DEVELOPER TOOL */

function developerToolInsight(meta: GitHubMetadata, matched: string[]): PurposeInsight {
  return {
    primary: "developer-tool",
    matchedSignals: matched,
    safety: null,
    useCases: [
      { title: "Adopt as a development building block", description: "Engineers use this CLI/library/framework to speed up building, testing or operating software; evaluate its API, license and dependencies before embedding it.", evidence: [blob(meta, "README.md")] },
    ],
    audiences: [{ name: "Software developers & platform teams", why: "They integrate or operate the tool in their delivery workflow." }],
    merqatoUses: [
      { title: "Delivery accelerator for MerQato client work", detail: "Run a small proof-of-concept against a real client need before adoption; keep attribution required by the license.", groundedIn: ["Developer-tool classification", "Repository manifests and tree"] },
      { title: "Internal engineering productivity", detail: "Use it inside RepoIntel and studio tooling where it measurably saves time.", groundedIn: ["MerQato internal use"] },
    ],
    productOpportunities: [
      { title: "Setup, branding & training package", detail: "Offer small-business clients a launched, configured and branded deployment plus handover training where the license permits.", complexity: "Medium", basis: "MerQato proposal — developer tooling and detected self-host/readiness" },
      { title: "Care & maintenance retainer", detail: "Updates, backups, monitoring and dependency care for deployments we hand over.", complexity: "Low", basis: "MerQato service model" },
    ],
    improvements: [
      { title: "Branding/theming and onboarding", detail: "Add a MerQato client-ready skin, setup wizard and non-developer documentation.", effort: "M", trigger: "White-label productization" },
      { title: "Deployment & backup automation", detail: "Containerize, add CI checks and runbooks for predictable handover.", effort: "S", trigger: "Operational readiness" },
    ],
    newIdeas: [{ idea: "Vertical starter for Palawan small teams", detail: "Only where the tool's actual function fits a client workflow — validated with a real engagement." }],
    extraCapabilities: [],
  };
}

/* ------------------------------------------------------------------ GENERIC */

function genericInsight(meta: GitHubMetadata, matched: string[]): PurposeInsight {
  return {
    primary: "generic-software",
    matchedSignals: matched,
    safety: null,
    useCases: [],
    audiences: [{ name: "Technical founders & agency teams", why: "They evaluate whether the project can accelerate a product or client delivery." }],
    merqatoUses: [
      { title: "Evaluate before building on it", detail: "Use RepoIntel's report to understand the real code tree, stack, license, costs and white-label fit, then run a focused proof-of-concept tied to a genuine MerQato or client need.", groundedIn: ["Full RepoIntel evidence report"] },
      { title: "Internal R&D reference", detail: "Study its architecture and reuse proven patterns in studio projects while respecting the detected license.", groundedIn: ["Repository tree and manifests"] },
    ],
    productOpportunities: [
      { title: "Guided adoption & proof-of-concept", detail: "A paid discovery + small implementation to validate fit for a specific small-business workflow before any productization.", complexity: "Medium", basis: "MerQato proposal — neutral, evidence-first adoption" },
      { title: "Care & maintenance retainer", detail: "Ongoing updates, security patches, backups and monitoring for anything we deploy for clients.", complexity: "Low", basis: "MerQato service model" },
    ],
    improvements: [
      { title: "Operator documentation & onboarding", detail: "Write non-developer setup/runbook guides and a guided onboarding flow.", effort: "S", trigger: "General productization readiness" },
    ],
    newIdeas: [{ idea: "Validate one real Palawan small-business use case", detail: "Before inventing a vertical product, confirm the tool solves a concrete resort/café/tour-operator problem with the client." }],
    extraCapabilities: [],
  };
}

// Clean engineering-readiness improvements independent of naive domain tags.
export function engineeringReadiness(p: EngineeringProfile): Improvement[] {
  const out: Improvement[] = [];
  if (!p.hasPath(/Dockerfile/)) out.push({ title: "Containerize for reproducible deployment", detail: "Add a production Dockerfile and compose stack with volumes and backups for predictable MerQato handover.", effort: "S", trigger: "No Dockerfile found in the real tree" });
  if (!p.kinds.has("has-tests")) out.push({ title: "Add a safety test suite and CI checks", detail: "Introduce core-flow tests plus lint/build in GitHub Actions before deep modification.", effort: "M", trigger: "No test runner or tests/ directory detected" });
  if (!p.hasPath(/^\.github\/workflows\//)) out.push({ title: "Automate CI and dependency updates", detail: "Add GitHub Actions and Dependabot/Renovate for build, test and security updates.", effort: "S", trigger: "No .github/workflows directory" });
  out.push({ title: "White-label branding & configuration layer", detail: "Add name/logo/domain/colors, branded email and legal pages stored per deployment or tenant.", effort: "M", trigger: "Required for MerQato rebranding workspace" });
  return out;
}
