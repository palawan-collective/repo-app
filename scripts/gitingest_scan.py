#!/usr/bin/env python3
"""RepoIntel <-> Gitingest bridge.

This script is invoked by the Next.js server (src/lib/gitingest.ts). It uses the
*actual* Gitingest Python package (https://github.com/coderamp-labs/gitingest):

  * gitingest.query_parser.parse_remote_repo  - parses the GitHub URL
  * gitingest.entrypoint._clone_repo_if_remote - shallow clones the public repo
  * gitingest.entrypoint._apply_gitignores     - loads Gitingest/git ignore rules
  * gitingest.ingestion._process_node          - builds the real FileSystemNode tree
  * gitingest.output_formatter.format_node     - produces Gitingest's canonical tree/text

It never executes repository code: it only performs a shallow git clone and reads
files statically. The script prints exactly one JSON object to stdout. All
diagnostic logging is redirected to stderr / silenced so stdout stays parseable.
"""

from __future__ import annotations

import importlib.metadata
import json
import os
import re
import subprocess
import sys
from pathlib import Path

try:
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]
except Exception:
    pass


def emit(payload: dict) -> None:
    sys.stdout.write(json.dumps(payload, ensure_ascii=False, default=str))
    sys.stdout.flush()


def fail(exc: BaseException) -> None:
    emit(
        {
            "ok": False,
            "errorType": type(exc).__name__,
            "error": str(exc) or exc.__class__.__name__,
        }
    )


# Curated manifests / docs / config we always keep (bounded) for evidence and
# for the in-report file viewer. Kind labels feed the analysis engine.
CURATED: list[tuple[str, re.Pattern[str], int]] = [
    ("readme", re.compile(r"(^|/)readme(\.[\w+-]+)?$", re.I), 220_000),
    ("license", re.compile(r"(^|/)(licen[cs]e|copying)(\.[\w+-]+)?$", re.I), 120_000),
    ("manifest-node", re.compile(r"(^|/)package\.json$", re.I), 220_000),
    (
        "manifest-python",
        re.compile(r"(^|/)(requirements[\w.-]*\.txt|requirements/[\w.-]+\.txt|pyproject\.toml|setup\.py|setup\.cfg|Pipfile|environment\.ya?ml)$", re.I),
        220_000,
    ),
    ("manifest-go", re.compile(r"(^|/)go\.mod$", re.I), 120_000),
    ("manifest-rust", re.compile(r"(^|/)Cargo\.toml$", re.I), 120_000),
    ("manifest-ruby", re.compile(r"(^|/)Gemfile(\.lock)?$", re.I), 120_000),
    ("manifest-php", re.compile(r"(^|/)composer\.json$", re.I), 120_000),
    ("manifest-java", re.compile(r"(^|/)(pom\.xml|build\.gradle(\.kts)?)$", re.I), 180_000),
    ("manifest-dotnet", re.compile(r"(^|/)[\w.-]+\.(csproj|fsproj|sln)$", re.I), 120_000),
    ("env-example", re.compile(r"(^|/)\.env\.(example|sample|template|dist|local-example)$", re.I), 60_000),
    (
        "docker",
        re.compile(r"(^|/)(Dockerfile[\w.-]*|docker-compose[\w.-]*\.ya?ml|compose\.ya?ml|\.dockerignore)$", re.I),
        120_000,
    ),
    ("ci-workflow", re.compile(r"(^|/)\.github/workflows/[\w.-]+\.ya?ml$", re.I), 80_000),
    (
        "deploy-config",
        re.compile(
            r"(^|/)(vercel\.json|netlify\.toml|wrangler\.(toml|jsonc?)|railway\.(json|toml)|render\.yaml|fly\.toml|serverless\.ya?ml|firebase\.json|amplify\.yml|app\.json|Procfile|CNAME|turbo\.json|nx\.json|pnpm-workspace\.yaml|lerna\.json|rush\.json)$",
            re.I,
        ),
        80_000,
    ),
    (
        "build-config",
        re.compile(
            r"(^|/)(tsconfig[\w.-]*\.json|next\.config\.(js|mjs|ts)|vite\.config\.(js|ts|mjs)|nuxt\.config\.(js|ts)|svelte\.config\.js|astro\.config\.(mjs|ts)|tailwind\.config\.(js|ts|mjs|cjs)|postcss\.config\.(js|mjs|cjs)|components\.json|webpack\.config\.js|rollup\.config\.(js|mjs)|esbuild\.config\.(js|mjs))$",
            re.I,
        ),
        90_000,
    ),
    ("docs", re.compile(r"(^|/)docs?/[\w./-]+\.(md|mdx|rst|txt|adoc)$", re.I), 90_000),
    ("changelog", re.compile(r"(^|/)(CHANGELOG|CHANGES|HISTORY|RELEASES)(\.[\w-]+)?$", re.I), 90_000),
    ("contributing", re.compile(r"(^|/)(CONTRIBUTING|CODE_OF_CONDUCT|SECURITY|TRADEMARK|NOTICE|AUTHORS)(\.[\w-]+)?$", re.I), 90_000),
]

