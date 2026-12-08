"""Deterministic compact repository symbol map generator for okTeam.

Reduces AI agent exploration tokens by indexing Backend (4 Clean Architecture layers +
FastAPI routes) via Python AST and Frontend (`src/` exports & pages) into a compact,
line-numbered `.ai/memory/REPO_MAP.md` — plus instant CLI `--filter` lookup and
`--check` drift verification.
"""

from __future__ import annotations

import argparse
import ast
import re
import sys
from dataclasses import dataclass
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
DEFAULT_OUTPUT = ROOT_DIR / ".ai" / "memory" / "REPO_MAP.md"

HTTP_METHODS: frozenset[str] = frozenset(
    {"get", "post", "put", "patch", "delete", "options", "head"}
)

# Matches exported TypeScript/TSX runtime symbols (functions, components, classes, hooks, consts).
_TS_EXPORT_VALUE_RE = re.compile(
    r"^\s*export\s+(?:default\s+)?(?:async\s+)?(?:function|class|const)\s+([A-Za-z_][A-Za-z0-9_]*)",
)
# Matches exported types/interfaces when a file has no runtime exports (e.g. pure type modules).
_TS_EXPORT_TYPE_RE = re.compile(
    r"^\s*export\s+(?:interface|type|enum)\s+([A-Za-z_][A-Za-z0-9_]*)",
)

_MAX_SYMBOLS_PER_FILE = 14


@dataclass(frozen=True)
class SymbolEntry:
    name: str
    line: int
    kind: str  # "class" | "fn" | "route" | "export" | "type"


@dataclass(frozen=True)
class FileSymbols:
    rel_path: str
    section: str
    line_count: int
    symbols: tuple[SymbolEntry, ...]


def _extract_router_prefix(tree: ast.Module) -> str:
    """Detect module-level `router = APIRouter(prefix=...)` string prefix if present."""
    for node in tree.body:
        value: ast.expr | None = None
        if isinstance(node, ast.Assign):
            if any(isinstance(t, ast.Name) and t.id == "router" for t in node.targets):
                value = node.value
        elif isinstance(node, ast.AnnAssign):
            if isinstance(node.target, ast.Name) and node.target.id == "router":
                value = node.value
        if isinstance(value, ast.Call):
            for kw in value.keywords:
                if (
                    kw.arg == "prefix"
                    and isinstance(kw.value, ast.Constant)
                    and isinstance(kw.value.value, str)
                ):
                    return kw.value.value
    return ""


def _extract_route_decorator(
    decorators: list[ast.expr], router_prefix: str
) -> tuple[str, str] | None:
    """Return (METHOD, full_path) if function has `@router.<method>(...)` decorator."""
    for dec in decorators:
        if not isinstance(dec, ast.Call):
            continue
        func = dec.func
        if not isinstance(func, ast.Attribute):
            continue
        method = func.attr.lower()
        if method not in HTTP_METHODS:
            continue
        path_arg = ""
        if dec.args and isinstance(dec.args[0], ast.Constant) and isinstance(dec.args[0].value, str):
            path_arg = dec.args[0].value
        else:
            for kw in dec.keywords:
                if (
                    kw.arg == "path"
                    and isinstance(kw.value, ast.Constant)
                    and isinstance(kw.value.value, str)
                ):
                    path_arg = kw.value.value
                    break
        full_path = f"{router_prefix}{path_arg}" or "/"
        return method.upper(), full_path
    return None


def _parse_python_file(path: Path, root: Path, section: str) -> FileSymbols | None:
    rel_path = path.relative_to(root).as_posix()
    text = path.read_text(encoding="utf-8")
    line_count = len(text.splitlines())
    try:
        tree = ast.parse(text, filename=rel_path)
    except SyntaxError:
        return None

    router_prefix = _extract_router_prefix(tree) if section == "Backend: Interfaces (API)" else ""
    symbols: list[SymbolEntry] = []

    for node in tree.body:
        if isinstance(node, ast.ClassDef):
            if node.name.startswith("_"):
                continue
            # Skip noisy inner-looking Pydantic schemas when file is huge; keep key classes.
            symbols.append(SymbolEntry(name=node.name, line=node.lineno, kind="class"))
        elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            if node.name.startswith("_"):
                continue
            route = _extract_route_decorator(node.decorator_list, router_prefix)
            if route is not None:
                method, route_path = route
                symbols.append(
                    SymbolEntry(
                        name=f"{method} {route_path} -> {node.name}",
                        line=node.lineno,
                        kind="route",
                    )
                )
            else:
                symbols.append(SymbolEntry(name=node.name, line=node.lineno, kind="fn"))

    if not symbols:
        return None
    return FileSymbols(
        rel_path=rel_path,
        section=section,
        line_count=line_count,
        symbols=tuple(symbols),
    )


