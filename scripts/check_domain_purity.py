"""AST Clean Architecture boundary guard for okTeam backend.

Enforces inward-only dependency rules across backend/app/:
  1. app/domain/         : Python stdlib + app.domain ONLY (zero third-party frameworks).
  2. app/application/    : MUST NOT import app.infrastructure, app.interfaces,
                           fastapi, starlette, sqlalchemy, or alembic.
  3. app/infrastructure/ : MUST NOT import app.application, app.interfaces,
                           fastapi, or starlette.
"""

from __future__ import annotations

import ast
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
APP_DIR = ROOT_DIR / "backend" / "app"
DOMAIN_DIR = APP_DIR / "domain"
APPLICATION_DIR = APP_DIR / "application"
INFRASTRUCTURE_DIR = APP_DIR / "infrastructure"

STDLIB_MODULES: frozenset[str] = frozenset(sys.stdlib_module_names) | {"__future__"}

APPLICATION_FORBIDDEN_PREFIXES: tuple[str, ...] = (
    "app.infrastructure",
    "app.interfaces",
    "fastapi",
    "starlette",
    "sqlalchemy",
    "alembic",
)

INFRASTRUCTURE_FORBIDDEN_PREFIXES: tuple[str, ...] = (
    "app.application",
    "app.interfaces",
    "fastapi",
    "starlette",
)


def _iter_imports(path: Path) -> list[tuple[int, str, int]]:
    """Return list of (lineno, module_name, relative_level) for all imports in path."""
    tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
    imports: list[tuple[int, str, int]] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                imports.append((node.lineno, alias.name, 0))
        elif isinstance(node, ast.ImportFrom):
            imports.append((node.lineno, node.module or "", node.level))
    return imports


def check_domain_file(path: Path) -> list[str]:
    violations: list[str] = []
    rel_parts = path.relative_to(DOMAIN_DIR).parts
    max_safe_level = len(rel_parts)

    for lineno, module_name, level in _iter_imports(path):
        if level > 0:
            if level > max_safe_level:
                violations.append(
                    f"{path.relative_to(ROOT_DIR)}:{lineno}: "
                    f"relative import escapes app.domain (level={level})"
                )
            continue
        top_pkg = module_name.split(".")[0]
        if top_pkg not in STDLIB_MODULES and not module_name.startswith("app.domain"):
            violations.append(
                f"{path.relative_to(ROOT_DIR)}:{lineno}: "
                f"[domain] forbidden external import '{module_name}'"
            )
    return violations


def check_layer_file(
    path: Path,
    layer_name: str,
    layer_dir: Path,
    forbidden_prefixes: tuple[str, ...],
) -> list[str]:
    violations: list[str] = []
    rel_parts = path.relative_to(layer_dir).parts
    max_safe_level = len(rel_parts)

    for lineno, module_name, level in _iter_imports(path):
        if level > 0:
            if level > max_safe_level:
                violations.append(
                    f"{path.relative_to(ROOT_DIR)}:{lineno}: "
                    f"[{layer_name}] relative import escapes app.{layer_name} (level={level})"
                )
            continue
        for prefix in forbidden_prefixes:
            if module_name == prefix or module_name.startswith(f"{prefix}."):
                violations.append(
                    f"{path.relative_to(ROOT_DIR)}:{lineno}: "
                    f"[{layer_name}] forbidden import '{module_name}'"
                )
                break
    return violations


def main() -> int:
    for required_dir in (DOMAIN_DIR, APPLICATION_DIR, INFRASTRUCTURE_DIR):
        if not required_dir.exists():
            print(f"ERROR: Layer directory not found: {required_dir}", file=sys.stderr)
            return 1

    domain_files = sorted(DOMAIN_DIR.rglob("*.py"))
    app_files = sorted(APPLICATION_DIR.rglob("*.py"))
    infra_files = sorted(INFRASTRUCTURE_DIR.rglob("*.py"))

    all_violations: list[str] = []
    for py_file in domain_files:
        all_violations.extend(check_domain_file(py_file))
    for py_file in app_files:
        all_violations.extend(
            check_layer_file(py_file, "application", APPLICATION_DIR, APPLICATION_FORBIDDEN_PREFIXES)
        )
    for py_file in infra_files:
        all_violations.extend(
            check_layer_file(
                py_file, "infrastructure", INFRASTRUCTURE_DIR, INFRASTRUCTURE_FORBIDDEN_PREFIXES
            )
        )

    if all_violations:
        print("CLEAN ARCHITECTURE BOUNDARY CHECK FAILED:", file=sys.stderr)
        for violation in all_violations:
            print(f"  - {violation}", file=sys.stderr)
        return 1

    print(
        f"Architecture purity PASSED (domain={len(domain_files)}, "
        f"application={len(app_files)}, infrastructure={len(infra_files)}, 0 violations)."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