VIEWER_EXTENSIONS = {
    ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".py", ".go", ".rs", ".rb",
    ".php", ".java", ".kt", ".kts", ".swift", ".cs", ".cpp", ".c", ".h", ".hpp",
    ".cc", ".vue", ".svelte", ".astro", ".css", ".scss", ".sass", ".less",
    ".sql", ".graphql", ".gql", ".prisma", ".sh", ".bash", ".md", ".mdx",
    ".json", ".yaml", ".yml", ".toml", ".ini", ".conf", ".cfg", ".lua", ".dart",
    ".ex", ".exs", ".clj", ".scala", ".tf", ".proto",
}

MAX_MANIFEST_FILES = 80
MAX_CURATED_FILES = 48
MAX_VIEWER_FILES = 56
MAX_VIEWER_FILE_CHARS = 26_000
MAX_TOTAL_CHARS = 2_200_000

# High-value manifests/configs are captured at ANY depth first (monorepos hide
# their web package.json under clients/web, packages/ui, etc.).
MANIFEST_PRIORITY = re.compile(
    r"(^|/)("
    r"package\.json|go\.mod|go\.work|Cargo\.toml|Cargo\.lock"
    r"|pyproject\.toml|setup\.py|requirements[\w.-]*\.txt|Pipfile|environment\.ya?ml"
    r"|Gemfile|composer\.json|pom\.xml|build\.gradle(\.kts)?|settings\.gradle(\.kts)?|\w[\w.-]*\.csproj"
    r"|\.python-version|\.nvmrc|\.node-version"
    r"|Dockerfile[\w.-]*|docker-compose[\w.-]*\.ya?ml|compose\.ya?ml"
    r"|\.env\.(example|sample|template|dist)"
    r"|pnpm-workspace\.yaml|turbo\.json|nx\.json|lerna\.json|rush\.json"
    r"|tsconfig[\w.-]*\.json|next\.config\.(js|mjs|ts)|vite\.config\.(js|ts|mjs)"
    r"|tailwind\.config\.(js|ts|mjs|cjs)|components\.json|vercel\.json|netlify\.toml|wrangler\.(toml|jsonc?)"
    r")$",
    re.I,
)


def classify_curated(path_posix: str) -> tuple[str, int] | None:
    for kind, pattern, limit in CURATED:
        if pattern.search("/" + path_posix) or pattern.search(path_posix):
            return kind, limit
    return None


def serialize_node(node) -> dict:
    from gitingest.schemas import FileSystemNodeType

    data: dict = {
        "name": node.name,
        "path": str(node.path_str).replace(os.sep, "/"),
        "type": node.type.name.lower(),
        "size": int(node.size or 0),
    }
    if node.type == FileSystemNodeType.DIRECTORY:
        data["fileCount"] = int(node.file_count or 0)
        data["dirCount"] = int(node.dir_count or 0)
        data["children"] = [serialize_node(child) for child in node.children]
    return data


