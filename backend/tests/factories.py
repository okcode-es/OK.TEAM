"""Reusable deterministic backend test fixture factories for okTeam (Task 3/3).

Centralizes domain entity, crypto, auth-header, and multi-store Spanish retail scenario
builders so new unit & API tests stay concise and never duplicate 50+ lines of boilerplate.
All timestamps are strictly UTC-aware (`datetime(..., tzinfo=UTC)`).
"""

from __future__ import annotations

import base64
import hashlib
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from typing import Any
from uuid import UUID, uuid4

from app.domain.attendance import (
    AttendanceEvent,
    AttendanceEventType,
    AttendanceSource,
    CorrectedEventType,
    WorkMode,
)
from app.domain.documents import ComplianceDocument, DocumentCategory, StorageBackend
from app.domain.employees import (
    ContractType,
    Employee,
    EmploymentStatus,
    PiiCipher,
    WorkScheduleType,
    hash_kiosk_pin,
    mask_iban,
    mask_naf,
    mask_nie_dni,
    normalize_iban,
    normalize_naf,
    normalize_nie_dni,
)
from app.domain.leaves import LeaveRequest, LeaveStatus, LeaveType, calculate_natural_days
from app.domain.organization import Membership, Store, Tenant
from app.domain.scheduling import Shift, ShiftStatus
from app.domain.security import AuthenticatedPrincipal, MembershipStatus, UserRole
from app.infrastructure.config import Settings
from app.infrastructure.pii_crypto import AesGcmPiiCipher
from app.infrastructure.supabase_jwt import sign_dev_hs256_token

TEST_JWT_SECRET = "okteam-factory-dev-jwt-secret-32-bytes-minimum"
TEST_STORAGE_SECRET = "okteam-factory-storage-signing-secret-32-bytes"
TEST_PII_KEY_B64 = base64.urlsafe_b64encode(b"okteam-test-aes-256-gcm-key-0032").decode("ascii")
DEFAULT_NOW_UTC = datetime(2026, 5, 15, 9, 0, 0, tzinfo=UTC)


def utc_dt(
    year: int = 2026,
    month: int = 5,
    day: int = 15,
    hour: int = 9,
    minute: int = 0,
    second: int = 0,
) -> datetime:
    """Build a guaranteed UTC-aware `datetime` (Ruff DTZ compliant)."""
    return datetime(year, month, day, hour, minute, second, tzinfo=UTC)


def make_settings(**overrides: Any) -> Settings:
    """Construct isolated test `Settings` without reading ambient `.env` secrets."""
    defaults: dict[str, Any] = {
        "app_env": "development",
        "dev_auth_enabled": False,
        "supabase_jwt_secret": TEST_JWT_SECRET,
        "pii_encryption_key": TEST_PII_KEY_B64,
        "storage_backend": "local",
        "storage_signing_secret": TEST_STORAGE_SECRET,
        "public_api_base_url": "http://testserver",
    }
    defaults.update(overrides)
    return Settings(**defaults)


def make_pii_cipher(key_b64: str = TEST_PII_KEY_B64) -> AesGcmPiiCipher:
    """Construct a deterministic AES-256-GCM PII cipher for tests."""
    return AesGcmPiiCipher(key_b64)


def make_auth_headers(
    user_id: UUID,
    tenant_id: UUID | None = None,
    *,
    email: str = "tester@okteam.es",
    secret: str = TEST_JWT_SECRET,
) -> dict[str, str]:
    """Sign a dev HS256 JWT and return HTTP headers (`Authorization` + optional `X-Tenant-Id`)."""
    token = sign_dev_hs256_token(user_id=user_id, email=email, secret=secret)
    headers = {"Authorization": f"Bearer {token}"}
    if tenant_id is not None:
        headers["X-Tenant-Id"] = str(tenant_id)
    return headers


def make_principal(
    role: UserRole = UserRole.OWNER,
    *,
    tenant_id: UUID | None = None,
    user_id: UUID | None = None,
    store_ids: frozenset[UUID] | None = None,
    department_scope: str | None = None,
    email: str | None = None,
) -> AuthenticatedPrincipal:
    return AuthenticatedPrincipal(
        user_id=user_id or uuid4(),
        tenant_id=tenant_id or uuid4(),
        role=role,
        store_ids=store_ids if store_ids is not None else frozenset(),
        email=email or f"{role.value}@okteam.es",
        department_scope=department_scope,
    )


