"use client";

import { useMemo, useState } from "react";
import type { Scan } from "@/db/schema";
import type { TreeNode } from "@/lib/types";
import { cn, formatBytes } from "@/lib/format";
import { buildAsciiTree } from "@/lib/language-ui";
import { blobHref } from "@/components/report/ui";

// The visual code tree. It renders the REAL Gitingest FileSystemNode hierarchy
// (serialized by scripts/gitingest_scan.py) in the classic `├── / └── / │`
// directory-structure style, with search, expansion, a file viewer and the
// verbatim Gitingest text digest.

type Mode = "explorer" | "ascii" | "raw";

function filterTree(node: TreeNode, query: string): TreeNode | null {
  const q = query.toLowerCase();
  if (node.type === "file" || node.type === "symlink") {
    return node.path.toLowerCase().includes(q) ? node : null;
  }
  const selfMatches = node.name.toLowerCase().includes(q) || node.path.toLowerCase().includes(q);
  if (selfMatches) return node;
  const children = (node.children ?? []).map((c) => filterTree(c, query)).filter((c): c is TreeNode => c !== null);
  if (children.length) return { ...node, children };
  return null;
}

function collectDirs(node: TreeNode, acc: string[] = []): string[] {
  if (node.type === "directory") {
    if (node.path) acc.push(node.path);
    node.children?.forEach((c) => collectDirs(c, acc));
  }
  return acc;
}

function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="rounded bg-ochre/45 px-0.5 text-inherit">{text.slice(idx, idx + q.length)}</mark>
      {text.slice(idx + q.length)}
    </>
  );
}

function ViewerGlyph({ name, className }: { name: string; className?: string }) {
  const code = /\.(ts|tsx|js|jsx|mjs|cjs|py|go|rs|rb|php|java|kt|c|cpp|cs|vue|svelte|css|scss|sql|sh|ya?ml|json|toml|md)$/i.test(name);
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={cn("shrink-0", code ? "text-ochre" : "text-muted", className)}>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
      <path d="M14 2v6h6" />
      {code && <path d="m9 13-2 2 2 2M15 13l2 2-2 2" />}
    </svg>
  );
}