def measure_clone(root: Path) -> dict:
    git_bytes = 0
    worktree_bytes = 0
    worktree_files = 0
    for dirpath, _dirnames, filenames in os.walk(root):
        for filename in filenames:
            fp = Path(dirpath) / filename
            try:
                size = fp.stat().st_size
            except OSError:
                continue
            rel = fp.relative_to(root).as_posix()
            if rel == ".git" or rel.startswith(".git/"):
                git_bytes += size
            else:
                worktree_bytes += size
                worktree_files += 1
    return {
        "gitBytes": git_bytes,
        "worktreeBytes": worktree_bytes,
        "installedBytes": worktree_bytes,
        "worktreeFiles": worktree_files,
    }


def git_info(root: Path) -> dict:
    def run(*args: str) -> str:
        try:
            proc = subprocess.run(
                ["git", "-C", str(root), *args],
                capture_output=True,
                text=True,
                timeout=25,
            )
            return proc.stdout.strip() if proc.returncode == 0 else ""
        except Exception:
            return ""

    return {
        "headCommitSha": run("rev-parse", "HEAD"),
        "headCommitDate": run("log", "-1", "--format=%cI"),
    }


def collect_files(root_node) -> list[dict]:
    """Pick bounded, high-value text files from Gitingest's own node tree."""
    from gitingest.schemas import FileSystemNodeType

    all_files: list[tuple[int, object]] = []

    def walk(node, depth: int) -> None:
        if node.type == FileSystemNodeType.FILE:
            all_files.append((depth, node))
        elif node.type == FileSystemNodeType.DIRECTORY:
            for child in node.children:
                walk(child, depth + 1)

    walk(root_node, 0)

    chosen: list[dict] = []
    used_chars = 0
    curated_count = 0
    manifest_count = 0
    seen_paths: set[str] = set()

    def read_text(node) -> str | None:
        try:
            content = node.content
        except Exception as exc:  # noqa: BLE001
            return f"[Could not read file: {exc}]"
        if not isinstance(content, str) or content.startswith("[Binary file]"):
            return None
        return content

    # Pass 0: every manifest / build / deploy config at any depth.
    for _depth, node in all_files:
        if manifest_count >= MAX_MANIFEST_FILES or used_chars >= MAX_TOTAL_CHARS:
            break
        path = str(node.path_str).replace(os.sep, "/")
        if path in seen_paths or int(node.size or 0) > 220_000:
            continue
        if not MANIFEST_PRIORITY.search("/" + path):
            continue
        content = read_text(node)
        if content is None:
            continue
        match = classify_curated(path)
        kind = match[0] if match else "manifest"
        seen_paths.add(path)
        manifest_count += 1
        used_chars += len(content)
        chosen.append({"path": path, "size": int(node.size or 0), "kind": kind, "content": content})

    # Pass 1: curated documentation / evidence files.
    for _depth, node in all_files:
        path = str(node.path_str).replace(os.sep, "/")
        if path in seen_paths:
            continue
        match = classify_curated(path)
        if not match or curated_count >= MAX_CURATED_FILES:
            continue
        kind, limit = match
        if int(node.size or 0) > limit:
            continue
        try:
            content = node.content
        except Exception as exc:  # noqa: BLE001
            content = f"[Could not read file: {exc}]"
        if not isinstance(content, str) or content.startswith("[Binary file]"):
            continue
        seen_paths.add(path)
        curated_count += 1
        used_chars += len(content)
        chosen.append({"path": path, "size": int(node.size or 0), "kind": kind, "content": content})

    # Pass 2: small source/viewer files, shallow first.
    viewer_candidates = [
        (depth, node)
        for depth, node in all_files
        if str(node.path_str).replace(os.sep, "/") not in seen_paths
    ]
    viewer_candidates.sort(key=lambda item: (item[0], str(item[1].path_str)))

    viewer_count = 0
    for _depth, node in viewer_candidates:
        if viewer_count >= MAX_VIEWER_FILES or used_chars >= MAX_TOTAL_CHARS:
            break
        path = str(node.path_str).replace(os.sep, "/")
        ext = Path(path).suffix.lower()
        if ext not in VIEWER_EXTENSIONS:
            continue
        if int(node.size or 0) > MAX_VIEWER_FILE_CHARS:
            continue
        try:
            content = node.content
        except Exception:  # noqa: BLE001
            continue
        if not isinstance(content, str) or content.startswith("[Binary file]") or content.startswith("[Error"):
            continue
        seen_paths.add(path)
        viewer_count += 1
        used_chars += len(content)
        kind = "source" if ext in {".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".py", ".go", ".rs", ".rb", ".php", ".java", ".kt", ".swift", ".cs", ".vue", ".svelte"} else "text"
        chosen.append({"path": path, "size": int(node.size or 0), "kind": kind, "content": content})

    return chosen


async def run(url: str) -> dict:
    from loguru import logger as loguru_logger

    loguru_logger.remove()  # keep stdout JSON-only

    from gitingest.entrypoint import _apply_gitignores, _clone_repo_if_remote
    from gitingest.ingestion import _process_node
    from gitingest.output_formatter import format_node
    from gitingest.query_parser import parse_remote_repo
    from gitingest.schemas import FileSystemNode, FileSystemNodeType, FileSystemStats
    from gitingest.utils.auth import resolve_token
    from gitingest.utils.pattern_utils import process_patterns

    try:
        gitingest_version = importlib.metadata.version("gitingest")
    except Exception:
        gitingest_version = "unknown"

    token = resolve_token(None)
    source = url.strip().removesuffix(".git")
    query = await parse_remote_repo(source, token=token)
    query.max_file_size = 10 * 1024 * 1024
    query.ignore_patterns, query.include_patterns = process_patterns(
        exclude_patterns=None,
        include_patterns=None,
    )

    async with _clone_repo_if_remote(query, token=token):
        if query.url:
            _apply_gitignores(query)

        root_path = Path(query.local_path)
        subpath = Path(query.subpath.strip("/")).as_posix()
        path = root_path / subpath

        root_node = FileSystemNode(
            name=path.name or query.repo_name or "repository",
            type=FileSystemNodeType.DIRECTORY,
            path_str=".",
            path=path,
        )
        stats = FileSystemStats()
        _process_node(node=root_node, query=query, stats=stats)
        summary, tree_text, content_text = format_node(root_node, query=query)

        metrics = measure_clone(root_path)
        git_meta = git_info(root_path)
        files = collect_files(root_node)

        tree = {
            "name": query.repo_name or root_node.name,
            "path": "",
            "type": "directory",
            "fileCount": int(root_node.file_count or 0),
            "dirCount": int(root_node.dir_count or 0),
            "children": [serialize_node(child) for child in root_node.children],
        }

        return {
            "ok": True,
            "slug": query.slug,
            "branch": query.branch,
            "commit": query.commit,
            "gitingestVersion": gitingest_version,
            "summary": summary,
            "treeText": tree_text,
            "tree": tree,
            "contentLength": len(content_text or ""),
            "metrics": metrics,
            "git": git_meta,
            "files": files,
        }


def main() -> int:
    if len(sys.argv) < 2:
        fail(ValueError("Usage: gitingest_scan.py <github-url>"))
        return 0
    url = sys.argv[1]
    try:
        import asyncio

        payload = asyncio.run(run(url))
        emit(payload)
        return 0
    except Exception as exc:  # noqa: BLE001 - surface any failure as structured JSON
        fail(exc)
        return 0


if __name__ == "__main__":
    raise SystemExit(main())
