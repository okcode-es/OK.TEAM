"""Zero-token bilingual i18n parity & copy hygiene guard for okTeam frontend.

Checks:
  1. zh-CN.json and es-ES.json have 100% identical nested key paths.
  2. All leaf values are non-empty strings (no accidental type mismatches or blanks).
  3. No raw ASCII comparison operators (>=, <=, !=) leak into user-facing UI copy.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
LOCALES_DIR = ROOT_DIR / "frontend" / "src" / "i18n" / "locales"
ZH_PATH = LOCALES_DIR / "zh-CN.json"
ES_PATH = LOCALES_DIR / "es-ES.json"

RAW_OPERATOR_RE = re.compile(r"(?:>=|<=|!=)")


def _flatten(data: object, prefix: str = "") -> dict[str, object]:
    flat: dict[str, object] = {}
    if not isinstance(data, dict):
        flat[prefix] = data
        return flat
    for key, value in data.items():
        full_key = f"{prefix}.{key}" if prefix else str(key)
        if isinstance(value, dict):
            flat.update(_flatten(value, full_key))
        else:
            flat[full_key] = value
    return flat


def main() -> int:
    for path in (ZH_PATH, ES_PATH):
        if not path.exists():
            print(f"ERROR: Locale file missing: {path}", file=sys.stderr)
            return 1

    zh_raw = json.loads(ZH_PATH.read_text(encoding="utf-8"))
    es_raw = json.loads(ES_PATH.read_text(encoding="utf-8"))
    zh_flat = _flatten(zh_raw)
    es_flat = _flatten(es_raw)

    errors: list[str] = []

    zh_keys = set(zh_flat)
    es_keys = set(es_flat)
    missing_in_es = sorted(zh_keys - es_keys)
    missing_in_zh = sorted(es_keys - zh_keys)

    for key in missing_in_es:
        errors.append(f"Missing in es-ES.json: {key}")
    for key in missing_in_zh:
        errors.append(f"Missing in zh-CN.json: {key}")

    for locale_name, flat in (("zh-CN", zh_flat), ("es-ES", es_flat)):
        for key, value in sorted(flat.items()):
            if not isinstance(value, str):
                errors.append(f"{locale_name}:{key}: expected string leaf, got {type(value).__name__}")
                continue
            if not value.strip():
                errors.append(f"{locale_name}:{key}: empty translation string")
                continue
            if RAW_OPERATOR_RE.search(value):
                errors.append(
                    f"{locale_name}:{key}: raw ASCII operator (>=/<= /!=) found in copy: {value!r}"
                )

    if errors:
        print(f"I18N PARITY CHECK FAILED ({len(errors)} issue(s)):", file=sys.stderr)
        for err in errors[:30]:
            print(f"  - {err}", file=sys.stderr)
        if len(errors) > 30:
            print(f"  ... and {len(errors) - 30} more", file=sys.stderr)
        return 1

    print(f"i18n parity PASSED ({len(zh_keys)}/{len(es_keys)} keys, 0 raw operators).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