def _parse_ts_file(path: Path, root: Path, section: str) -> FileSymbols | None:
    rel_path = path.relative_to(root).as_posix()
    lines = path.read_text(encoding="utf-8").splitlines()
    values: list[SymbolEntry] = []
    types: list[SymbolEntry] = []

    for idx, raw_line in enumerate(lines, start=1):
        match_val = _TS_EXPORT_VALUE_RE.match(raw_line)
        if match_val:
            values.append(SymbolEntry(name=match_val.group(1), line=idx, kind="export"))
            continue
        match_type = _TS_EXPORT_TYPE_RE.match(raw_line)
        if match_type:
            types.append(SymbolEntry(name=match_type.group(1), line=idx, kind="type"))

    chosen = values if values else types
    if not chosen:
        return None
    return FileSymbols(
        rel_path=rel_path,
        section=section,
        line_count=len(lines),
        symbols=tuple(chosen),
    )


def collect_repo_symbols(root: Path) -> list[FileSymbols]:
    entries: list[FileSymbols] = []

    backend_groups: tuple[tuple[str, str], ...] = (
        ("Backend: Domain", "backend/app/domain"),
        ("Backend: Application", "backend/app/application"),
        ("Backend: Infrastructure", "backend/app/infrastructure"),
        ("Backend: Interfaces (API)", "backend/app/interfaces/api"),
    )
    for section, rel_dir in backend_groups:
        base = root / rel_dir
        if not base.is_dir():
            continue
        for py_file in sorted(base.rglob("*.py")):
            if py_file.name == "__init__.py" or "__pycache__" in py_file.parts:
                continue
            parsed = _parse_python_file(py_file, root, section)
            if parsed is not None:
                entries.append(parsed)

    main_py = root / "backend" / "app" / "main.py"
    if main_py.is_file():
        parsed = _parse_python_file(main_py, root, "Backend: Interfaces (API)")
        if parsed is not None:
            entries.append(parsed)

    frontend_groups: tuple[tuple[str, str], ...] = (
        ("Frontend: App, API & Lib", "frontend/src/app"),
        ("Frontend: App, API & Lib", "frontend/src/api"),
        ("Frontend: App, API & Lib", "frontend/src/lib"),
        ("Frontend: Layout Components", "frontend/src/components/layout"),
        ("Frontend: Features", "frontend/src/features"),
    )
    seen_frontend: set[Path] = set()
    for section, rel_dir in frontend_groups:
        base = root / rel_dir
        if not base.is_dir():
            continue
        for ts_file in sorted(
            p for p in base.rglob("*") if p.suffix in {".ts", ".tsx"} and p.is_file()
        ):
            if ts_file in seen_frontend:
                continue
            rel_posix = ts_file.relative_to(root).as_posix()
            if (
                "/generated/" in rel_posix
                or rel_posix.endswith((".test.ts", ".test.tsx", ".spec.ts", ".spec.tsx", ".d.ts"))
            ):
                continue
            seen_frontend.add(ts_file)
            parsed = _parse_ts_file(ts_file, root, section)
            if parsed is not None:
                entries.append(parsed)

    return entries


def _format_symbol_list(symbols: tuple[SymbolEntry, ...]) -> str:
    routes = [s for s in symbols if s.kind == "route"]
    if routes:
        shown = routes[:_MAX_SYMBOLS_PER_FILE]
        extra = len(routes) - len(shown)
        parts = [f"{s.name} (L{s.line})" for s in shown]
        if extra > 0:
            parts.append(f"+{extra} more")
        return "; ".join(parts)

    shown = list(symbols[:_MAX_SYMBOLS_PER_FILE])
    extra = len(symbols) - len(shown)
    parts = [f"{s.name}:L{s.line}" for s in shown]
    if extra > 0:
        parts.append(f"+{extra} more")
    return ", ".join(parts)


