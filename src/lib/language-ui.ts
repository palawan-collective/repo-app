import type { LanguageStat, TreeNode } from "./types";

// Presentation helpers for the "Languages & Technology Stack" report section
// and the Gitingest-style ASCII code tree. All counts are derived from the
// REAL Gitingest FileSystemNode tree stored on the scan.

export const LINGUIST_COLORS: Record<string, string> = {
  Go: "#00ADD8",
  TypeScript: "#3178c6",
  JavaScript: "#f1e05a",
  Python: "#3572A5",
  Shell: "#89e051",
  PLpgSQL: "#8b8579",
  SQL: "#e38c00",
  CSS: "#563d7c",
  Dockerfile: "#384d54",
  HTML: "#e34c26",
  "Go Template": "#7aa8b8",
  Batchfile: "#9b9486",
  Rust: "#dea584",
  Java: "#b07219",
  Ruby: "#701516",
  PHP: "#4F5D95",
  C: "#6b6b6b",
  "C++": "#f34b7d",
  "C#": "#178600",
  Kotlin: "#A97BFF",
  Swift: "#F05138",
  Scala: "#c22d40",
  Vue: "#41b883",
  Svelte: "#ff3e00",
  Dart: "#00B4AB",
  Lua: "#000080",
  Elixir: "#6e4a7e",
  Clojure: "#db5855",
  Haskell: "#5e5086",
  Markdown: "#083fa1",
  JSON: "#a07400",
  YAML: "#cb171e",
  MDX: "#fcb32c",
  Astro: "#ff5a03",
  "Jupyter Notebook": "#DA5B0B",
  Makefile: "#427819",
  PowerShell: "#012456",
  "Objective-C": "#438eff",
  R: "#198CE7",
  Zig: "#ec915c",
  Erlang: "#B83998",
  Perl: "#0298c3",
  WebAssembly: "#654ff0",
  Terraform: "#844FBA",
  HCL: "#844FBA",
  Nix: "#7e7eff",
  Solidity: "#AA6746",
  Docker: "#2496ed",
};

const FALLBACK_PALETTE = ["#B60212", "#CD7C32", "#24292F", "#7a828c", "#8a6d3b", "#4b5563", "#9a3412", "#3f6212"];

// Extensions that back a GitHub Linguist language row's file count.
export const LANG_EXTENSIONS: Record<string, string[]> = {
  Go: ["go"],
  TypeScript: ["ts", "tsx", "mts", "cts"],
  JavaScript: ["js", "jsx", "mjs", "cjs"],
  Python: ["py", "pyw", "pyi"],
  Shell: ["sh", "bash", "zsh", "fish"],
  CSS: ["css"],
  HTML: ["html", "htm"],
  Rust: ["rs"],
  Java: ["java"],
  Ruby: ["rb"],
  PHP: ["php"],
  C: ["c", "h"],
  "C++": ["cpp", "cc", "cxx", "hpp", "hh", "hxx"],
  "C#": ["cs"],
  Kotlin: ["kt", "kts"],
  Swift: ["swift"],
  Scala: ["scala", "sc"],
  Vue: ["vue"],
  Svelte: ["svelte"],
  Dart: ["dart"],
  Lua: ["lua"],
  Elixir: ["ex", "exs"],
  Clojure: ["clj", "cljs", "cljc"],
  Haskell: ["hs", "lhs"],
  "Jupyter Notebook": ["ipynb"],
  Markdown: ["md", "markdown"],
  Astro: ["astro"],
  PowerShell: ["ps1", "psm1"],
  "Objective-C": ["m", "mm"],
  R: ["r"],
  Zig: ["zig"],
  Erlang: ["erl"],
  Perl: ["pl", "pm"],
};

// Extra query/source languages surfaced as "also found in the Gitingest tree".
const ALSO_FOUND_LABEL: Record<string, string> = {
  sql: "SQL",
  proto: "Protocol Buffers",
  graphql: "GraphQL",
  gql: "GraphQL",
  prisma: "Prisma",
  xml: "XML",
  csv: "CSV",
  r: "R",
  jl: "Julia",
  tf: "Terraform",
  hcl: "HCL",
  wasm: "WebAssembly",
  sol: "Solidity",
};

