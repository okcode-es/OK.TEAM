"""Unit tests for independent comp-off balance and holiday work detection/grant."""

from __future__ import annotations

from datetime import date, datetime
from uuid import UUID, uuid4

import pytest

from app.application.leaves import (
    GrantHolidayCompOffCommand,
    GrantHolidayCompOffUseCase,
    ListHolidayWorkCandidatesUseCase,
)
from app.domain.attendance import AttendanceEvent, AttendanceEventType
from app.domain.employees import Employee
from app.domain.leaves import (
    LeaveEntitlement,
    LeaveEntitlementAdjustment,
    LeaveRequest,
    LeaveStatus,
    LeaveType,
    compute_vacation_balance,
    validate_comp_off_balance_for_request,
)
from app.domain.organization import ConflictError, Store, ValidationDomainError
from app.domain.security import ForbiddenScopeError
from tests.factories import (
    make_attendance_event,
    make_leave_request,
    make_retail_scenario,
    utc_dt,
)


class _MemAttendanceRepo:
    def __init__(self, events: list[AttendanceEvent]) -> None:
        self._events = events

    async def list_by_tenant(
        self,
        tenant_id: UUID,
        *,
        allowed_store_ids: frozenset[UUID] | None = None,
        store_id: UUID | None = None,
        employee_id: UUID | None = None,
        occurred_from_utc: datetime | None = None,
        occurred_to_utc: datetime | None = None,
    ) -> list[AttendanceEvent]:
        res = [e for e in self._events if e.tenant_id == tenant_id]
        if allowed_store_ids is not None:
            res = [e for e in res if e.store_id in allowed_store_ids]
        if store_id is not None:
            res = [e for e in res if e.store_id == store_id]
        if employee_id is not None:
            res = [e for e in res if e.employee_id == employee_id]
        if occurred_from_utc is not None:
            res = [e for e in res if e.occurred_at_utc >= occurred_from_utc]
        if occurred_to_utc is not None:
            res = [e for e in res if e.occurred_at_utc <= occurred_to_utc]
        return res


class _MemEmployeeRepo:
    def __init__(self, employees: list[Employee]) -> None:
        self._items = employees

    async def get_by_id(self, tenant_id: UUID, employee_id: UUID) -> Employee | None:
        return next(
            (e for e in self._items if e.tenant_id == tenant_id and e.id == employee_id),
            None,
        )

    async def list_by_tenant(
        self,
        tenant_id: UUID,
        *,
        allowed_store_ids: frozenset[UUID] | None = None,
        store_id: UUID | None = None,
        **_: object,
    ) -> list[Employee]:
        res = [e for e in self._items if e.tenant_id == tenant_id]
        if allowed_store_ids is not None:
            res = [e for e in res if e.primary_store_id in allowed_store_ids]
        if store_id is not None:
            res = [e for e in res if e.primary_store_id == store_id]
        return res


class _MemStoreRepo:
    def __init__(self, stores: list[Store]) -> None:
        self._stores = stores

    async def get_by_id(self, tenant_id: UUID, store_id: UUID) -> Store | None:
        return next(
            (s for s in self._stores if s.tenant_id == tenant_id and s.id == store_id),
            None,
        )

    async def list_by_tenant(self, tenant_id: UUID) -> list[Store]:
        return [s for s in self._stores if s.tenant_id == tenant_id]


class _MemLeaveRepo:
    def __init__(self, requests: list[LeaveRequest] | None = None) -> None:
        self._requests = requests or []

    async def list_by_employee(
        self, tenant_id: UUID, employee_id: UUID
    ) -> list[LeaveRequest]:
        return [
            r
            for r in self._requests
            if r.tenant_id == tenant_id and r.employee_id == employee_id
        ]