def make_tenant(
    *,
    tenant_id: UUID | None = None,
    legal_name: str = "Dragon Retail Spain S.L.",
    trade_name: str = "Dragon Market",
    cif_nif: str = "B12345678",
    default_timezone: str = "Europe/Madrid",
    default_locale: str = "es-ES",
    now: datetime = DEFAULT_NOW_UTC,
    deleted_at: datetime | None = None,
) -> Tenant:
    return Tenant(
        id=tenant_id or uuid4(),
        legal_name=legal_name,
        trade_name=trade_name,
        cif_nif=cif_nif,
        default_timezone=default_timezone,
        default_locale=default_locale,
        created_at=now,
        updated_at=now,
        deleted_at=deleted_at,
    )


def make_store(
    *,
    tenant_id: UUID | None = None,
    store_id: UUID | None = None,
    name: str = "Madrid Gran Via",
    code: str = "MAD-01",
    timezone: str = "Europe/Madrid",
    address: str = "Calle Gran Via 28",
    city: str = "Madrid",
    postal_code: str = "28013",
    region_code: str = "ES-MD",
    is_active: bool = True,
    now: datetime = DEFAULT_NOW_UTC,
    deleted_at: datetime | None = None,
) -> Store:
    return Store(
        id=store_id or uuid4(),
        tenant_id=tenant_id or uuid4(),
        name=name,
        code=code,
        timezone=timezone,
        address=address,
        city=city,
        postal_code=postal_code,
        is_active=is_active,
        created_at=now,
        updated_at=now,
        region_code=region_code,
        deleted_at=deleted_at,
    )


def make_membership(
    *,
    tenant_id: UUID | None = None,
    user_id: UUID | None = None,
    membership_id: UUID | None = None,
    role: UserRole = UserRole.OWNER,
    status: MembershipStatus = MembershipStatus.ACTIVE,
    store_ids: frozenset[UUID] | None = None,
    department_scope: str | None = None,
    email: str | None = None,
    display_name: str | None = None,
    now: datetime = DEFAULT_NOW_UTC,
    deleted_at: datetime | None = None,
) -> Membership:
    return Membership(
        id=membership_id or uuid4(),
        tenant_id=tenant_id or uuid4(),
        user_id=user_id or uuid4(),
        email=email or f"{role.value}@dragon.es",
        display_name=display_name or f"Test {role.value.replace('_', ' ').title()}",
        role=role,
        status=status,
        store_ids=store_ids if store_ids is not None else frozenset(),
        created_at=now,
        updated_at=now,
        department_scope=department_scope,
        deleted_at=deleted_at,
    )