def render_repo_map(entries: list[FileSymbols]) -> str:
    total_files = len(entries)
    total_symbols = sum(len(e.symbols) for e in entries)
    lines: list[str] = [
        "# okTeam Compact Repo Symbol Map",
        "",
        "> Auto-generated by `scripts/gen_repo_map.py` (deterministic, on-demand navigation only — do NOT preload at cold start).",
        "> Quick targeted lookup: `python scripts/gen_repo_map.py --filter <keyword>`.",
        f"> Indexed: `{total_files}` source files, `{total_symbols}` public symbols/routes.",
        "",
    ]

    sections_order: list[str] = []
    grouped: dict[str, list[FileSymbols]] = {}
    for entry in entries:
        if entry.section not in grouped:
            sections_order.append(entry.section)
            grouped[entry.section] = []
        grouped[entry.section].append(entry)

    for section in sections_order:
        lines.append(f"## {section}")
        for entry in grouped[section]:
            sym_text = _format_symbol_list(entry.symbols)
            lines.append(f"- `{entry.rel_path}` ({entry.line_count}L): {sym_text}")
        lines.append("")

    return "\n".join(lines).rstrip() + "\n"


def _filter_entries(entries: list[FileSymbols], queries: list[str]) -> list[str]:
    lowered = [q.lower() for q in queries if q.strip()]
    out: list[str] = []
    for entry in entries:
        path_hit = any(q in entry.rel_path.lower() for q in lowered)
        matched_syms = [
            s for s in entry.symbols if path_hit or any(q in s.name.lower() for q in lowered)
        ]
        if not matched_syms and not path_hit:
            continue
        sym_list = ", ".join(f"{s.name}:L{s.line}" for s in matched_syms)
        out.append(f"[{entry.section}] {entry.rel_path} ({entry.line_count}L): {sym_list}")
    return out


def main() -> int:
    parser = argparse.ArgumentParser(description="okTeam compact repository symbol map generator")
    parser.add_argument("--root", type=Path, default=ROOT_DIR, help="Repository root path")
    parser.add_argument(
        "--output",
        type=Path,
        default=None,
        help="Output markdown path (default: <root>/.ai/memory/REPO_MAP.md)",
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="Fail with exit 1 if REPO_MAP.md is missing or out of sync",
    )
    parser.add_argument(
        "--filter",
        action="append",
        default=[],
        help="Print matching files/symbols to stdout without writing disk (repeatable)",
    )
    parser.add_argument("--stats", action="store_true", help="Print map size & symbol statistics")
    parser.add_argument("--quiet", action="store_true", help="Compact output on pass")
    args = parser.parse_args()

    root = args.root.resolve()
    output_path = args.output.resolve() if args.output else (root / ".ai" / "memory" / "REPO_MAP.md")

    entries = collect_repo_symbols(root)

    if args.filter:
        matches = _filter_entries(entries, args.filter)
        if not matches:
            print(f"No symbols matched filter(s): {args.filter}")
            return 0
        for line in matches:
            print(line)
        return 0

    rendered = render_repo_map(entries)
    byte_len = len(rendered.encode("utf-8"))
    total_symbols = sum(len(e.symbols) for e in entries)

    if args.stats:
        print(
            f"REPO_MAP stats: files={len(entries)}, symbols={total_symbols}, "
            f"bytes={byte_len} ({byte_len / 1024:.1f} KB)"
        )
        return 0

    if args.check:
        if not output_path.is_file():
            print(
                f"Repo map check FAILED: missing `{output_path.relative_to(root).as_posix()}`. "
                "Run `python scripts/gen_repo_map.py`.",
                file=sys.stderr,
            )
            return 1
        existing = output_path.read_text(encoding="utf-8").replace("\r\n", "\n")
        if existing != rendered:
            print(
                "Repo map check FAILED: `.ai/memory/REPO_MAP.md` is out of sync with source tree. "
                "Run `python scripts/gen_repo_map.py`.",
                file=sys.stderr,
            )
            return 1
        if not args.quiet:
            print(
                f"Repo map check PASSED (files={len(entries)}, symbols={total_symbols}, "
                f"{byte_len / 1024:.1f} KB)."
            )
        return 0

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_bytes(rendered.encode("utf-8"))
    if not args.quiet:
        print(
            f"Generated {output_path.relative_to(root).as_posix()} "
            f"(files={len(entries)}, symbols={total_symbols}, {byte_len / 1024:.1f} KB)."
        )
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except BrokenPipeError:
        raise SystemExit(0)