class _MemEntitlementRepo:
    def __init__(self) -> None:
        self.entitlements: dict[tuple[UUID, UUID, int], LeaveEntitlement] = {}
        self.adjustments: list[LeaveEntitlementAdjustment] = []

    async def get_by_employee_year(
        self, tenant_id: UUID, employee_id: UUID, year: int
    ) -> LeaveEntitlement | None:
        return self.entitlements.get((tenant_id, employee_id, year))

    async def upsert(self, ent: LeaveEntitlement) -> LeaveEntitlement:
        self.entitlements[(ent.tenant_id, ent.employee_id, ent.year)] = ent
        return ent

    async def append_adjustment(
        self, adj: LeaveEntitlementAdjustment
    ) -> LeaveEntitlementAdjustment:
        self.adjustments.append(adj)
        return adj

    async def list_adjustments(
        self,
        tenant_id: UUID,
        *,
        year: int | None = None,
        employee_id: UUID | None = None,
    ) -> list[LeaveEntitlementAdjustment]:
        res = [a for a in self.adjustments if a.tenant_id == tenant_id]
        if year is not None:
            res = [a for a in res if a.year == year]
        if employee_id is not None:
            res = [a for a in res if a.employee_id == employee_id]
        return res


def test_independent_comp_off_balance_deducts_day_off_only() -> None:
    s = make_retail_scenario()
    now = utc_dt(2026, 6, 1, 9, 0)
    ent = LeaveEntitlement(
        id=uuid4(),
        tenant_id=s.tenant.id,
        employee_id=s.madrid_employee.id,
        year=2026,
        base_vacation_days=30,
        carryover_days=2,
        comp_off_days=3,
        updated_by_user_id=s.hr.user_id,
        created_at=now,
        updated_at=now,
    )
    vac_req = make_leave_request(
        tenant_id=s.tenant.id,
        store_id=s.madrid_store.id,
        employee_id=s.madrid_employee.id,
        leave_type=LeaveType.VACATION,
        start_date=date(2026, 7, 1),
        end_date=date(2026, 7, 5),
        status=LeaveStatus.APPROVED,
    )
    comp_req = make_leave_request(
        tenant_id=s.tenant.id,
        store_id=s.madrid_store.id,
        employee_id=s.madrid_employee.id,
        leave_type=LeaveType.DAY_OFF,
        start_date=date(2026, 8, 10),
        end_date=date(2026, 8, 11),
        status=LeaveStatus.APPROVED,
    )

    bal = compute_vacation_balance(
        s.madrid_employee, [vac_req, comp_req], 2026, entitlement=ent
    )
    # Vacation pool: 30 + 2 = 32, minus 5 vacation = 27
    assert bal.entitled_days == 32
    assert bal.approved_days == 5
    assert bal.remaining_days == 27
    # Comp-off pool: 3, minus 2 day_off = 1
    assert bal.comp_off_entitled_days == 3
    assert bal.comp_off_approved_days == 2
    assert bal.comp_off_remaining_days == 1

    # Requesting 1 more day_off succeeds; requesting 2 raises ValidationDomainError
    validate_comp_off_balance_for_request(
        employee=s.madrid_employee,
        start_date=date(2026, 9, 1),
        end_date=date(2026, 9, 1),
        existing_requests=[vac_req, comp_req],
        entitlements_by_year={2026: ent},
    )
    with pytest.raises(ValidationDomainError, match="Insufficient comp-off balance"):
        validate_comp_off_balance_for_request(
            employee=s.madrid_employee,
            start_date=date(2026, 9, 1),
            end_date=date(2026, 9, 2),
            existing_requests=[vac_req, comp_req],
            entitlements_by_year={2026: ent},
        )