def make_employee(
    *,
    tenant_id: UUID | None = None,
    primary_store_id: UUID | None = None,
    employee_id: UUID | None = None,
    user_id: UUID | None = None,
    employee_code: str = "EMP-001",
    full_name: str = "Elena Garcia Lopez",
    preferred_name: str = "Elena",
    email: str = "elena@dragon.es",
    phone: str = "+34 600 123 456",
    birth_date: date | None = date(1994, 6, 12),
    contract_type: ContractType = ContractType.INDEFINIDO,
    work_schedule_type: WorkScheduleType = WorkScheduleType.FULL_TIME,
    contracted_weekly_hours: Decimal = Decimal("40.00"),
    annual_vacation_days: int = 30,
    hire_date: date = date(2024, 1, 15),
    termination_date: date | None = None,
    employment_status: EmploymentStatus = EmploymentStatus.ACTIVE,
    retention_until: datetime | None = None,
    anonymized_at: datetime | None = None,
    department: str = "Retail",
    job_title: str = "Sales Associate",
    emergency_contact_name: str = "",
    emergency_contact_phone: str = "",
    default_break_minutes: int | None = None,
    manager_id: UUID | None = None,
    work_permit_expiry_date: date | None = None,
    contract_end_date: date | None = None,
    kiosk_pin: str | None = None,
    kiosk_pin_hash: str | None = None,
    nie_dni: str | None = None,
    iban: str | None = None,
    naf: str | None = None,
    cipher: PiiCipher | None = None,
    now: datetime = DEFAULT_NOW_UTC,
    deleted_at: datetime | None = None,
) -> Employee:
    resolved_tenant_id = tenant_id or uuid4()
    resolved_emp_id = employee_id or uuid4()
    resolved_store_id = primary_store_id or uuid4()

    active_cipher: PiiCipher | None = cipher
    if (nie_dni or iban or naf) and active_cipher is None:
        active_cipher = make_pii_cipher()

    nie_enc = nie_masked = nie_blind = None
    if nie_dni and active_cipher is not None:
        norm_nie = normalize_nie_dni(nie_dni)
        nie_enc = active_cipher.encrypt(
            norm_nie,
            tenant_id=resolved_tenant_id,
            employee_id=resolved_emp_id,
            field_name="nie_dni",
        )
        nie_masked = mask_nie_dni(norm_nie)
        nie_blind = active_cipher.blind_index(norm_nie, tenant_id=resolved_tenant_id)

    iban_enc = iban_masked = None
    if iban and active_cipher is not None:
        norm_iban = normalize_iban(iban)
        iban_enc = active_cipher.encrypt(
            norm_iban, tenant_id=resolved_tenant_id, employee_id=resolved_emp_id, field_name="iban"
        )
        iban_masked = mask_iban(norm_iban)

    naf_enc = naf_masked = None
    if naf and active_cipher is not None:
        norm_naf = normalize_naf(naf)
        naf_enc = active_cipher.encrypt(
            norm_naf, tenant_id=resolved_tenant_id, employee_id=resolved_emp_id, field_name="naf"
        )
        naf_masked = mask_naf(norm_naf)

    resolved_pin_hash = kiosk_pin_hash
    if kiosk_pin is not None and resolved_pin_hash is None:
        resolved_pin_hash = hash_kiosk_pin(kiosk_pin)

    return Employee(
        id=resolved_emp_id,
        tenant_id=resolved_tenant_id,
        primary_store_id=resolved_store_id,
        user_id=user_id,
        employee_code=employee_code,
        full_name=full_name,
        preferred_name=preferred_name,
        email=email,
        phone=phone,
        birth_date=birth_date,
        contract_type=contract_type,
        work_schedule_type=work_schedule_type,
        contracted_weekly_hours=contracted_weekly_hours,
        annual_vacation_days=annual_vacation_days,
        hire_date=hire_date,
        termination_date=termination_date,
        nie_dni_enc=nie_enc,
        nie_dni_masked=nie_masked,
        nie_dni_blind_index=nie_blind,
        iban_enc=iban_enc,
        iban_masked=iban_masked,
        naf_enc=naf_enc,
        naf_masked=naf_masked,
        employment_status=employment_status,
        retention_until=retention_until,
        anonymized_at=anonymized_at,
        created_at=now,
        updated_at=now,
        department=department,
        job_title=job_title,
        emergency_contact_name=emergency_contact_name,
        emergency_contact_phone=emergency_contact_phone,
        default_break_minutes=default_break_minutes,
        manager_id=manager_id,
        deleted_at=deleted_at,
        work_permit_expiry_date=work_permit_expiry_date,
        contract_end_date=contract_end_date,
        kiosk_pin_hash=resolved_pin_hash,
    )


def make_attendance_event(
    *,
    tenant_id: UUID | None = None,
    store_id: UUID | None = None,
    employee_id: UUID | None = None,
    event_id: UUID | None = None,
    event_type: AttendanceEventType = AttendanceEventType.CLOCK_IN,
    occurred_at_utc: datetime = DEFAULT_NOW_UTC,
    store_timezone: str = "Europe/Madrid",
    source: AttendanceSource = AttendanceSource.WEB,
    recorded_by_user_id: UUID | None = None,
    recorded_at_utc: datetime | None = None,
    supersedes_event_id: UUID | None = None,
    corrected_event_type: CorrectedEventType | None = None,
    correction_reason: str = "",
    work_mode: WorkMode = WorkMode.ONSITE,
) -> AttendanceEvent:
    rec = recorded_at_utc or occurred_at_utc
    return AttendanceEvent(
        id=event_id or uuid4(),
        tenant_id=tenant_id or uuid4(),
        store_id=store_id or uuid4(),
        employee_id=employee_id or uuid4(),
        event_type=event_type,
        occurred_at_utc=occurred_at_utc,
        store_timezone=store_timezone,
        source=source,
        recorded_by_user_id=recorded_by_user_id or uuid4(),
        recorded_at_utc=rec,
        retention_until=occurred_at_utc + timedelta(days=365 * 4 + 1),
        supersedes_event_id=supersedes_event_id,
        corrected_event_type=corrected_event_type,
        correction_reason=correction_reason,
        work_mode=work_mode,
    )


