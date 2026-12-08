"""Enterprise architectural & security invariant tests for FastAPI routes and Alembic migrations.

These deterministic invariants run on every backend quality gate and CI check to catch:
  1. Unauthenticated routes accidentally introduced without an explicit allowlist review.
  2. Dev auth endpoints leaking into production configuration.
  3. Missing or duplicate OpenAPI `operation_id`s or untyped JSON responses.
  4. Non-reversible Alembic migrations or DDL touching Supabase system schemas.
"""

from __future__ import annotations

import ast
import re
from collections.abc import Iterator
from pathlib import Path
from typing import Any

from fastapi.routing import APIRoute

from app.infrastructure.config import Settings
from app.main import create_app

AUTH_DEPENDENCY_NAMES: frozenset[str] = frozenset(
    {"get_current_principal", "get_verified_identity"}
)

# Audited public / HMAC-signed endpoints that intentionally do not use Bearer JWT auth.
PUBLIC_ROUTE_ALLOWLIST: frozenset[tuple[str, str]] = frozenset(
    {
        ("GET", "/api/v1/health"),
        ("GET", "/api/v1/employees/avatars/local/{token}"),
        ("GET", "/api/v1/documents/local-download"),
        ("POST", "/api/v1/dev/token"),
    }
)

# Audited endpoints that return raw binary/CSV/PDF/XLSX streams instead of a JSON Pydantic model.
BINARY_OR_STREAM_ROUTE_ALLOWLIST: frozenset[tuple[str, str]] = frozenset(
    {
        ("GET", "/api/v1/employees/import/template"),
        ("GET", "/api/v1/employees/avatars/local/{token}"),
        ("GET", "/api/v1/attendance/export.csv"),
        ("GET", "/api/v1/attendance/export.pdf"),
        ("GET", "/api/v1/documents/local-download"),
        ("GET", "/api/v1/payroll/closings/{closing_id}/gestoria-export"),
        ("GET", "/api/v1/reports/attendance-summary"),
        ("GET", "/api/v1/reports/leave-summary"),
        ("GET", "/api/v1/reports/headcount-roster"),
    }
)

SUPABASE_SYSTEM_SCHEMAS: tuple[str, ...] = (
    "auth",
    "storage",
    "realtime",
    "supabase_functions",
    "extensions",
    "vault",
)


def _iter_api_routes(routes: list[Any], prefix: str = "") -> Iterator[tuple[str, APIRoute]]:
    for route in routes:
        if isinstance(route, APIRoute):
            yield prefix + route.path, route
        elif hasattr(route, "original_router"):
            include_ctx = getattr(route, "include_context", None)
            sub_prefix = prefix + (getattr(include_ctx, "prefix", "") or "")
            yield from _iter_api_routes(route.original_router.routes, sub_prefix)


def _collect_dependency_names(dependant: Any) -> set[str]:
    names: set[str] = set()
    if dependant.call is not None:
        names.add(getattr(dependant.call, "__name__", str(dependant.call)))
    for sub in dependant.dependencies:
        names |= _collect_dependency_names(sub)
    return names


def _build_dev_app() -> Any:
    return create_app(
        settings_override=Settings(
            app_env="development",
            dev_auth_enabled=True,
            supabase_jwt_secret="invariant-test-secret",
        )
    )


def test_all_routes_have_unique_operation_ids() -> None:
    app = _build_dev_app()
    seen: dict[str, str] = {}
    missing: list[str] = []
    duplicates: list[str] = []

    routes = list(_iter_api_routes(app.routes))
    assert len(routes) > 0, "Expected registered FastAPI APIRoutes"

    for full_path, route in routes:
        methods = ",".join(sorted(route.methods))
        label = f"{methods} {full_path}"
        if not route.operation_id:
            missing.append(label)
            continue
        if route.operation_id in seen:
            duplicates.append(f"{route.operation_id}: {seen[route.operation_id]} vs {label}")
        seen[route.operation_id] = label

    assert not missing, f"Routes missing explicit operation_id: {missing}"
    assert not duplicates, f"Duplicate operation_ids detected: {duplicates}"