@pytest.mark.asyncio
async def test_holiday_work_detection_and_one_click_grant() -> None:
    s = make_retail_scenario()
    # Dec 6, 2026 is Spain Constitution Day (national holiday).
    # Dec 7, 2026 is a regular workday.
    events = [
        make_attendance_event(
            tenant_id=s.tenant.id,
            store_id=s.madrid_store.id,
            employee_id=s.madrid_employee.id,
            event_type=AttendanceEventType.CLOCK_IN,
            occurred_at_utc=utc_dt(2026, 12, 6, 8, 0),
        ),
        make_attendance_event(
            tenant_id=s.tenant.id,
            store_id=s.madrid_store.id,
            employee_id=s.madrid_employee.id,
            event_type=AttendanceEventType.CLOCK_OUT,
            occurred_at_utc=utc_dt(2026, 12, 6, 16, 0),
        ),
        make_attendance_event(
            tenant_id=s.tenant.id,
            store_id=s.madrid_store.id,
            employee_id=s.madrid_employee.id,
            event_type=AttendanceEventType.CLOCK_IN,
            occurred_at_utc=utc_dt(2026, 12, 7, 8, 0),
        ),
        make_attendance_event(
            tenant_id=s.tenant.id,
            store_id=s.madrid_store.id,
            employee_id=s.madrid_employee.id,
            event_type=AttendanceEventType.CLOCK_OUT,
            occurred_at_utc=utc_dt(2026, 12, 7, 16, 0),
        ),
    ]
    att_repo = _MemAttendanceRepo(events)
    emp_repo = _MemEmployeeRepo([s.madrid_employee, s.barcelona_employee])
    store_repo = _MemStoreRepo([s.madrid_store, s.barcelona_store])
    leave_repo = _MemLeaveRepo()
    ent_repo = _MemEntitlementRepo()

    list_uc = ListHolidayWorkCandidatesUseCase(
        att_repo,  # type: ignore[arg-type]
        emp_repo,  # type: ignore[arg-type]
        store_repo,  # type: ignore[arg-type]
        ent_repo,  # type: ignore[arg-type]
    )
    grant_uc = GrantHolidayCompOffUseCase(
        ent_repo,  # type: ignore[arg-type]
        leave_repo,  # type: ignore[arg-type]
        emp_repo,  # type: ignore[arg-type]
        store_repo,  # type: ignore[arg-type]
    )

    now = utc_dt(2026, 12, 9, 10, 0)
    candidates = await list_uc.execute(s.manager, year=2026, now_utc=now)
    assert len(candidates) == 1
    c = candidates[0]
    assert c.holiday_date == date(2026, 12, 6)
    assert c.worked_minutes == 480
    assert c.already_granted is False

    # Employee role forbidden
    with pytest.raises(ForbiddenScopeError):
        await list_uc.execute(s.employee, year=2026, now_utc=now)

    # Non-holiday date rejected
    with pytest.raises(ValidationDomainError, match="not a recognized public holiday"):
        await grant_uc.execute(
            s.manager,
            GrantHolidayCompOffCommand(
                employee_id=s.madrid_employee.id,
                holiday_date=date(2026, 12, 7),
                days=1,
            ),
            now_utc=now,
        )

    # Grant +1 comp-off day
    view = await grant_uc.execute(
        s.manager,
        GrantHolidayCompOffCommand(
            employee_id=s.madrid_employee.id,
            holiday_date=date(2026, 12, 6),
            days=1,
            note="宪法日门店值班",
        ),
        now_utc=now,
    )
    assert view.comp_off_days == 1
    assert view.comp_off_remaining_days == 1
    assert view.entitled_days == 30

    # Duplicate grant for the same holiday is blocked
    with pytest.raises(ConflictError, match="already granted"):
        await grant_uc.execute(
            s.manager,
            GrantHolidayCompOffCommand(
                employee_id=s.madrid_employee.id,
                holiday_date=date(2026, 12, 6),
                days=1,
            ),
            now_utc=now,
        )

    # Candidate now shows already_granted=True, granted_days=1
    refreshed = await list_uc.execute(s.manager, year=2026, now_utc=now)
    assert refreshed[0].already_granted is True
    assert refreshed[0].granted_days == 1
