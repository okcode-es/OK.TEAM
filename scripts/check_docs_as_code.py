"""Deterministic Docs-as-Code state, budget-cap, and reference integrity checker for okTeam.

Prevents silent drift between code and AI/engineering governance documents:
  1. Enforces hard cold-start byte/line/rolling-window budgets on AGENTS.md, GEMINI.md,
     SESSION_STATE.md, and HANDOFF.md.
  2. Parses backend/alembic/versions/*.py via AST to assert a single linear Alembic head
     and verifies .ai/memory/SESSION_STATE.md records that exact revision.
  3. Verifies required governance artifacts (CODEOWNERS, PR template, CI workflow, evals) exist.
  4. Scans governance markdown docs for broken relative links and stale repo-path references.
"""

from __future__ import annotations

import argparse
import ast
import re
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent

# Byte/line caps matching AGENTS.md & ADR-022 budgets
SESSION_STATE_MAX_BYTES = 2560
SESSION_STATE_MAX_LINES = 50
HANDOFF_MAX_BYTES = 5120
HANDOFF_MAX_DELIVERIES = 2
AGENTS_MD_MAX_BYTES = 6144
GEMINI_MD_MAX_BYTES = 3072

REQUIRED_GOVERNANCE_FILES: tuple[str, ...] = (
    "AGENTS.md",
    "GEMINI.md",
    ".ai/memory/SESSION_STATE.md",
    ".ai/memory/HANDOFF.md",
    ".ai/memory/DECISIONS.md",
    ".ai/memory/REPO_MAP.md",
    ".ai/templates/PRE_CODE_ALIGNMENT_CARD.md",
    ".ai/rules/BACKEND_ARCHITECTURE.md",
    ".ai/rules/DATA_AND_SECURITY.md",
    ".ai/rules/SPAIN_LABOR_LAW.md",
    ".ai/evals/README.md",
    ".ai/evals/scenarios.json",
    ".github/CODEOWNERS",
    ".github/pull_request_template.md",
    ".github/BRANCH_PROTECTION.md",
    ".github/workflows/ci.yml",
)

SCAN_DOCS_GLOBS: tuple[str, ...] = (
    "AGENTS.md",
    "GEMINI.md",
    ".ai/memory/SESSION_STATE.md",
    ".ai/memory/HANDOFF.md",
    ".ai/agents/*.md",
    ".ai/evals/README.md",
)

REPO_PATH_PREFIXES: tuple[str, ...] = (
    ".ai/",
    ".github/",
    ".githooks/",
    "scripts/",
    "backend/",
    "frontend/",
    "contracts/",
)

_MD_LINK_RE = re.compile(r"(?<!!)\[[^\]]+\]\(([^)\s]+)\)")
_BACKTICK_RE = re.compile(r"`([^`\r\n]+)`")
_HANDOFF_DELIVERY_RE = re.compile(r"^##\s+\d+\.\s+", re.MULTILINE)
_BRACE_EXPAND_RE = re.compile(r"^([^{]*)\{([^{}]+)\}(.*)$")


def _extract_string_assignment(tree: ast.Module, target_name: str) -> str | tuple[str, ...] | None:
    """Extract top-level `revision = ...` or `down_revision = ...` from an Alembic script."""
    for node in tree.body:
        value_node: ast.expr | None = None
        if isinstance(node, ast.Assign):
            for tgt in node.targets:
                if isinstance(tgt, ast.Name) and tgt.id == target_name:
                    value_node = node.value
                    break
        elif (
            isinstance(node, ast.AnnAssign)
            and isinstance(node.target, ast.Name)
            and node.target.id == target_name
        ):
            value_node = node.value

        if value_node is None:
            continue
        if isinstance(value_node, ast.Constant):
            if value_node.value is None:
                return None
            if isinstance(value_node.value, str):
                return value_node.value
        if isinstance(value_node, (ast.Tuple, ast.List)):
            items = [
                elt.value
                for elt in value_node.elts
                if isinstance(elt, ast.Constant) and isinstance(elt.value, str)
            ]
            return tuple(items)
    return None


