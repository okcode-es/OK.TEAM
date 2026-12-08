"""Enterprise RBAC & PII Security Matrix Tests (Task 2/3 — Enterprise 7 Standards).

Deterministic, zero-external-dependency security invariants covering:
  1. Exhaustive 5-role x capability RBAC matrix (owner, hr, store_manager, accountant, employee).
  2. Multi-tenant, store, department, legal_hold, anonymized, and soft-delete isolation matrix.
  3. OpenAPI 2xx response schema PII & secret leak guard across every registered FastAPI endpoint.
  4. AES-256-GCM AAD tamper resistance & HMAC-SHA256 tenant-isolated blind indexing.
  5. Private storage <= 60s signed URL TTL cap, domain separation, expiry, and path traversal guard.
  6. AST audit confirming backend loggers never directly log raw PII or secret identifiers.
"""

from __future__ import annotations

import ast
import base64
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse
from uuid import UUID, uuid4

import pytest

from app.domain.documents import MAX_SIGNED_URL_TTL_SECONDS, validate_signed_url_ttl
from app.domain.organization import ValidationDomainError
from app.domain.security import (
    AuthenticatedPrincipal,
    ForbiddenScopeError,
    UserRole,
)
from app.infrastructure.config import Settings
from app.infrastructure.document_storage import (
    LocalDocumentStorageAdapter,
    SignedTokenError,
    StorageBackendError,
)
from app.infrastructure.pii_crypto import AesGcmPiiCipher, PiiEncryptionError
from app.main import create_app

# Fields that MUST NEVER appear in any 2xx HTTP JSON response schema.
FORBIDDEN_RESPONSE_FIELDS: frozenset[str] = frozenset(
    {
        "kiosk_pin",
        "kiosk_pin_hash",
        "password",
        "password_hash",
        "hashed_password",
        "secret",
        "signing_secret",
        "service_role_key",
        "supabase_service_role_key",
        "pii_encryption_key",
        "jwt_secret",
    }
)
FORBIDDEN_RESPONSE_SUBSTRINGS: tuple[str, ...] = ("_encrypted", "_blind_index")

# Raw decrypted PII field names allowed ONLY in explicitly audited schemas & endpoints.
RAW_PII_FIELDS: frozenset[str] = frozenset(
    {"nie", "dni", "nie_dni", "iban", "naf", "social_security_number"}
)
AUDITED_RAW_PII_RESPONSE_SCHEMAS: frozenset[str] = frozenset({"EmployeeSensitivePiiResponse"})
AUDITED_RAW_PII_ENDPOINTS: frozenset[tuple[str, str]] = frozenset(
    {("GET", "/api/v1/employees/{employee_id}/sensitive")}
)

# Variable / attribute names prohibited in logger.*(...) arguments.
FORBIDDEN_LOG_IDENTIFIERS: frozenset[str] = frozenset(
    {
        "nie",
        "dni",
        "nie_dni",
        "iban",
        "naf",
        "kiosk_pin",
        "kiosk_pin_hash",
        "pii_encryption_key",
        "supabase_service_role_key",
        "storage_signing_secret",
        "supabase_jwt_secret",
    }
)


@dataclass(frozen=True)
class _FakeEmployeeTarget:
    primary_store_id: UUID
    department: str
    employment_status: str = "active"
    deleted_at: datetime | None = None
    user_id: UUID | None = None


def _principal(
    role: UserRole,
    *,
    tenant_id: UUID | None = None,
    user_id: UUID | None = None,
    store_ids: frozenset[UUID] | None = None,
    department_scope: str | None = None,
) -> AuthenticatedPrincipal:
    return AuthenticatedPrincipal(
        user_id=user_id or uuid4(),
        tenant_id=tenant_id or uuid4(),
        role=role,
        store_ids=store_ids if store_ids is not None else frozenset(),
        email=f"{role.value}@okteam.es",
        department_scope=department_scope,
    )