export function CodeTree({ scan }: { scan: Scan }) {
  const tree = scan.tree;
  const files = scan.evidenceFiles ?? [];
  const contentMap = useMemo(() => new Map(files.map((f) => [f.path, f])), [files]);

  const [mode, setMode] = useState<Mode>("explorer");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set([""]));
  const [selected, setSelected] = useState<string | null>(() => files.find((f) => f.kind === "readme")?.path ?? files[0]?.path ?? null);
  const [copied, setCopied] = useState(false);

  const allDirs = useMemo(() => (tree ? collectDirs(tree) : []), [tree]);
  const filtering = query.trim().length > 0;
  const visibleTree = useMemo(() => (tree && filtering ? filterTree(tree, query.trim()) : tree), [tree, filtering, query]);
  const ascii = useMemo(() => buildAsciiTree(tree, scan.repo), [tree, scan.repo]);
  const rawDigest = scan.treeText && scan.treeText.trim().length > 40 ? scan.treeText : ascii;
  const textContent = mode === "raw" ? rawDigest : ascii;
  const selectedFile = selected ? contentMap.get(selected) : null;

  if (!tree) {
    return <div className="card p-10 text-center text-[14px] font-semibold text-muted">The Gitingest tree is not available for this scan. Re-run the scan to retrieve it.</div>;
  }

  const toggle = (path: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  async function copyText() {
    try {
      await navigator.clipboard.writeText(mode === "explorer" ? ascii : textContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard unavailable */
    }
  }

  const renderNodes = (nodes: TreeNode[] | undefined, prefix: string): React.ReactNode => {
    if (!nodes) return null;
    return nodes.map((node, i) => {
      const last = i === nodes.length - 1;
      const connector = last ? "└── " : "├── ";
      const childPrefix = prefix + (last ? "    " : "│   ");
      const isDir = node.type === "directory";
      const isOpen = filtering || (isDir && expanded.has(node.path));
      const hasContent = contentMap.has(node.path);
      const isSelected = selected === node.path;

      return (
        <div key={node.path || node.name}>
          <div
            role="button"
            tabIndex={0}
            onClick={() => (isDir && node.path ? toggle(node.path) : hasContent ? setSelected(node.path) : window.open(blobHref(scan, node.path), "_blank", "noopener"))}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                if (isDir && node.path) toggle(node.path);
                else if (hasContent) setSelected(node.path);
              }
            }}
            className={cn(
              "group flex cursor-pointer items-center rounded-md pr-2 transition-colors",
              isSelected ? "bg-crimson/12" : "hover:bg-crimson-soft/70",
            )}
            title={node.path}
          >
            <span aria-hidden className="select-none whitespace-pre py-[3px] pl-1 font-mono text-[12.5px] leading-[1.75] text-muted/55">
              {prefix}
              {connector}
            </span>
            <span className={cn("min-w-0 truncate py-[3px] font-mono text-[12.5px] leading-[1.75]", isDir ? "font-extrabold text-ink" : isSelected ? "font-bold text-crimson" : "font-medium text-ink-soft")}>
              <Highlight text={node.name} query={query.trim()} />
              {isDir && <span className="text-crimson/70">/</span>}
            </span>
            {typeof node.size === "number" && node.size > 0 && node.type === "file" && (
              <span className="ml-auto shrink-0 pl-3 font-mono text-[10px] text-muted/70">{formatBytes(node.size, 0)}</span>
            )}
            {!hasContent && !isDir && (
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" className="ml-1.5 shrink-0 text-muted/60"><path d="M7 17 17 7M9 7h8v8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            )}
          </div>
          {isDir && isOpen && renderNodes(node.children, childPrefix)}
        </div>
      );
    });
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="card-flat flex flex-col gap-3 p-3.5 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">
            <circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" strokeLinecap="round" />
          </svg>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter files & folders in the real Gitingest tree…" aria-label="Filter code tree" className="input !py-2.5 !pl-9 text-[13px]" />
        </div>
        <div className="flex items-center gap-2">
          <div className="flex overflow-hidden rounded-xl border border-line-strong">
            <ModeButton active={mode === "explorer"} onClick={() => setMode("explorer")} label="Explorer">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" /></svg>
              Explorer
            </ModeButton>
            <ModeButton active={mode === "ascii"} onClick={() => setMode("ascii")} label="ASCII tree">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round"><path d="M4 6h16M4 12h10M4 18h7" /></svg>
              Tree
            </ModeButton>
            <ModeButton active={mode === "raw"} onClick={() => setMode("raw")} label="Raw Gitingest digest">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"><path d="m8 6-6 6 6 6M16 6l6 6-6 6" /></svg>
              Raw
            </ModeButton>
          </div>
          <button type="button" onClick={copyText} className="btn-subtle !border !border-line-strong !py-2.5 text-[12px]">
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </div>

      {mode === "explorer" ? (
        <div className="grid gap-5 xl:grid-cols-[minmax(320px,470px)_1fr]">
          {/* Tree card */}
          <div className="card flex max-h-[80vh] flex-col overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-line bg-surface-2/50 px-4 py-2.5">
              <p className="truncate font-mono text-[11.5px] font-bold text-muted">
                <span className="text-crimson">Directory structure:</span> {scan.repo}/ · {scan.fileCount} files · {scan.dirCount} folders
              </p>
              <div className="flex shrink-0 gap-1">
                <button type="button" onClick={() => setExpanded(new Set(allDirs))} className="rounded-md px-2 py-1 text-[11px] font-bold text-muted transition hover:bg-surface hover:text-crimson">Expand all</button>
                <button type="button" onClick={() => setExpanded(new Set([""]))} className="rounded-md px-2 py-1 text-[11px] font-bold text-muted transition hover:bg-surface hover:text-crimson">Collapse</button>
              </div>
            </div>
            <div className="code-scroll flex-1 overflow-auto p-2.5">
              {visibleTree?.children?.length ? (
                renderNodes(visibleTree.children, "")
              ) : (
                <p className="px-3 py-10 text-center font-mono text-[13px] font-semibold text-muted">No paths match “{query}”.</p>
              )}
            </div>
            <div className="border-t border-line bg-surface-2/50 px-4 py-2.5">
              <a href={scan.githubUrl ?? scan.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-[11.5px] font-bold text-muted transition hover:text-crimson">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M12 .5A11.5 11.5 0 0 0 .5 12a11.5 11.5 0 0 0 7.86 10.92c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.34-1.29-1.7-1.29-1.7-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.2 1.77 1.2 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11 11 0 0 1 5.8 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.7 5.38-5.27 5.67.41.36.78 1.05.78 2.13v3.16c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12 11.5 11.5 0 0 0 12 .5Z" /></svg>
                Open the full repository on GitHub
              </a>
            </div>
          </div>

          {/* File viewer */}
          <div className="card flex min-h-[440px] flex-col overflow-hidden xl:sticky xl:top-[92px] xl:max-h-[80vh]">
            {selectedFile ? (
              <>
                <div className="flex items-center gap-3 border-b border-line bg-surface-2/50 px-5 py-3">
                  <ViewerGlyph name={selectedFile.path} className="!w-[18px]" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-[12.5px] font-bold text-ink">{selectedFile.path}</p>
                    <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted">{selectedFile.kind} · {formatBytes(selectedFile.size)}</p>
                  </div>
                  <a href={blobHref(scan, selectedFile.path)} target="_blank" rel="noopener noreferrer" className="btn-subtle !px-2.5 !py-1.5 text-[11.5px] text-crimson">
                    GitHub
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M7 17 17 7M9 7h8v8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </a>
                </div>
                <pre className="code-scroll flex-1 overflow-auto whitespace-pre p-5 font-mono text-[12px] leading-[1.75] text-ink-soft">{selectedFile.content}</pre>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-4 p-10 text-center">
                <ViewerGlyph name="sample.ts" className="!h-10 !w-10" />
                <p className="max-w-sm text-[13.5px] font-semibold text-muted">Select a file to preview captured source. Binary, lock and very large files open on GitHub.</p>
                {selected && <a href={blobHref(scan, selected)} target="_blank" rel="noopener noreferrer" className="btn-ghost">Open on GitHub</a>}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line bg-surface-2/50 px-5 py-3">
            <p className="font-mono text-[12px] font-bold text-muted">{mode === "raw" ? "Gitingest returned tree + digest" : "Directory structure (from the Gitingest tree)"}</p>
            <button type="button" onClick={copyText} className="btn-subtle !py-1.5 text-[11.5px]">{copied ? "Copied!" : "Copy text"}</button>
          </div>
          <pre className="code-scroll max-h-[80vh] overflow-auto whitespace-pre p-6 font-mono text-[12.5px] leading-[1.8] text-ink-soft">{textContent}</pre>
        </div>
      )}
    </div>
  );
}

function ModeButton({ active, onClick, children, label }: { active: boolean; onClick: () => void; children: React.ReactNode; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} title={label} className={cn("inline-flex h-[42px] items-center gap-1.5 px-3 text-[12.5px] font-extrabold transition", active ? "bg-crimson text-white" : "bg-surface text-muted hover:text-crimson")}>
      {children}
    </button>
  );
}