def make_shift(
    *,
    tenant_id: UUID | None = None,
    store_id: UUID | None = None,
    employee_id: UUID | None = None,
    shift_id: UUID | None = None,
    start_at_utc: datetime = DEFAULT_NOW_UTC,
    end_at_utc: datetime | None = None,
    planned_break_minutes: int = 30,
    status: ShiftStatus = ShiftStatus.PUBLISHED,
    notes: str = "",
    created_by_user_id: UUID | None = None,
    now: datetime = DEFAULT_NOW_UTC,
    deleted_at: datetime | None = None,
) -> Shift:
    resolved_end = end_at_utc or (start_at_utc + timedelta(hours=8, minutes=30))
    creator = created_by_user_id or uuid4()
    pub_by = creator if status == ShiftStatus.PUBLISHED else None
    pub_at = now if status == ShiftStatus.PUBLISHED else None
    return Shift(
        id=shift_id or uuid4(),
        tenant_id=tenant_id or uuid4(),
        store_id=store_id or uuid4(),
        employee_id=employee_id or uuid4(),
        start_at_utc=start_at_utc,
        end_at_utc=resolved_end,
        planned_break_minutes=planned_break_minutes,
        status=status,
        notes=notes,
        created_by_user_id=creator,
        published_by_user_id=pub_by,
        published_at_utc=pub_at,
        retention_until=resolved_end + timedelta(days=365 * 4 + 1),
        created_at=now,
        updated_at=now,
        deleted_at=deleted_at,
    )


def make_leave_request(
    *,
    tenant_id: UUID | None = None,
    store_id: UUID | None = None,
    employee_id: UUID | None = None,
    leave_id: UUID | None = None,
    leave_type: LeaveType = LeaveType.VACATION,
    start_date: date = date(2026, 7, 1),
    end_date: date = date(2026, 7, 5),
    status: LeaveStatus = LeaveStatus.PENDING_MANAGER,
    reason: str = "Summer vacation",
    requested_by_user_id: UUID | None = None,
    reviewed_by_user_id: UUID | None = None,
    reviewed_at_utc: datetime | None = None,
    review_note: str = "",
    medical_document_id: UUID | None = None,
    now: datetime = DEFAULT_NOW_UTC,
    deleted_at: datetime | None = None,
) -> LeaveRequest:
    return LeaveRequest(
        id=leave_id or uuid4(),
        tenant_id=tenant_id or uuid4(),
        store_id=store_id or uuid4(),
        employee_id=employee_id or uuid4(),
        leave_type=leave_type,
        start_date=start_date,
        end_date=end_date,
        natural_days=calculate_natural_days(start_date, end_date),
        status=status,
        reason=reason,
        requested_by_user_id=requested_by_user_id or uuid4(),
        reviewed_by_user_id=reviewed_by_user_id,
        reviewed_at_utc=reviewed_at_utc,
        review_note=review_note,
        medical_document_id=medical_document_id,
        retention_until=now + timedelta(days=365 * 4 + 1),
        created_at=now,
        updated_at=now,
        deleted_at=deleted_at,
    )


def make_compliance_document(
    *,
    tenant_id: UUID | None = None,
    store_id: UUID | None = None,
    employee_id: UUID | None = None,
    document_id: UUID | None = None,
    category: DocumentCategory = DocumentCategory.PAYSLIP,
    title: str = "Nomina Mayo 2026",
    period_month: str | None = "2026-05",
    storage_backend: StorageBackend = StorageBackend.LOCAL,
    original_filename: str = "nomina_2026_05.pdf",
    mime_type: str = "application/pdf",
    content: bytes = b"%PDF-1.4\n%okteam-test\n",
    requires_signature: bool = True,
    uploaded_by_user_id: UUID | None = None,
    now: datetime = DEFAULT_NOW_UTC,
    deleted_at: datetime | None = None,
) -> ComplianceDocument:
    resolved_tenant = tenant_id or uuid4()
    resolved_doc = document_id or uuid4()
    return ComplianceDocument(
        id=resolved_doc,
        tenant_id=resolved_tenant,
        store_id=store_id,
        employee_id=employee_id,
        category=category,
        title=title,
        period_month=period_month,
        storage_backend=storage_backend,
        storage_key=f"tenants/{resolved_tenant}/docs/{resolved_doc}/{original_filename}",
        original_filename=original_filename,
        mime_type=mime_type,
        size_bytes=len(content),
        sha256_hex=hashlib.sha256(content).hexdigest(),
        requires_signature=requires_signature,
        uploaded_by_user_id=uploaded_by_user_id or uuid4(),
        retention_until=now + timedelta(days=365 * 4 + 1),
        created_at=now,
        updated_at=now,
        deleted_at=deleted_at,
    )