# ---------------------------------------------------------------------------
# 1. Exhaustive 5-Role x Capability Matrix
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("role", "can_tenant", "can_store", "can_member", "can_emp", "can_pii_other", "can_pii_self"),
    [
        (UserRole.OWNER, True, True, True, True, True, True),
        (UserRole.HR, False, True, True, True, True, True),
        (UserRole.STORE_MANAGER, False, False, False, False, False, False),
        (UserRole.ACCOUNTANT, False, False, False, False, True, True),
        (UserRole.EMPLOYEE, False, False, False, False, False, True),
    ],
)
def test_rbac_five_role_capability_matrix(
    role: UserRole,
    can_tenant: bool,
    can_store: bool,
    can_member: bool,
    can_emp: bool,
    can_pii_other: bool,
    can_pii_self: bool,
) -> None:
    self_uid = uuid4()
    other_uid = uuid4()
    p = _principal(role, user_id=self_uid)

    assert p.can_update_tenant() is can_tenant
    assert p.can_manage_stores() is can_store
    assert p.can_manage_members() is can_member
    assert p.can_manage_employees() is can_emp
    assert p.can_view_sensitive_pii(target_user_id=other_uid) is can_pii_other
    assert p.can_view_sensitive_pii(target_user_id=self_uid) is can_pii_self

    if can_tenant:
        p.require_tenant_write()
    else:
        with pytest.raises(ForbiddenScopeError):
            p.require_tenant_write()

    if can_store:
        p.require_store_manage()
    else:
        with pytest.raises(ForbiddenScopeError):
            p.require_store_manage()

    if can_member:
        p.require_member_manage(target_role=UserRole.EMPLOYEE)
    else:
        with pytest.raises(ForbiddenScopeError):
            p.require_member_manage(target_role=UserRole.EMPLOYEE)

    if can_emp:
        p.require_employee_manage()
    else:
        with pytest.raises(ForbiddenScopeError):
            p.require_employee_manage()

    if can_pii_other:
        p.require_sensitive_pii_access(target_user_id=other_uid)
    else:
        with pytest.raises(ForbiddenScopeError):
            p.require_sensitive_pii_access(target_user_id=other_uid)

    if can_pii_self:
        p.require_sensitive_pii_access(target_user_id=self_uid)
    else:
        with pytest.raises(ForbiddenScopeError):
            p.require_sensitive_pii_access(target_user_id=self_uid)


def test_rbac_hr_cannot_escalate_or_modify_owner_role() -> None:
    hr = _principal(UserRole.HR)
    owner = _principal(UserRole.OWNER)

    # Owner may assign/modify OWNER
    owner.require_member_manage(target_role=UserRole.OWNER)

    # HR may assign HR/STORE_MANAGER/ACCOUNTANT/EMPLOYEE, NEVER OWNER
    for allowed_target in (
        UserRole.HR,
        UserRole.STORE_MANAGER,
        UserRole.ACCOUNTANT,
        UserRole.EMPLOYEE,
    ):
        hr.require_member_manage(target_role=allowed_target)

    with pytest.raises(ForbiddenScopeError):
        hr.require_member_manage(target_role=UserRole.OWNER)


# ---------------------------------------------------------------------------
# 2. Multi-Tenant, Store, Department & Legal-Hold Scope Isolation Matrix
# ---------------------------------------------------------------------------


def test_multi_tenant_and_store_isolation_matrix() -> None:
    tenant_a = uuid4()
    tenant_b = uuid4()
    store_1 = uuid4()
    store_2 = uuid4()

    # Cross-tenant access MUST be denied for ALL 5 roles (including OWNER)
    for role in UserRole:
        p = _principal(role, tenant_id=tenant_a, store_ids=frozenset({store_1}))
        assert p.can_access_tenant(tenant_a) is True
        assert p.can_access_tenant(tenant_b) is False
        assert p.can_access_store(tenant_b, store_1) is False
        with pytest.raises(ForbiddenScopeError):
            p.require_store_access(tenant_b, store_1)

    # Same-tenant store access: tenant-wide roles vs scoped roles
    for wide_role in (UserRole.OWNER, UserRole.HR, UserRole.ACCOUNTANT):
        p = _principal(wide_role, tenant_id=tenant_a, store_ids=frozenset())
        assert p.can_access_store(tenant_a, store_1) is True
        assert p.can_access_store(tenant_a, store_2) is True

    for scoped_role in (UserRole.STORE_MANAGER, UserRole.EMPLOYEE):
        p = _principal(scoped_role, tenant_id=tenant_a, store_ids=frozenset({store_1}))
        assert p.can_access_store(tenant_a, store_1) is True
        assert p.can_access_store(tenant_a, store_2) is False
        with pytest.raises(ForbiddenScopeError):
            p.require_store_access(tenant_a, store_2)