export interface ExtCounts {
  ext: Map<string, number>;
  totalFiles: number;
}

export function computeExtCounts(tree: TreeNode | null | undefined): ExtCounts {
  const ext = new Map<string, number>();
  let totalFiles = 0;
  const walk = (node: TreeNode) => {
    if (node.type === "file" || node.type === "symlink") {
      totalFiles += 1;
      const name = node.name;
      const dot = name.lastIndexOf(".");
      if (dot > 0 && dot < name.length - 1 && !name.startsWith(".")) {
        const key = name.slice(dot + 1).toLowerCase();
        ext.set(key, (ext.get(key) ?? 0) + 1);
      } else if (/^Dockerfile/i.test(name)) {
        ext.set("dockerfile", (ext.get("dockerfile") ?? 0) + 1);
      } else if (name === "Makefile") {
        ext.set("makefile", (ext.get("makefile") ?? 0) + 1);
      }
    }
    (node.children ?? []).forEach(walk);
  };
  if (tree) {
    if (tree.path === "" && tree.children) tree.children.forEach(walk);
    else walk(tree);
  }
  return { ext, totalFiles };
}

export interface LanguageRow extends LanguageStat {
  color: string;
  fileCount?: number;
}

export function buildLanguageRows(languages: LanguageStat[], tree: TreeNode | null | undefined): LanguageRow[] {
  const { ext } = computeExtCounts(tree);
  const usedExts = new Set<string>();
  for (const l of languages) (LANG_EXTENSIONS[l.name] ?? []).forEach((e) => usedExts.add(e));

  return languages.map((l, i) => {
    const exts = LANG_EXTENSIONS[l.name];
    let fileCount: number | undefined;
    if (exts) {
      const sum = exts.reduce((n, e) => n + (ext.get(e) ?? 0), 0);
      if (sum > 0) fileCount = sum;
    }
    return { ...l, color: LINGUIST_COLORS[l.name] ?? FALLBACK_PALETTE[i % FALLBACK_PALETTE.length], fileCount };
  });
}

export interface AlsoFoundChip {
  label: string;
  count: number;
  ext: string;
}

export function buildAlsoFound(tree: TreeNode | null | undefined, languages: LanguageStat[]): AlsoFoundChip[] {
  const { ext } = computeExtCounts(tree);
  const usedExts = new Set<string>();
  for (const l of languages) (LANG_EXTENSIONS[l.name] ?? []).forEach((e) => usedExts.add(e));

  const chips: AlsoFoundChip[] = [];
  for (const [e, count] of ext.entries()) {
    if (usedExts.has(e)) continue;
    const label = ALSO_FOUND_LABEL[e];
    if (label && count >= 1) chips.push({ label, count, ext: e });
  }
  // Merge same-label extensions (e.g. graphql/gql).
  const merged = new Map<string, AlsoFoundChip>();
  for (const c of chips) {
    const existing = merged.get(c.label);
    if (existing) existing.count += c.count;
    else merged.set(c.label, { ...c });
  }
  return [...merged.values()].sort((a, b) => b.count - a.count).slice(0, 8);
}

// Build the classic Gitingest-style ASCII directory tree from the real node hierarchy.
export function buildAsciiTree(tree: TreeNode | null | undefined, rootName?: string | null): string {
  if (!tree) return "Directory structure:\n(no tree captured)";
  const root = rootName || tree.name || "repository";
  const lines: string[] = ["Directory structure:", `└── ${root.replace(/\/$/, "")}/`];
  const walk = (nodes: TreeNode[] | undefined, prefix: string) => {
    if (!nodes) return;
    nodes.forEach((node, i) => {
      const last = i === nodes.length - 1;
      const connector = last ? "└── " : "├── ";
      const suffix = node.type === "directory" ? "/" : "";
      lines.push(`${prefix}${connector}${node.name}${suffix}`);
      if (node.type === "directory" && node.children) {
        walk(node.children, prefix + (last ? "    " : "│   "));
      }
    });
  };
  walk(tree.children ?? [], "    ");
  return lines.join("\n");
}