def discover_alembic_heads(root: Path) -> tuple[list[str], list[str]]:
    """Compute Alembic head revision(s) by AST-parsing migration files."""
    versions_dir = root / "backend" / "alembic" / "versions"
    errors: list[str] = []
    if not versions_dir.is_dir():
        return [], [f"Missing Alembic versions directory: {versions_dir}"]

    revisions: set[str] = set()
    referenced_parents: set[str] = set()

    for path in sorted(versions_dir.glob("*.py")):
        try:
            tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
        except SyntaxError as exc:
            errors.append(f"SyntaxError parsing migration {path.name}: {exc}")
            continue
        rev = _extract_string_assignment(tree, "revision")
        down = _extract_string_assignment(tree, "down_revision")
        if not isinstance(rev, str) or not rev:
            errors.append(f"Migration {path.name} missing string `revision`")
            continue
        revisions.add(rev)
        if isinstance(down, str):
            referenced_parents.add(down)
        elif isinstance(down, tuple):
            referenced_parents.update(down)

    heads = sorted(revisions - referenced_parents)
    return heads, errors


def _expand_braces(token: str) -> list[str]:
    match = _BRACE_EXPAND_RE.match(token)
    if not match:
        return [token]
    prefix, body, suffix = match.groups()
    return [f"{prefix}{part.strip()}{suffix}" for part in body.split(",") if part.strip()]


def _normalize_candidate_path(raw: str) -> str | None:
    cleaned = raw.strip().replace("\\", "/")
    while cleaned.startswith("./"):
        cleaned = cleaned[2:]
    # Strip trailing punctuation or shell quotes
    cleaned = cleaned.rstrip(".,;:)")
    # Strip line/fragment anchors (e.g., file.py#L10 or file.py:12)
    cleaned = cleaned.split("#", 1)[0]
    if ":" in cleaned and not cleaned.startswith("http"):
        cleaned = cleaned.split(":", 1)[0]
    if not cleaned:
        return None
    # Ignore URLs, placeholders, wildcards, commands with arguments
    if any(ch in cleaned for ch in (" ", "*", "<", ">", "$", "?", "|", ";")):
        return None
    if "..." in cleaned:
        return None
    return cleaned


def _check_doc_references(root: Path, doc_path: Path) -> list[str]:
    errors: list[str] = []
    text = doc_path.read_text(encoding="utf-8")
    rel_doc = doc_path.relative_to(root).as_posix()

    # 1. Check relative Markdown links [label](target)
    for match in _MD_LINK_RE.finditer(text):
        raw_target = match.group(1).strip()
        if raw_target.startswith(("http://", "https://", "mailto:", "#", "file://")):
            continue
        target_no_anchor = raw_target.split("#", 1)[0]
        if not target_no_anchor:
            continue
        if any(ch in target_no_anchor for ch in ("*", "<", ">", "{", "}")):
            continue
        resolved_rel = (doc_path.parent / target_no_anchor).resolve()
        resolved_root = (root / target_no_anchor).resolve()
        if not resolved_rel.exists() and not resolved_root.exists():
            errors.append(f"{rel_doc}: broken markdown link target `{raw_target}`")

    # 2. Check backticked repo-relative file/directory references (skip future-roadmap bullets)
    in_future_roadmap = False
    for line in text.splitlines():
        low_line = line.lower()
        if "next planned" in low_line or "remaining roadmap" in low_line:
            in_future_roadmap = True
            continue
        if in_future_roadmap and line.strip() and not line.startswith(("  ", "\t", "  -")):
            in_future_roadmap = False
        if in_future_roadmap:
            continue

        for match in _BACKTICK_RE.finditer(line):
            token = match.group(1).strip()
            # Handle inline command tokens like `.\scripts\quality-gate.ps1 -Quiet`
            first_word = token.split()[0] if token else ""
            if first_word.startswith((".\\", "./")):
                first_word = first_word[2:]
            first_word = first_word.replace("\\", "/")

            if not first_word.startswith(REPO_PATH_PREFIXES):
                continue

            # Expand single brace groups like `.githooks/{pre-commit,pre-push}`
            for expanded in _expand_braces(first_word):
                candidate = _normalize_candidate_path(expanded)
                if candidate is None:
                    continue
                # Ignore intentionally gitignored runtime telemetry files
                if candidate.endswith(".telemetry.jsonl"):
                    continue
                full = root / candidate
                if not full.exists():
                    errors.append(f"{rel_doc}: referenced path does not exist `{candidate}`")

    return errors