def test_store_manager_department_and_legal_hold_scope_matrix() -> None:
    store_a = uuid4()
    store_b = uuid4()
    mgr_kitchen = _principal(
        UserRole.STORE_MANAGER,
        store_ids=frozenset({store_a}),
        department_scope="Cocina",
    )

    in_scope = _FakeEmployeeTarget(primary_store_id=store_a, department="cocina")
    wrong_dept = _FakeEmployeeTarget(primary_store_id=store_a, department="Sala")
    wrong_store = _FakeEmployeeTarget(primary_store_id=store_b, department="Cocina")
    legal_hold = _FakeEmployeeTarget(
        primary_store_id=store_a, department="Cocina", employment_status="legal_hold"
    )
    anonymized = _FakeEmployeeTarget(
        primary_store_id=store_a, department="Cocina", employment_status="anonymized"
    )
    soft_deleted = _FakeEmployeeTarget(
        primary_store_id=store_a, department="Cocina", deleted_at=datetime.now(UTC)
    )

    assert mgr_kitchen.can_manage_employee(in_scope) is True
    mgr_kitchen.require_employee_in_scope(in_scope)

    for forbidden_target in (wrong_dept, wrong_store, legal_hold, anonymized, soft_deleted):
        assert mgr_kitchen.can_manage_employee(forbidden_target) is False
        with pytest.raises(ForbiddenScopeError):
            mgr_kitchen.require_employee_in_scope(forbidden_target)

    # Employee can only manage self
    emp_uid = uuid4()
    emp = _principal(UserRole.EMPLOYEE, user_id=emp_uid, store_ids=frozenset({store_a}))
    assert emp.can_manage_employee(_FakeEmployeeTarget(store_a, "Sala", user_id=emp_uid)) is True
    assert emp.can_manage_employee(_FakeEmployeeTarget(store_a, "Sala", user_id=uuid4())) is False
    assert emp.can_manage_employee(_FakeEmployeeTarget(store_a, "Sala", user_id=None)) is False


# ---------------------------------------------------------------------------
# 3. OpenAPI 2xx Response Schema PII & Secret Leak Matrix
# ---------------------------------------------------------------------------


def _collect_schema_refs(node: Any, out: set[str]) -> None:
    if isinstance(node, dict):
        ref = node.get("$ref")
        if isinstance(ref, str) and ref.startswith("#/components/schemas/"):
            out.add(ref.removeprefix("#/components/schemas/"))
        for val in node.values():
            _collect_schema_refs(val, out)
    elif isinstance(node, list):
        for item in node:
            _collect_schema_refs(item, out)


def _expand_transitive_schemas(
    initial: set[str], all_schemas: dict[str, Any]
) -> set[str]:
    visited: set[str] = set()
    stack = list(initial)
    while stack:
        name = stack.pop()
        if name in visited or name not in all_schemas:
            continue
        visited.add(name)
        nested: set[str] = set()
        _collect_schema_refs(all_schemas[name], nested)
        stack.extend(nested - visited)
    return visited


def test_openapi_2xx_response_schemas_never_leak_secrets_or_unaudited_raw_pii() -> None:
    app = create_app(
        settings_override=Settings(
            app_env="production",
            dev_auth_enabled=False,
            supabase_jwt_secret="security-matrix-test-secret",
        )
    )
    spec = app.openapi()
    schemas: dict[str, Any] = spec.get("components", {}).get("schemas", {})

    forbidden_leaks: list[str] = []
    unaudited_raw_pii_leaks: list[str] = []

    for path, methods in spec.get("paths", {}).items():
        for method, operation in methods.items():
            method_upper = method.upper()
            if method_upper not in {"GET", "POST", "PUT", "PATCH", "DELETE"}:
                continue
            for status_code, response_obj in operation.get("responses", {}).items():
                if not str(status_code).startswith("2"):
                    continue
                direct_refs: set[str] = set()
                _collect_schema_refs(response_obj, direct_refs)
                reachable_schemas = _expand_transitive_schemas(direct_refs, schemas)

                for schema_name in sorted(reachable_schemas):
                    props = schemas.get(schema_name, {}).get("properties", {})
                    for prop_name in props:
                        low = prop_name.lower()
                        if low in FORBIDDEN_RESPONSE_FIELDS or any(
                            sub in low for sub in FORBIDDEN_RESPONSE_SUBSTRINGS
                        ):
                            forbidden_leaks.append(
                                f"{method_upper} {path} -> {schema_name}.{prop_name}"
                            )
                        if low in RAW_PII_FIELDS and (
                            schema_name not in AUDITED_RAW_PII_RESPONSE_SCHEMAS
                            or (method_upper, path) not in AUDITED_RAW_PII_ENDPOINTS
                        ):
                            unaudited_raw_pii_leaks.append(
                                f"{method_upper} {path} -> {schema_name}.{prop_name}"
                            )

    assert not forbidden_leaks, (
        f"Forbidden secret/hash/ciphertext fields in 2xx responses: {forbidden_leaks}"
    )
    assert not unaudited_raw_pii_leaks, (
        "Unaudited raw PII fields exposed in 2xx responses outside AUDITED_RAW_PII_ENDPOINTS: "
        f"{unaudited_raw_pii_leaks}"
    )


