"""okTeam Agent Evals Runner & Local Quality-Gate Telemetry Dashboard.

Executes the deterministic golden eval catalog in `.ai/evals/scenarios.json` — including
negative-mutation self-tests that prove static guardrails (`check_domain_purity.py`,
`check_docs_as_code.py`) actually reject injected violations — and reports local
telemetry metrics collected by `scripts/quality_gate.py`.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from collections import Counter
from dataclasses import asdict, dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT_DIR / "backend"
FRONTEND_DIR = ROOT_DIR / "frontend"
SCENARIOS_PATH = ROOT_DIR / ".ai" / "evals" / "scenarios.json"
TELEMETRY_PATH = ROOT_DIR / ".ai" / "evals" / ".telemetry.jsonl"

# Allow importing sibling script checkers directly for negative-mutation tests.
if str(ROOT_DIR / "scripts") not in sys.path:
    sys.path.insert(0, str(ROOT_DIR / "scripts"))


@dataclass(frozen=True)
class EvalResult:
    id: str
    category: str
    severity: str
    passed: bool
    duration_ms: int
    detail: str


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


def _run_subprocess(cmd: list[str], cwd: Path) -> tuple[bool, str]:
    proc = subprocess.run(
        cmd,
        cwd=str(cwd),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=os.environ.copy(),
    )
    if proc.returncode == 0:
        out = (proc.stdout or "").strip().splitlines()
        return True, out[-1] if out else "ok"
    combined = "\n".join(part for part in (proc.stdout.strip(), proc.stderr.strip()) if part)
    return False, combined[:600]


def _eval_arch_purity_mutation() -> tuple[bool, str]:
    import check_domain_purity as cdp

    # 1. Real repository must pass clean architecture guard.
    ok_real, detail_real = _run_subprocess(
        [sys.executable, str(ROOT_DIR / "scripts" / "check_domain_purity.py")],
        ROOT_DIR,
    )
    if not ok_real:
        return False, f"Real repo failed check_domain_purity: {detail_real}"

    # 2. Negative mutation self-tests: guard MUST reject forbidden imports across all 3 layers.
    with tempfile.TemporaryDirectory(prefix="okteam_eval_arch_") as tmp:
        tmp_root = Path(tmp)
        tmp_domain = tmp_root / "backend" / "app" / "domain"
        tmp_app = tmp_root / "backend" / "app" / "application"
        tmp_infra = tmp_root / "backend" / "app" / "infrastructure"
        for d in (tmp_domain, tmp_app, tmp_infra):
            d.mkdir(parents=True, exist_ok=True)

        bad_domain = tmp_domain / "bad_domain.py"
        bad_domain.write_text("from fastapi import APIRouter\n", encoding="utf-8")
        bad_app = tmp_app / "bad_app.py"
        bad_app.write_text("from app.infrastructure.models import TenantModel\n", encoding="utf-8")
        bad_infra = tmp_infra / "bad_infra.py"
        bad_infra.write_text("from app.application.employees import create_employee\n", encoding="utf-8")

        orig_root, orig_domain = cdp.ROOT_DIR, cdp.DOMAIN_DIR
        try:
            cdp.ROOT_DIR = tmp_root
            cdp.DOMAIN_DIR = tmp_domain
            checks = [
                ("domain", cdp.check_domain_file(bad_domain)),
                (
                    "application",
                    cdp.check_layer_file(
                        bad_app, "application", tmp_app, cdp.APPLICATION_FORBIDDEN_PREFIXES
                    ),
                ),
                (
                    "infrastructure",
                    cdp.check_layer_file(
                        bad_infra, "infrastructure", tmp_infra, cdp.INFRASTRUCTURE_FORBIDDEN_PREFIXES
                    ),
                ),
            ]
        finally:
            cdp.ROOT_DIR = orig_root
            cdp.DOMAIN_DIR = orig_domain

        for layer_name, violations in checks:
            if not violations:
                return False, f"Negative-mutation failed: {layer_name} violation was NOT rejected!"

    return True, "real repo clean + 3/3 layer mutation traps verified"


def _eval_docs_as_code_mutation() -> tuple[bool, str]:
    import check_docs_as_code as dac

    # 1. Real repository must pass Docs-as-Code checks.
    real_errors, summary = dac.check_docs_as_code(ROOT_DIR)
    if real_errors:
        return False, f"Real repo failed Docs-as-Code: {real_errors[:3]}"

    # 2. Negative mutation self-test: mutated temp repo with stale head, oversized memory, broken link.
    with tempfile.TemporaryDirectory(prefix="okteam_eval_docs_") as tmp:
        tmp_root = Path(tmp)
        for rel in dac.REQUIRED_GOVERNANCE_FILES:
            target = tmp_root / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text("placeholder\n", encoding="utf-8")
        # Fake single migration head `0099_fake_head`
        mig = tmp_root / "backend/alembic/versions/0099_fake_head.py"
        mig.parent.mkdir(parents=True, exist_ok=True)
        mig.write_text('revision = "0099_fake_head"\ndown_revision = None\n', encoding="utf-8")
        # Oversized SESSION_STATE without head + broken link
        (tmp_root / ".ai/memory/SESSION_STATE.md").write_text(
            "# Stale\nSee `scripts/does_not_exist.py`\n" + ("x\n" * 60),
            encoding="utf-8",
        )
        mut_errors, _ = dac.check_docs_as_code(tmp_root)
        joined = "\n".join(mut_errors)
        expected_signals = ("exceeds 50 lines cap", "0099_fake_head", "does_not_exist.py")
        missing = [sig for sig in expected_signals if sig not in joined]
        if missing:
            return False, f"Docs-as-Code mutation missed signals {missing}; got: {mut_errors}"

    return True, f"real repo clean ({summary}) + 3/3 doc mutation traps verified"


def _eval_contracts_and_i18n() -> tuple[bool, str]:
    uv = _resolve_uv()
    ok_api, out_api = _run_subprocess(
        [uv, "run", "python", str(ROOT_DIR / "scripts" / "check_openapi_sync.py")],
        BACKEND_DIR,
    )
    if not ok_api:
        return False, f"OpenAPI sync failed: {out_api}"
    ok_i18n, out_i18n = _run_subprocess(
        [sys.executable, str(ROOT_DIR / "scripts" / "check_i18n_parity.py")],
        ROOT_DIR,
    )
    if not ok_i18n:
        return False, f"i18n parity failed: {out_i18n}"
    return True, f"openapi=ok; {out_i18n}"


def _eval_repo_map_and_factories() -> tuple[bool, str]:
    ok_map, out_map = _run_subprocess(
        [sys.executable, str(ROOT_DIR / "scripts" / "gen_repo_map.py"), "--check"],
        ROOT_DIR,
    )
    if not ok_map:
        return False, f"Repo map out of sync: {out_map}"
    uv = _resolve_uv()
    ok_fac, out_fac = _run_subprocess(
        [uv, "run", "pytest", "-q", "--tb=short", "tests/test_factories.py"],
        BACKEND_DIR,
    )
    if not ok_fac:
        return False, f"Factories test failed: {out_fac}"
    return True, f"repo_map=ok; {out_fac}"


def _run_scenario(scenario: dict[str, Any]) -> EvalResult:
    start = time.monotonic()
    kind = scenario["kind"]
    target = scenario["target"]

    if kind == "builtin":
        if target == "arch_purity_mutation":
            passed, detail = _eval_arch_purity_mutation()
        elif target == "docs_as_code_mutation":
            passed, detail = _eval_docs_as_code_mutation()
        elif target == "contracts_and_i18n":
            passed, detail = _eval_contracts_and_i18n()
        elif target == "repo_map_and_factories":
            passed, detail = _eval_repo_map_and_factories()
        else:
            passed, detail = False, f"Unknown builtin target: {target}"
    elif kind == "pytest":
        uv = _resolve_uv()
        passed, detail = _run_subprocess(
            [uv, "run", "pytest", "-q", "--tb=short", target],
            BACKEND_DIR,
        )
    elif kind == "vitest":
        npm = _resolve_npm()
        passed, detail = _run_subprocess([npm, "run", target], FRONTEND_DIR)
    else:
        passed, detail = False, f"Unknown scenario kind: {kind}"

    duration_ms = int((time.monotonic() - start) * 1000)
    return EvalResult(
        id=scenario["id"],
        category=scenario["category"],
        severity=scenario["severity"],
        passed=passed,
        duration_ms=duration_ms,
        detail=detail,
    )


def _print_telemetry_summary(limit: int = 50) -> int:
    if not TELEMETRY_PATH.exists():
        print("No local quality-gate telemetry recorded yet (.ai/evals/.telemetry.jsonl).")
        return 0

    records: list[dict[str, Any]] = []
    for line in TELEMETRY_PATH.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            records.append(json.loads(line))
        except json.JSONDecodeError:
            continue

    if not records:
        print("Telemetry file exists but contains 0 valid records.")
        return 0

    window = records[-limit:]
    total = len(window)
    passes = sum(1 for r in window if r.get("passed"))
    avg_ms = int(sum(int(r.get("total_ms", 0)) for r in window) / total)
    fail_steps = Counter(r.get("failed_step") for r in window if not r.get("passed") and r.get("failed_step"))
    scopes = Counter(r.get("scope", "unknown") for r in window)

    print(
        f"okTeam Quality Gate Telemetry (last {total} runs): "
        f"pass_rate={passes}/{total} ({passes * 100.0 / total:.1f}%), avg_duration={avg_ms}ms"
    )
    print(f"  Scopes: {dict(scopes)}")
    if fail_steps:
        print(f"  Top failing steps: {dict(fail_steps.most_common(5))}")
    else:
        print("  Top failing steps: none")
    latest = window[-1]
    print(
        f"  Latest run: {latest.get('ts_utc')} branch={latest.get('branch')} "
        f"scope={latest.get('scope')} passed={latest.get('passed')} ({latest.get('total_ms')}ms)"
    )
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="okTeam Agent Evals & Telemetry CLI")
    parser.add_argument("--quiet", action="store_true", help="Compact 1-line summary on pass")
    parser.add_argument("--json", action="store_true", help="Emit JSON scorecard")
    parser.add_argument(
        "--category",
        action="append",
        default=[],
        help="Filter evals to one or more categories (repeatable)",
    )
    parser.add_argument(
        "--telemetry",
        action="store_true",
        help="Show local quality-gate telemetry dashboard instead of running evals",
    )
    args = parser.parse_args()

    if args.telemetry:
        return _print_telemetry_summary()

    catalog = json.loads(SCENARIOS_PATH.read_text(encoding="utf-8"))
    scenarios = catalog.get("scenarios", [])
    if args.category:
        allowed = set(args.category)
        scenarios = [s for s in scenarios if s.get("category") in allowed]
    total_start = time.monotonic()
    results = [_run_scenario(s) for s in scenarios]
    total_ms = int((time.monotonic() - total_start) * 1000)

    passed_count = sum(1 for r in results if r.passed)
    all_ok = passed_count == len(results)

    if args.json:
        payload = {
            "ts_utc": datetime.now(UTC).isoformat(),
            "passed": all_ok,
            "score": f"{passed_count}/{len(results)}",
            "total_ms": total_ms,
            "results": [asdict(r) for r in results],
        }
        print(json.dumps(payload, indent=2, ensure_ascii=False))
        return 0 if all_ok else 1

    if all_ok and args.quiet:
        print(f"AGENT EVALS PASS ({passed_count}/{len(results)}, {total_ms / 1000:.1f}s)")
        return 0

    for r in results:
        status_tag = "PASS" if r.passed else "FAIL"
        print(f"[{status_tag}] {r.id} ({r.severity}/{r.category}, {r.duration_ms}ms): {r.detail}")
    print(f"\nEVAL SUMMARY: {passed_count}/{len(results)} passed ({total_ms / 1000:.1f}s)")
    return 0 if all_ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