def check_docs_as_code(root: Path) -> tuple[list[str], str]:
    """Run all Docs-as-Code checks against `root`. Returns (errors, summary)."""
    errors: list[str] = []

    # 1. Required governance files
    for rel in REQUIRED_GOVERNANCE_FILES:
        if not (root / rel).exists():
            errors.append(f"Missing required governance artifact: {rel}")

    # 2. Memory & root prompt budget caps
    session_path = root / ".ai/memory/SESSION_STATE.md"
    handoff_path = root / ".ai/memory/HANDOFF.md"
    agents_path = root / "AGENTS.md"
    gemini_path = root / "GEMINI.md"

    session_text = ""
    if session_path.exists():
        session_bytes = session_path.stat().st_size
        session_text = session_path.read_text(encoding="utf-8")
        session_lines = len(session_text.splitlines())
        if session_bytes > SESSION_STATE_MAX_BYTES:
            errors.append(
                f".ai/memory/SESSION_STATE.md exceeds {SESSION_STATE_MAX_BYTES}B cap "
                f"(actual {session_bytes}B)"
            )
        if session_lines > SESSION_STATE_MAX_LINES:
            errors.append(
                f".ai/memory/SESSION_STATE.md exceeds {SESSION_STATE_MAX_LINES} lines cap "
                f"(actual {session_lines} lines)"
            )

    if handoff_path.exists():
        handoff_bytes = handoff_path.stat().st_size
        handoff_text = handoff_path.read_text(encoding="utf-8")
        deliveries = _HANDOFF_DELIVERY_RE.findall(handoff_text)
        if handoff_bytes > HANDOFF_MAX_BYTES:
            errors.append(
                f".ai/memory/HANDOFF.md exceeds {HANDOFF_MAX_BYTES}B cap "
                f"(actual {handoff_bytes}B) — archive old entries to .ai/memory/archive/"
            )
        if len(deliveries) > HANDOFF_MAX_DELIVERIES:
            errors.append(
                f".ai/memory/HANDOFF.md has {len(deliveries)} numbered deliveries "
                f"(cap <= {HANDOFF_MAX_DELIVERIES}) — roll older entries to .ai/memory/archive/"
            )

    if agents_path.exists() and agents_path.stat().st_size > AGENTS_MD_MAX_BYTES:
        errors.append(
            f"AGENTS.md exceeds {AGENTS_MD_MAX_BYTES}B cold-start cap "
            f"(actual {agents_path.stat().st_size}B)"
        )
    if gemini_path.exists() and gemini_path.stat().st_size > GEMINI_MD_MAX_BYTES:
        errors.append(
            f"GEMINI.md exceeds {GEMINI_MD_MAX_BYTES}B cold-start cap "
            f"(actual {gemini_path.stat().st_size}B)"
        )

    # 3. Alembic head single-lineage & SESSION_STATE sync
    heads, alembic_errs = discover_alembic_heads(root)
    errors.extend(alembic_errs)
    head_label = "unknown"
    if len(heads) != 1:
        errors.append(f"Expected exactly 1 linear Alembic head, found {len(heads)}: {heads}")
    else:
        head_label = heads[0]
        if session_text and head_label not in session_text:
            errors.append(
                f".ai/memory/SESSION_STATE.md is stale: does not mention current Alembic head "
                f"`{head_label}`"
            )

    # 4. Broken internal links & stale file references
    checked_docs = 0
    seen_paths: set[Path] = set()
    for pattern in SCAN_DOCS_GLOBS:
        for doc_path in sorted(root.glob(pattern)):
            if doc_path.is_file() and doc_path not in seen_paths:
                seen_paths.add(doc_path)
                checked_docs += 1
                errors.extend(_check_doc_references(root, doc_path))

    summary = f"docs={checked_docs} head={head_label}"
    return errors, summary


def main() -> int:
    parser = argparse.ArgumentParser(description="okTeam Docs-as-Code state & cap checker")
    parser.add_argument("--root", type=Path, default=ROOT_DIR, help="Repository root path")
    parser.add_argument("--quiet", action="store_true", help="Compact output on pass")
    args = parser.parse_args()

    errors, summary = check_docs_as_code(args.root.resolve())
    if errors:
        print("Docs-as-Code check FAILED:", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    if not args.quiet:
        print(f"Docs-as-Code check PASSED ({summary}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