def test_all_non_public_routes_require_auth() -> None:
    app = _build_dev_app()
    unprotected: list[str] = []

    for full_path, route in _iter_api_routes(app.routes):
        deps = _collect_dependency_names(route.dependant)
        has_auth = bool(deps & AUTH_DEPENDENCY_NAMES)
        for method in sorted(route.methods):
            if (method, full_path) in PUBLIC_ROUTE_ALLOWLIST:
                continue
            if not has_auth:
                unprotected.append(f"{method} {full_path} (deps={sorted(deps)})")

    assert not unprotected, (
        "Unauthenticated routes detected outside PUBLIC_ROUTE_ALLOWLIST: "
        f"{unprotected}"
    )


def test_dev_auth_route_strictly_absent_in_production() -> None:
    prod_app = create_app(
        settings_override=Settings(
            app_env="production",
            dev_auth_enabled=True,
            supabase_jwt_secret="prod-test-secret",
        )
    )
    paths = {full_path for full_path, _ in _iter_api_routes(prod_app.routes)}
    assert "/api/v1/dev/token" not in paths


def test_json_routes_declare_explicit_response_model() -> None:
    app = _build_dev_app()
    missing_models: list[str] = []

    for full_path, route in _iter_api_routes(app.routes):
        if route.status_code == 204:
            continue
        for method in sorted(route.methods):
            if (method, full_path) in BINARY_OR_STREAM_ROUTE_ALLOWLIST:
                continue
            if route.response_model is None:
                missing_models.append(f"{method} {full_path}")

    assert not missing_models, (
        "JSON routes missing explicit response_model (causes untyped OpenAPI/TS): "
        f"{missing_models}"
    )


def test_alembic_migrations_have_downgrade_and_avoid_supabase_schemas() -> None:
    versions_dir = Path(__file__).resolve().parent.parent / "alembic" / "versions"
    migration_files = sorted(versions_dir.glob("*.py"))
    assert len(migration_files) >= 14, "Expected Alembic migration files"

    forbidden_sql_re = re.compile(
        r"\b(?:" + "|".join(SUPABASE_SYSTEM_SCHEMAS) + r")\.[a-zA-Z_][a-zA-Z0-9_]*",
        re.IGNORECASE,
    )

    for path in migration_files:
        source = path.read_text(encoding="utf-8")
        tree = ast.parse(source, filename=str(path))

        downgrade_fn = next(
            (
                node
                for node in tree.body
                if isinstance(node, ast.FunctionDef) and node.name == "downgrade"
            ),
            None,
        )
        assert downgrade_fn is not None, f"{path.name}: missing downgrade() function"

        non_doc_stmts = [
            stmt
            for stmt in downgrade_fn.body
            if not (
                isinstance(stmt, ast.Expr)
                and isinstance(stmt.value, ast.Constant)
                and isinstance(stmt.value.value, str)
            )
        ]
        assert non_doc_stmts, f"{path.name}: downgrade() has empty body"
        assert not (len(non_doc_stmts) == 1 and isinstance(non_doc_stmts[0], ast.Pass)), (
            f"{path.name}: downgrade() is a no-op pass"
        )

        # Ensure no Alembic op targets a Supabase system schema via schema="..." kwarg
        for node in ast.walk(tree):
            if (
                isinstance(node, ast.keyword)
                and node.arg == "schema"
                and isinstance(node.value, ast.Constant)
                and isinstance(node.value.value, str)
                and node.value.value.lower() in SUPABASE_SYSTEM_SCHEMAS
            ):
                raise AssertionError(
                    f"{path.name}:{node.lineno}: forbidden Supabase schema "
                    f"'{node.value.value}'"
                )

        # Ensure raw SQL strings do not touch Supabase system schemas (e.g. auth.users)
        for node in ast.walk(tree):
            if (
                isinstance(node, ast.Call)
                and isinstance(node.func, ast.Attribute)
                and node.func.attr == "execute"
                and node.args
                and isinstance(node.args[0], ast.Constant)
                and isinstance(node.args[0].value, str)
            ):
                match = forbidden_sql_re.search(node.args[0].value)
                assert match is None, (
                    f"{path.name}:{node.lineno}: raw SQL references Supabase system schema "
                    f"'{match.group(0)}'"
                )