# ---------------------------------------------------------------------------
# 4. AES-256-GCM AAD Binding & HMAC Blind Index Security Invariants
# ---------------------------------------------------------------------------


def _valid_master_key() -> str:
    return base64.urlsafe_b64encode(b"0123456789abcdef0123456789abcdef").decode("ascii")


@pytest.mark.parametrize(
    "bad_key",
    [
        "",
        "   ",
        "CHANGE_ME_32_BYTE_KEY",
        "not-valid-base64!!!",
        base64.urlsafe_b64encode(b"too-short-16byte").decode("ascii"),
    ],
)
def test_pii_cipher_rejects_weak_or_invalid_master_keys(bad_key: str) -> None:
    with pytest.raises(PiiEncryptionError):
        AesGcmPiiCipher(bad_key)


def test_pii_cipher_aad_tamper_and_blind_index_tenant_isolation() -> None:
    cipher = AesGcmPiiCipher(_valid_master_key())
    tenant_a, tenant_b = uuid4(), uuid4()
    emp_1, emp_2 = uuid4(), uuid4()
    plaintext = "Y1234567X"

    ct_1 = cipher.encrypt(plaintext, tenant_id=tenant_a, employee_id=emp_1, field_name="nie_dni")
    ct_2 = cipher.encrypt(plaintext, tenant_id=tenant_a, employee_id=emp_1, field_name="nie_dni")

    # Random nonces guarantee distinct ciphertexts for identical plaintext
    assert ct_1 != ct_2
    assert plaintext not in ct_1
    decrypted = cipher.decrypt(
        ct_1, tenant_id=tenant_a, employee_id=emp_1, field_name="nie_dni"
    )
    assert decrypted == plaintext

    # Cross-tenant AAD swap MUST fail authentication
    with pytest.raises(PiiEncryptionError):
        cipher.decrypt(ct_1, tenant_id=tenant_b, employee_id=emp_1, field_name="nie_dni")

    # Cross-employee AAD swap MUST fail authentication
    with pytest.raises(PiiEncryptionError):
        cipher.decrypt(ct_1, tenant_id=tenant_a, employee_id=emp_2, field_name="nie_dni")

    # Cross-field AAD swap MUST fail authentication
    with pytest.raises(PiiEncryptionError):
        cipher.decrypt(ct_1, tenant_id=tenant_a, employee_id=emp_1, field_name="iban")

    # Bit-flipped ciphertext MUST fail authentication
    parts = ct_1.split(":")
    tampered_tail = ("A" if parts[2][-1] != "A" else "B")
    tampered = f"{parts[0]}:{parts[1]}:{parts[2][:-1]}{tampered_tail}"
    with pytest.raises(PiiEncryptionError):
        cipher.decrypt(tampered, tenant_id=tenant_a, employee_id=emp_1, field_name="nie_dni")

    # Blind index is deterministic within tenant (normalized) and isolated across tenants
    idx_a1 = cipher.blind_index(" y1234567x ", tenant_id=tenant_a)
    idx_a2 = cipher.blind_index("Y1234567X", tenant_id=tenant_a)
    idx_b = cipher.blind_index("Y1234567X", tenant_id=tenant_b)
    assert idx_a1 == idx_a2
    assert idx_a1 != idx_b
    assert plaintext.lower() not in idx_a1.lower()


