import type { LanguageStat } from "./types";

// URL parsing + unauthenticated GitHub metadata retrieval.
// Public repository scans never require a GitHub token. GITHUB_TOKEN is used
// only opportunistically when the operator has configured one server-side.

export interface ParsedRepoUrl {
  owner: string;
  repo: string;
  canonicalUrl: string;
}

const OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?$/;

export function parseGitHubUrl(rawInput: string): ParsedRepoUrl | { error: string } {
  const input = rawInput.trim();
  if (!input) return { error: "Paste a GitHub repository URL to scan." };

  let candidate = input;
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return { error: "That does not look like a valid URL." };
  }

  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  if (host !== "github.com") {
    return { error: "RepoIntel currently scans public github.com repository URLs." };
  }

  const segments = url.pathname.split("/").filter(Boolean);
  if (segments.length < 2) {
    return { error: "Include both the owner and repository name, e.g. github.com/owner/repo." };
  }

  const owner = decodeURIComponent(segments[0]);
  let repo = decodeURIComponent(segments[1]);
  if (repo.endsWith(".git")) repo = repo.slice(0, -4);

  if (!OWNER_RE.test(owner) || !OWNER_RE.test(repo) || repo === "." || repo === "..") {
    return { error: "The owner or repository name contains invalid characters." };
  }

  return {
    owner,
    repo,
    canonicalUrl: `https://github.com/${owner}/${repo}`,
  };
}

export interface GitHubLicense {
  key: string | null;
  name: string | null;
  spdxId: string | null;
}

export interface GitHubMetadata {
  source: "api" | "html";
  fullName: string;
  name: string;
  owner: string;
  description: string | null;
  homepage: string | null;
  avatarUrl: string | null;
  ownerType: string | null;
  githubUrl: string;
  stars: number;
  forks: number;
  openIssues: number;
  subscribers: number;
  primaryLanguage: string | null;
  languages: LanguageStat[];
  license: GitHubLicense | null;
  defaultBranch: string | null;
  topics: string[];
  archived: boolean;
  isFork: boolean;
  sizeKb: number | null;
  pushedAt: string | null;
  updatedAt: string | null;
  createdAt: string | null;
  rateLimited?: boolean;
}

export class GitHubFetchError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "GitHubFetchError";
    this.status = status;
  }
}

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "RepoIntel-Repository-Intelligence",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  const token = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

async function fetchWithTimeout(url: string, init?: RequestInit, timeoutMs = 20_000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal, cache: "no-store" });
  } finally {
    clearTimeout(timer);
  }
}

function buildLanguages(data: Record<string, number>, primary: string | null): LanguageStat[] {
  const entries = Object.entries(data ?? {}).filter(([, bytes]) => typeof bytes === "number");
  const total = entries.reduce((sum, [, bytes]) => sum + bytes, 0);
  const langs = entries
    .map(([name, bytes]) => ({
      name,
      bytes,
      percent: total > 0 ? Math.round((bytes / total) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.bytes - a.bytes);
  if (langs.length === 0 && primary) {
    return [{ name: primary, bytes: 0, percent: 100 }];
  }
  return langs;
}

/** Best-effort HTML scraping fallback when the unauthenticated API is rate limited. */
async function fetchHtmlFallback(parsed: ParsedRepoUrl): Promise<GitHubMetadata | null> {
  try {
    const res = await fetchWithTimeout(parsed.canonicalUrl, {
      headers: { "User-Agent": "RepoIntel-Repository-Intelligence", Accept: "text/html" },
    });
    if (!res.ok) return null;
    const html = await res.text();

    const ogDesc = html.match(/<meta\s+property="og:description"\s+content="([^"]*)"/i)?.[1];
    const title = html.match(/<meta\s+property="og:title"\s+content="([^"]*)"/i)?.[1];
    const description = ogDesc ? decodeHtml(ogDesc) : null;

    const starsTitle = html.match(/id="repo-stars-counter-star"[^>]*title="([\d,]+)"/)?.[1];
    const starsAria = html.match(/aria-label="([\d,]+)\s+users? starred this repository"/i)?.[1];
    const stars = Number((starsTitle ?? starsAria ?? "0").replace(/,/g, "")) || 0;

    const licenseMatch =
      html.match(/>\s*([A-Za-z0-9 .+-]+? license)\s*<\/a>/i)?.[1] ??
      html.match(/"(?:license|spdxId)":"([^"]+)"/i)?.[1];

    const avatar =
      html.match(/<meta\s+property="og:image"\s+content="([^"]+)"/i)?.[1] ??
      `https://github.com/${parsed.owner}.png`;

    return {
      source: "html",
      fullName: `${parsed.owner}/${parsed.repo}`,
      name: parsed.repo,
      owner: parsed.owner,
      description,
      homepage: null,
      avatarUrl: avatar,
      ownerType: null,
      githubUrl: parsed.canonicalUrl,
      stars,
      forks: 0,
      openIssues: 0,
      subscribers: 0,
      primaryLanguage: null,
      languages: [],
      license: licenseMatch
        ? { key: null, name: decodeHtml(licenseMatch), spdxId: null }
        : null,
      defaultBranch: null,
      topics: [],
      archived: /This repository has been archived/i.test(html),
      isFork: /forked from/i.test(html),
      sizeKb: null,
      pushedAt: null,
      updatedAt: null,
      createdAt: null,
      rateLimited: true,
    };
  } catch {
    return null;
  }
}

