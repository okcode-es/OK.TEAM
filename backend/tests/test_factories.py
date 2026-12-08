"""Unit tests verifying deterministic backend test fixture factories (`tests/factories.py`)."""

from __future__ import annotations

from datetime import UTC, date, timedelta

from app.domain.attendance import AttendanceEventType
from app.domain.documents import DocumentCategory
from app.domain.employees import verify_kiosk_pin
from app.domain.leaves import LeaveStatus, LeaveType
from app.domain.scheduling import ShiftStatus
from app.domain.security import UserRole
from tests.factories import (
    make_attendance_event,
    make_auth_headers,
    make_compliance_document,
    make_employee,
    make_leave_request,
    make_pii_cipher,
    make_retail_scenario,
    make_settings,
    make_shift,
    utc_dt,
)


def test_retail_scenario_encodes_store_and_department_isolation() -> None:
    s = make_retail_scenario()

    assert s.madrid_store.tenant_id == s.tenant.id
    assert s.barcelona_store.tenant_id == s.tenant.id
    assert s.manager.role == UserRole.STORE_MANAGER
    assert s.manager.store_ids == frozenset({s.madrid_store.id})
    assert s.manager.department_scope == "Retail"

    # Manager can access Madrid Retail employee, but NOT Barcelona Logistics employee.
    assert s.manager.can_manage_employee(s.madrid_employee) is True
    assert s.manager.can_manage_employee(s.barcelona_employee) is False

    # Owner and HR can access both stores.
    assert s.owner.can_manage_employee(s.barcelona_employee) is True
    assert s.hr.can_manage_employee(s.barcelona_employee) is True


def test_make_employee_encrypts_pii_and_hashes_kiosk_pin() -> None:
    cipher = make_pii_cipher()
    emp = make_employee(
        nie_dni="12345678Z",
        iban="ES9121000418450200051332",
        naf="281234567890",
        kiosk_pin="4829",
        cipher=cipher,
    )

    assert emp.nie_dni_enc is not None and "12345678Z" not in emp.nie_dni_enc
    assert emp.nie_dni_masked is not None and emp.nie_dni_masked != "12345678Z"
    assert emp.nie_dni_blind_index is not None
    assert (
        cipher.decrypt(
            emp.nie_dni_enc,
            tenant_id=emp.tenant_id,
            employee_id=emp.id,
            field_name="nie_dni",
        )
        == "12345678Z"
    )
    assert emp.iban_enc is not None and emp.naf_enc is not None
    assert emp.has_kiosk_pin is True
    assert emp.kiosk_pin_hash is not None and "4829" not in emp.kiosk_pin_hash
    assert verify_kiosk_pin("4829", emp.kiosk_pin_hash) is True
    assert verify_kiosk_pin("0000", emp.kiosk_pin_hash) is False
    # repr must never leak kiosk_pin_hash
    assert emp.kiosk_pin_hash not in repr(emp)


def test_domain_entity_factories_enforce_utc_and_retention() -> None:
    s = make_retail_scenario()
    start = utc_dt(2026, 6, 1, 7, 0)

    event = make_attendance_event(
        tenant_id=s.tenant.id,
        store_id=s.madrid_store.id,
        employee_id=s.madrid_employee.id,
        event_type=AttendanceEventType.CLOCK_IN,
        occurred_at_utc=start,
    )
    assert event.occurred_at_utc.tzinfo == UTC
    assert event.retention_until > start + timedelta(days=365 * 4)

    shift = make_shift(
        tenant_id=s.tenant.id,
        store_id=s.madrid_store.id,
        employee_id=s.madrid_employee.id,
        start_at_utc=start,
        status=ShiftStatus.PUBLISHED,
    )
    assert shift.net_minutes == 480
    assert shift.published_at_utc is not None

    leave = make_leave_request(
        tenant_id=s.tenant.id,
        store_id=s.madrid_store.id,
        employee_id=s.madrid_employee.id,
        leave_type=LeaveType.VACATION,
        start_date=date(2026, 8, 1),
        end_date=date(2026, 8, 10),
        status=LeaveStatus.PENDING_HR,
    )
    assert leave.natural_days == 10

    doc = make_compliance_document(
        tenant_id=s.tenant.id,
        store_id=s.madrid_store.id,
        employee_id=s.madrid_employee.id,
        category=DocumentCategory.MEDICAL_LEAVE,
    )
    assert len(doc.sha256_hex) == 64
    assert doc.retention_until.tzinfo == UTC

    headers = make_auth_headers(s.owner.user_id, s.tenant.id, email=s.owner.email)
    assert headers["Authorization"].startswith("Bearer ")
    assert headers["X-Tenant-Id"] == str(s.tenant.id)

    settings = make_settings(dev_auth_enabled=True)
    assert settings.is_dev_auth_active is True