# ---------------------------------------------------------------------------
# 5. Private Document Storage <= 60s Signed URL TTL & Traversal Guard
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_private_storage_ttl_cap_expiry_domain_separation_and_traversal(
    tmp_path: Path,
) -> None:
    assert MAX_SIGNED_URL_TTL_SECONDS == 60
    with pytest.raises(ValidationDomainError):
        validate_signed_url_ttl(61)
    with pytest.raises(ValidationDomainError):
        validate_signed_url_ttl(0)

    clock = [datetime(2026, 12, 9, 12, 0, 0, tzinfo=UTC)]
    adapter = LocalDocumentStorageAdapter(
        base_dir=tmp_path,
        signing_secret="local-test-signing-secret-at-least-32-bytes-long",
        public_api_base_url="http://localhost:8000",
        now_fn=lambda: clock[0],
    )

    # Path traversal MUST be rejected
    for bad_key in ("../etc/passwd", "a/b/../../secret.pdf", "plain-filename.pdf"):
        with pytest.raises(StorageBackendError):
            await adapter.put_object(
                storage_key=bad_key, content=b"%PDF-1.4\n", mime_type="application/pdf"
            )

    tenant_id, doc_id = uuid4(), uuid4()
    safe_key = f"{tenant_id}/{doc_id}"
    await adapter.put_object(
        storage_key=safe_key, content=b"%PDF-1.4\nhello", mime_type="application/pdf"
    )

    # TTL > 60s MUST be rejected
    with pytest.raises(ValidationDomainError):
        await adapter.create_signed_url(
            storage_key=safe_key,
            ttl_seconds=61,
            download_filename="nomina.pdf",
            mime_type="application/pdf",
        )

    signed = await adapter.create_signed_url(
        storage_key=safe_key,
        ttl_seconds=60,
        download_filename="nomina.pdf",
        mime_type="application/pdf",
    )
    assert signed.ttl_seconds == 60
    token = parse_qs(urlparse(signed.url).query)["token"][0]

    # Valid before expiry
    content, fname, mime, key = adapter.verify_and_read(token)
    assert content == b"%PDF-1.4\nhello"
    assert fname == "nomina.pdf"
    assert mime == "application/pdf"
    assert key == safe_key

    # Tampered signature rejected
    payload_b64, sig_b64 = token.split(".")
    bad_sig = ("A" if sig_b64[0] != "A" else "B") + sig_b64[1:]
    with pytest.raises(SignedTokenError):
        adapter.verify_and_read(f"{payload_b64}.{bad_sig}")

    # Domain separation: avatar signed token MUST NOT be accepted by document reader
    avatar_key = f"avatars/{tenant_id}/{uuid4()}/{uuid4()}"
    avatar_signed = adapter.create_avatar_signed_url(
        storage_key=avatar_key, mime_type="image/png", ttl_seconds=60
    )
    avatar_token = avatar_signed.url.rsplit("/", 1)[-1]
    with pytest.raises(SignedTokenError):
        adapter.verify_and_read(avatar_token)

    # Expired after 61s MUST fail
    clock[0] = clock[0] + timedelta(seconds=61)
    with pytest.raises(SignedTokenError):
        adapter.verify_and_read(token)


# ---------------------------------------------------------------------------
# 6. Backend Logger AST PII/Secret Hygiene Audit
# ---------------------------------------------------------------------------


def test_backend_loggers_never_reference_forbidden_pii_or_secret_identifiers() -> None:
    app_dir = Path(__file__).resolve().parent.parent / "app"
    violations: list[str] = []

    log_methods = {"debug", "info", "warning", "error", "exception", "critical", "log"}
    for py_file in sorted(app_dir.rglob("*.py")):
        tree = ast.parse(py_file.read_text(encoding="utf-8"), filename=str(py_file))
        for node in ast.walk(tree):
            if not isinstance(node, ast.Call):
                continue
            func = node.func
            is_logger_call = (
                isinstance(func, ast.Attribute)
                and func.attr in log_methods
                and isinstance(func.value, ast.Name)
                and "log" in func.value.id.lower()
            )
            if not is_logger_call:
                continue

            for arg in [*node.args, *(kw.value for kw in node.keywords)]:
                for sub in ast.walk(arg):
                    if isinstance(sub, ast.Name) and sub.id.lower() in FORBIDDEN_LOG_IDENTIFIERS:
                        violations.append(
                            f"{py_file.relative_to(app_dir.parent)}:{node.lineno}: "
                            f"logger references forbidden identifier `{sub.id}`"
                        )
                    elif (
                        isinstance(sub, ast.Attribute)
                        and sub.attr.lower() in FORBIDDEN_LOG_IDENTIFIERS
                    ):
                        violations.append(
                            f"{py_file.relative_to(app_dir.parent)}:{node.lineno}: "
                            f"logger references forbidden attribute `.{sub.attr}`"
                        )

    assert not violations, f"Potential PII/secret logging detected: {violations}"