@dataclass(frozen=True)
class RetailTestScenario:
    """Complete multi-store Spanish retail tenant fixture for RBAC & cross-module tests."""

    tenant: Tenant
    madrid_store: Store
    barcelona_store: Store
    owner_membership: Membership
    hr_membership: Membership
    manager_membership: Membership
    accountant_membership: Membership
    employee_membership: Membership
    madrid_employee: Employee
    barcelona_employee: Employee
    owner: AuthenticatedPrincipal
    hr: AuthenticatedPrincipal
    manager: AuthenticatedPrincipal
    accountant: AuthenticatedPrincipal
    employee: AuthenticatedPrincipal


def make_retail_scenario(*, now: datetime = DEFAULT_NOW_UTC) -> RetailTestScenario:
    """Build a ready-to-use 2-store, 5-role Spanish retail scenario in one call."""
    tenant = make_tenant(now=now)
    madrid = make_store(
        tenant_id=tenant.id,
        name="Madrid Gran Via",
        code="MAD-01",
        city="Madrid",
        postal_code="28013",
        region_code="ES-MD",
        now=now,
    )
    barcelona = make_store(
        tenant_id=tenant.id,
        name="Barcelona Diagonal",
        code="BCN-01",
        city="Barcelona",
        postal_code="08008",
        region_code="ES-CT",
        now=now,
    )

    owner_m = make_membership(tenant_id=tenant.id, role=UserRole.OWNER, now=now)
    hr_m = make_membership(tenant_id=tenant.id, role=UserRole.HR, now=now)
    manager_m = make_membership(
        tenant_id=tenant.id,
        role=UserRole.STORE_MANAGER,
        store_ids=frozenset({madrid.id}),
        department_scope="Retail",
        now=now,
    )
    accountant_m = make_membership(tenant_id=tenant.id, role=UserRole.ACCOUNTANT, now=now)
    employee_m = make_membership(
        tenant_id=tenant.id,
        role=UserRole.EMPLOYEE,
        store_ids=frozenset({madrid.id}),
        email="zhou@dragon.es",
        display_name="Zhou Lin",
        now=now,
    )

    madrid_emp = make_employee(
        tenant_id=tenant.id,
        primary_store_id=madrid.id,
        user_id=employee_m.user_id,
        employee_code="EMP-MAD-01",
        full_name="Zhou Lin",
        preferred_name="Zhou",
        email="zhou@dragon.es",
        department="Retail",
        now=now,
    )
    barcelona_emp = make_employee(
        tenant_id=tenant.id,
        primary_store_id=barcelona.id,
        employee_code="EMP-BCN-01",
        full_name="Marc Soler Puig",
        preferred_name="Marc",
        email="marc@dragon.es",
        department="Logistics",
        now=now,
    )

    return RetailTestScenario(
        tenant=tenant,
        madrid_store=madrid,
        barcelona_store=barcelona,
        owner_membership=owner_m,
        hr_membership=hr_m,
        manager_membership=manager_m,
        accountant_membership=accountant_m,
        employee_membership=employee_m,
        madrid_employee=madrid_emp,
        barcelona_employee=barcelona_emp,
        owner=make_principal(
            UserRole.OWNER,
            tenant_id=tenant.id,
            user_id=owner_m.user_id,
            email=owner_m.email,
        ),
        hr=make_principal(
            UserRole.HR,
            tenant_id=tenant.id,
            user_id=hr_m.user_id,
            email=hr_m.email,
        ),
        manager=make_principal(
            UserRole.STORE_MANAGER,
            tenant_id=tenant.id,
            user_id=manager_m.user_id,
            store_ids=manager_m.store_ids,
            department_scope=manager_m.department_scope,
            email=manager_m.email,
        ),
        accountant=make_principal(
            UserRole.ACCOUNTANT,
            tenant_id=tenant.id,
            user_id=accountant_m.user_id,
            email=accountant_m.email,
        ),
        employee=make_principal(
            UserRole.EMPLOYEE,
            tenant_id=tenant.id,
            user_id=employee_m.user_id,
            store_ids=employee_m.store_ids,
            email=employee_m.email,
        ),
    )
