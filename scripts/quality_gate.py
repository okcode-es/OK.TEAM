"""Cross-platform zero-token quality gate for okTeam (Windows & Linux/CI).

Supports `--quiet` mode to minimize LLM context token overhead on passing runs:
prints a compact 1-line summary when green, and full failing step diagnostics on red.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import time
from datetime import UTC, datetime
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT_DIR / "backend"
FRONTEND_DIR = ROOT_DIR / "frontend"
TELEMETRY_PATH = ROOT_DIR / ".ai" / "evals" / ".telemetry.jsonl"


def _resolve_uv() -> str:
    found = shutil.which("uv")
    if found:
        return found
    for candidate in (
        Path.home() / ".local" / "bin" / "uv.exe",
        Path.home() / ".local" / "bin" / "uv",
    ):
        if candidate.exists():
            return str(candidate)
    raise RuntimeError("uv executable not found in PATH or ~/.local/bin")


def _resolve_npm() -> str:
    found = shutil.which("npm")
    if found:
        return found
    raise RuntimeError("npm executable not found in PATH")


def _run_step(
    short_key: str,
    label: str,
    cmd: list[str],
    cwd: Path,
    quiet: bool,
) -> tuple[bool, str, float]:
    start = time.monotonic()
    if not quiet:
        print(f"\n>>> {label}", flush=True)
    proc = subprocess.run(
        cmd,
        cwd=str(cwd),
        capture_output=quiet,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=os.environ.copy(),
    )
    elapsed = time.monotonic() - start
    if proc.returncode != 0:
        if quiet:
            print(f"FAILED [{short_key}] {label} (exit {proc.returncode}, {elapsed:.1f}s):", file=sys.stderr)
            if proc.stdout:
                print(proc.stdout.rstrip(), file=sys.stderr)
            if proc.stderr:
                print(proc.stderr.rstrip(), file=sys.stderr)
        else:
            print(f"FAILED: {label} (exit code {proc.returncode})", file=sys.stderr)
        return False, short_key, elapsed

    if not quiet:
        print(f"PASS: {label} ({elapsed:.1f}s)", flush=True)
    return True, short_key, elapsed


def _record_telemetry(
    *,
    scope: str,
    passed: bool,
    failed_step: str | None,
    step_ms: dict[str, int],
    total_ms: int,
) -> None:
    if os.environ.get("OKTEAM_DISABLE_TELEMETRY") == "1" or os.environ.get("CI") == "true":
        return
    try:
        branch_proc = subprocess.run(
            ["git", "rev-parse", "--abbrev-ref", "HEAD"],
            cwd=str(ROOT_DIR),
            capture_output=True,
            text=True,
            timeout=2,
        )
        branch = branch_proc.stdout.strip() if branch_proc.returncode == 0 else "unknown"
        record = {
            "ts_utc": datetime.now(UTC).isoformat(),
            "branch": branch,
            "scope": scope,
            "passed": passed,
            "failed_step": failed_step,
            "total_ms": total_ms,
            "steps_ms": step_ms,
        }
        TELEMETRY_PATH.parent.mkdir(parents=True, exist_ok=True)
        with TELEMETRY_PATH.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(record, ensure_ascii=False) + "\n")
    except Exception:
        # Telemetry must never fail a quality gate run.
        pass


def main() -> int:
    parser = argparse.ArgumentParser(description="okTeam zero-token quality gate")
    parser.add_argument(
        "--scope",
        choices=("all", "backend", "frontend"),
        default="all",
        help="Which stack checks to run",
    )
    parser.add_argument(
        "--quiet",
        action="store_true",
        help="Print compact 1-line summary on pass; print full output only on failure",
    )
    args = parser.parse_args()

    steps: list[tuple[str, str, list[str], Path]] = []

    if args.scope in ("all", "backend"):
        uv = _resolve_uv()
        steps.extend(
            [
                (
                    "docs",
                    "Governance: Docs-as-Code State, Caps & Links",
                    [sys.executable, str(ROOT_DIR / "scripts" / "check_docs_as_code.py"), "--quiet"],
                    ROOT_DIR,
                ),
                (
                    "arch",
                    "Backend: Clean Architecture AST Guard",
                    [uv, "run", "python", str(ROOT_DIR / "scripts" / "check_domain_purity.py")],
                    BACKEND_DIR,
                ),
                (
                    "openapi",
                    "Backend: OpenAPI Contract Sync Check",
                    [uv, "run", "python", str(ROOT_DIR / "scripts" / "check_openapi_sync.py")],
                    BACKEND_DIR,
                ),
                (
                    "ruff",
                    "Backend: Ruff Lint (incl. DTZ/S/ASYNC)",
                    [uv, "run", "ruff", "check", "."],
                    BACKEND_DIR,
                ),
                (
                    "mypy",
                    "Backend: Mypy Strict Type Check",
                    [uv, "run", "mypy", "app"],
                    BACKEND_DIR,
                ),
                (
                    "pytest",
                    "Backend: Pytest Suite",
                    [uv, "run", "pytest", "-q", "--tb=short"],
                    BACKEND_DIR,
                ),
            ]
        )

    if args.scope in ("all", "frontend"):
        npm = _resolve_npm()
        steps.extend(
            [
                (
                    "i18n",
                    "Frontend: i18n Parity & Copy Hygiene",
                    [sys.executable, str(ROOT_DIR / "scripts" / "check_i18n_parity.py")],
                    ROOT_DIR,
                ),
                (
                    "tsc",
                    "Frontend: TypeScript Check (tsc --noEmit)",
                    [npm, "run", "typecheck"],
                    FRONTEND_DIR,
                ),
                (
                    "eslint",
                    "Frontend: ESLint (incl. Supabase Boundary)",
                    [npm, "run", "lint"],
                    FRONTEND_DIR,
                ),
                (
                    "vitest",
                    "Frontend: Vitest Unit Suite",
                    [npm, "run", "test:run"],
                    FRONTEND_DIR,
                ),
            ]
        )

    total_start = time.monotonic()
    passed: list[str] = []
    step_ms: dict[str, int] = {}
    for short_key, label, cmd, cwd in steps:
        ok, key, elapsed = _run_step(short_key, label, cmd, cwd, args.quiet)
        step_ms[key] = int(elapsed * 1000)
        if not ok:
            total_ms = int((time.monotonic() - total_start) * 1000)
            _record_telemetry(
                scope=args.scope,
                passed=False,
                failed_step=key,
                step_ms=step_ms,
                total_ms=total_ms,
            )
            return 1
        passed.append(f"{key}({elapsed:.1f}s)")

    total_elapsed = time.monotonic() - total_start
    _record_telemetry(
        scope=args.scope,
        passed=True,
        failed_step=None,
        step_ms=step_ms,
        total_ms=int(total_elapsed * 1000),
    )
    if args.quiet:
        print(f"QUALITY GATE PASS [{args.scope}] ({total_elapsed:.1f}s): {' '.join(passed)}")
    else:
        print(f"\nALL QUALITY GATES PASSED ({args.scope}, {total_elapsed:.1f}s).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
