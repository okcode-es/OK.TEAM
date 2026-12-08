"""Zero-token OpenAPI contract drift guard for okTeam backend.

Ensures contracts/openapi.json matches the deterministic FastAPI schema.
If this fails, run `.\\scripts\\sync-contracts.ps1` to regenerate OpenAPI & frontend TS types.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = Path(__file__).resolve().parent
CONTRACT_PATH = ROOT_DIR / "contracts" / "openapi.json"

if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from export_openapi import build_contract_schema  # noqa: E402


def main() -> int:
    if not CONTRACT_PATH.exists():
        print(f"ERROR: Missing contract file: {CONTRACT_PATH}", file=sys.stderr)
        return 1

    live_schema = build_contract_schema()
    committed_schema = json.loads(CONTRACT_PATH.read_text(encoding="utf-8"))

    if live_schema == committed_schema:
        paths = live_schema.get("paths", {})
        components = live_schema.get("components", {})
        path_count = len(paths) if isinstance(paths, dict) else 0
        schemas = components.get("schemas", {}) if isinstance(components, dict) else {}
        schema_count = len(schemas) if isinstance(schemas, dict) else 0
        print(f"OpenAPI contract sync PASSED ({path_count} paths, {schema_count} schemas).")
        return 0

    live_paths = set(live_schema.get("paths", {})) if isinstance(live_schema.get("paths"), dict) else set()
    committed_paths = set(committed_schema.get("paths", {}))
    added_paths = sorted(live_paths - committed_paths)
    removed_paths = sorted(committed_paths - live_paths)

    live_comp = live_schema.get("components", {})
    live_schemas = set(live_comp.get("schemas", {})) if isinstance(live_comp, dict) else set()
    committed_schemas = set(committed_schema.get("components", {}).get("schemas", {}))
    added_schemas = sorted(live_schemas - committed_schemas)
    removed_schemas = sorted(committed_schemas - live_schemas)

    print("OPENAPI CONTRACT DRIFT DETECTED!", file=sys.stderr)
    if added_paths:
        print(f"  + Added paths: {', '.join(added_paths[:10])}", file=sys.stderr)
    if removed_paths:
        print(f"  - Removed paths: {', '.join(removed_paths[:10])}", file=sys.stderr)
    if added_schemas:
        print(f"  + Added schemas: {', '.join(added_schemas[:10])}", file=sys.stderr)
    if removed_schemas:
        print(f"  - Removed schemas: {', '.join(removed_schemas[:10])}", file=sys.stderr)
    if not any((added_paths, removed_paths, added_schemas, removed_schemas)):
        print("  ~ Schema/field/parameter mismatch inside existing paths or models.", file=sys.stderr)
    print("Run `.\\scripts\\sync-contracts.ps1` to synchronize OpenAPI and schema.d.ts.", file=sys.stderr)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