function decodeHtml(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .trim();
}

export async function fetchGitHubMetadata(parsed: ParsedRepoUrl): Promise<GitHubMetadata> {
  const apiUrl = `https://api.github.com/repos/${parsed.owner}/${parsed.repo}`;
  let res: Response;
  try {
    res = await fetchWithTimeout(apiUrl, { headers: authHeaders() });
  } catch {
    const fallback = await fetchHtmlFallback(parsed);
    if (fallback) return fallback;
    throw new GitHubFetchError(
      "Could not reach GitHub. Check the URL and your network connection, then retry.",
      502,
    );
  }

  if (res.status === 404) {
    throw new GitHubFetchError(
      "GitHub repository not found. It may be private, renamed, or the URL may be misspelled.",
      404,
    );
  }

  if (res.status === 403 || res.status === 429) {
    const fallback = await fetchHtmlFallback(parsed);
    if (fallback) return fallback;
    throw new GitHubFetchError(
      "GitHub's unauthenticated API rate limit was reached and the page fallback failed. Wait a few minutes or set GITHUB_TOKEN on the server.",
      res.status,
    );
  }

  if (!res.ok) {
    throw new GitHubFetchError(`GitHub responded with HTTP ${res.status}.`, res.status);
  }

  const data = (await res.json()) as Record<string, any>;

  // Languages endpoint is best-effort; the main payload only carries the primary language.
  let languages: LanguageStat[] = [];
  try {
    const langRes = await fetchWithTimeout(`${apiUrl}/languages`, { headers: authHeaders() }, 15_000);
    if (langRes.ok) {
      const langData = (await langRes.json()) as Record<string, number>;
      languages = buildLanguages(langData, data.language ?? null);
    }
  } catch {
    languages = data.language ? [{ name: data.language, bytes: 0, percent: 100 }] : [];
  }

  return {
    source: "api",
    fullName: data.full_name ?? `${parsed.owner}/${parsed.repo}`,
    name: data.name ?? parsed.repo,
    owner: data.owner?.login ?? parsed.owner,
    description: data.description ?? null,
    homepage: data.homepage || null,
    avatarUrl: data.owner?.avatar_url ?? `https://github.com/${parsed.owner}.png`,
    ownerType: data.owner?.type ?? null,
    githubUrl: data.html_url ?? parsed.canonicalUrl,
    stars: data.stargazers_count ?? 0,
    forks: data.forks_count ?? 0,
    openIssues: data.open_issues_count ?? 0,
    subscribers: data.subscribers_count ?? 0,
    primaryLanguage: data.language ?? languages[0]?.name ?? null,
    languages,
    license: data.license
      ? {
          key: data.license.key ?? null,
          name: data.license.name ?? null,
          spdxId: data.license.spdx_id ?? null,
        }
      : null,
    defaultBranch: data.default_branch ?? null,
    topics: Array.isArray(data.topics) ? data.topics : [],
    archived: Boolean(data.archived),
    isFork: Boolean(data.fork),
    sizeKb: typeof data.size === "number" ? data.size : null,
    pushedAt: data.pushed_at ?? null,
    updatedAt: data.updated_at ?? null,
    createdAt: data.created_at ?? null,
  };
}

export function githubBlobUrl(owner: string, repo: string, branch: string | null, path: string): string {
  const ref = branch ?? "HEAD";
  return `https://github.com/${owner}/${repo}/blob/${ref}/${path}`;
}
