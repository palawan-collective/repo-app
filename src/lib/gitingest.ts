import { spawn } from "node:child_process";
import path from "node:path";
import type { EvidenceFile, TreeNode } from "./types";

// Server-side wrapper around the real Gitingest Python package via
// scripts/gitingest_scan.py. No GitHub token is required for public repos.

export interface GitingestPythonResult {
  ok: boolean;
  error?: string;
  errorType?: string;
  slug?: string;
  branch?: string | null;
  commit?: string | null;
  gitingestVersion?: string;
  summary?: string;
  treeText?: string;
  tree?: TreeNode;
  contentLength?: number;
  metrics?: {
    gitBytes: number;
    worktreeBytes: number;
    installedBytes: number;
    worktreeFiles: number;
  };
  git?: { headCommitSha: string; headCommitDate: string };
  files?: EvidenceFile[];
}

let installPromise: Promise<boolean> | null = null;

/** Ensures the gitingest Python package is importable; attempts a pinned install if not. */
export function ensureGitingestInstalled(): Promise<boolean> {
  if (installPromise) return installPromise;

  installPromise = new Promise<boolean>((resolve) => {
    const check = spawn("python3", ["-c", "import gitingest, sys; sys.stdout.write(gitingest.__version__ if hasattr(gitingest,'__version__') else 'ok')"], {
      stdio: ["ignore", "pipe", "pipe"],
      env: process.env,
    });
    let out = "";
    check.stdout.on("data", (d) => (out += d.toString()));
    check.on("close", (code) => {
      if (code === 0) {
        resolve(true);
        return;
      }
      const pip = spawn(
        "python3",
        ["-m", "pip", "install", "--break-system-packages", "--quiet", "gitingest==0.3.1"],
        { stdio: ["ignore", "inherit", "inherit"], env: process.env },
      );
      pip.on("close", (installCode) => resolve(installCode === 0));
      pip.on("error", () => resolve(false));
    });
    check.on("error", () => resolve(false));
  });

  return installPromise;
}

export function runGitingestScan(repoUrl: string, timeoutMs = 240_000): Promise<GitingestPythonResult> {
  return new Promise((resolve, reject) => {
    const scriptPath = path.join(process.cwd(), "scripts", "gitingest_scan.py");
    const pythonBin = process.env.GITINGEST_PYTHON ?? "python3";

    const child = spawn(pythonBin, [scriptPath, repoUrl], {
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        GIT_TERMINAL_PROMPT: "0",
        PYTHONUNBUFFERED: "1",
      },
    });

    let stdout = "";
    let stderr = "";
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill("SIGKILL");
      reject(new Error("Gitingest scan timed out after 240 seconds."));
    }, timeoutMs);

    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
      if (stderr.length > 20_000) stderr = stderr.slice(-20_000);
    });

    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error(`Failed to start Gitingest Python bridge: ${err.message}`));
    });

    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);

      const parsed = parseJsonOutput(stdout);
      if (parsed) {
        if (parsed.ok) {
          resolve(parsed as GitingestPythonResult);
        } else {
          reject(new Error(parsed.error || `Gitingest failed (${parsed.errorType ?? "unknown error"})`));
        }
        return;
      }

      reject(
        new Error(
          `Gitingest bridge returned no JSON (exit ${code}). ${stderr.slice(-1200) || "No stderr output."}`,
        ),
      );
    });
  });
}

function parseJsonOutput(stdout: string): GitingestPythonResult | null {
  const trimmed = stdout.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed) as GitingestPythonResult;
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1)) as GitingestPythonResult;
      } catch {
        return null;
      }
    }
    return null;
  }
}

/** Flatten a Gitingest tree into all file paths (used by analysis checks). */
export function flattenTree(node: TreeNode | null | undefined): TreeNode[] {
  if (!node) return [];
  const out: TreeNode[] = [];
  const walk = (n: TreeNode) => {
    if (n.type === "file" || n.type === "symlink") out.push(n);
    n.children?.forEach(walk);
  };
  if (node.path === "" && node.children) {
    node.children.forEach(walk);
  } else {
    walk(node);
  }
  return out;
}

export function allTreePaths(node: TreeNode | null | undefined): string[] {
  return flattenTree(node).map((n) => n.path);
}
