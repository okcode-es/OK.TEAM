"""Unit tests for Admin Proxy Real-Time Clock (`ProxyClockAttendanceUseCase`)."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from uuid import UUID

import pytest

from app.application.attendance import (
    ProxyClockAttendanceCommand,
    ProxyClockAttendanceUseCase,
)
from app.domain.attendance import (
    AttendanceEvent,
    AttendanceEventType,
    AttendanceSource,
    WorkMode,
)
from app.domain.employees import Employee, EmploymentStatus, FrozenRecordError
from app.domain.organization import (
    EntityNotFoundError,
    Store,
    ValidationDomainError,
)
from app.domain.security import ForbiddenScopeError
from tests.factories import make_employee, make_retail_scenario, utc_dt


class _InMemoryAttendanceRepo:
    def __init__(self) -> None:
        self.events: list[AttendanceEvent] = []

    async def append(self, event: AttendanceEvent) -> AttendanceEvent:
        self.events.append(event)
        return event

    async def list_by_employee(
        self,
        tenant_id: UUID,
        employee_id: UUID,
        *,
        from_utc: datetime | None = None,
        to_utc: datetime | None = None,
    ) -> list[AttendanceEvent]:
        result = [
            e
            for e in self.events
            if e.tenant_id == tenant_id and e.employee_id == employee_id
        ]
        if from_utc is not None:
            result = [e for e in result if e.occurred_at_utc >= from_utc]
        if to_utc is not None:
            result = [e for e in result if e.occurred_at_utc <= to_utc]
        return result


class _InMemoryEmployeeRepo:
    def __init__(self, employees: list[Employee]) -> None:
        self._items = {(e.tenant_id, e.id): e for e in employees}

    async def get_by_id(self, tenant_id: UUID, employee_id: UUID) -> Employee | None:
        return self._items.get((tenant_id, employee_id))


class _InMemoryStoreRepo:
    def __init__(self, stores: list[Store]) -> None:
        self._items = {(s.tenant_id, s.id): s for s in stores}

    async def get_by_id(self, tenant_id: UUID, store_id: UUID) -> Store | None:
        return self._items.get((tenant_id, store_id))


@pytest.mark.asyncio
async def test_proxy_clock_full_shift_lifecycle_and_audit_trail() -> None:
    s = make_retail_scenario()
    att_repo = _InMemoryAttendanceRepo()
    emp_repo = _InMemoryEmployeeRepo([s.madrid_employee, s.barcelona_employee])
    store_repo = _InMemoryStoreRepo([s.madrid_store, s.barcelona_store])

    clock_times = iter(
        [
            utc_dt(2026, 12, 9, 8, 0),
            utc_dt(2026, 12, 9, 12, 0),
            utc_dt(2026, 12, 9, 12, 30),
            utc_dt(2026, 12, 9, 17, 0),
        ]
    )
    use_case = ProxyClockAttendanceUseCase(
        att_repo,  # type: ignore[arg-type]
        emp_repo,  # type: ignore[arg-type]
        store_repo,  # type: ignore[arg-type]
        utc_now=lambda: next(clock_times),
    )

    for ev_type, reason in [
        (AttendanceEventType.CLOCK_IN, "协助老员工打卡"),
        (AttendanceEventType.BREAK_START, "协助老员工开始休息"),
        (AttendanceEventType.BREAK_END, "协助老员工结束休息"),
        (AttendanceEventType.CLOCK_OUT, "协助老员工下班"),
    ]:
        res = await use_case.execute(
            s.manager,
            ProxyClockAttendanceCommand(
                employee_id=s.madrid_employee.id,
                event_type=ev_type,
                reason=reason,
                work_mode=WorkMode.ONSITE,
            ),
        )
        assert res.event.source == AttendanceSource.MANAGER_CORRECTION
        assert res.event.recorded_by_user_id == s.manager.user_id
        assert res.event.correction_reason == reason
        assert res.event.retention_until >= res.event.occurred_at_utc + timedelta(days=365 * 4)

    assert len(att_repo.events) == 4


@pytest.mark.asyncio
async def test_proxy_clock_rbac_and_scope_isolation() -> None:
    s = make_retail_scenario()
    att_repo = _InMemoryAttendanceRepo()
    emp_repo = _InMemoryEmployeeRepo([s.madrid_employee, s.barcelona_employee])
    store_repo = _InMemoryStoreRepo([s.madrid_store, s.barcelona_store])

    use_case = ProxyClockAttendanceUseCase(
        att_repo,  # type: ignore[arg-type]
        emp_repo,  # type: ignore[arg-type]
        store_repo,  # type: ignore[arg-type]
        utc_now=lambda: datetime(2026, 12, 9, 8, 0, tzinfo=UTC),
    )

    # Employee & Accountant forbidden
    for forbidden_principal in (s.employee, s.accountant):
        with pytest.raises(ForbiddenScopeError):
            await use_case.execute(
                forbidden_principal,
                ProxyClockAttendanceCommand(
                    employee_id=s.madrid_employee.id,
                    event_type=AttendanceEventType.CLOCK_IN,
                    reason="现场无信号",
                ),
            )

    # Store manager cannot proxy-clock employee in another store/department
    with pytest.raises(ForbiddenScopeError):
        await use_case.execute(
            s.manager,
            ProxyClockAttendanceCommand(
                employee_id=s.barcelona_employee.id,
                event_type=AttendanceEventType.CLOCK_IN,
                reason="现场无信号",
            ),
        )

    # Owner and HR can proxy-clock any store in the tenant
    res = await use_case.execute(
        s.hr,
        ProxyClockAttendanceCommand(
            employee_id=s.barcelona_employee.id,
            event_type=AttendanceEventType.CLOCK_IN,
            reason="现场无信号",
        ),
    )
    assert res.employee.id == s.barcelona_employee.id
    assert res.store.id == s.barcelona_store.id


@pytest.mark.asyncio
async def test_proxy_clock_validates_reason_state_and_employee_status() -> None:
    s = make_retail_scenario()
    terminated = make_employee(
        tenant_id=s.tenant.id,
        primary_store_id=s.madrid_store.id,
        employment_status=EmploymentStatus.TERMINATED,
    )
    att_repo = _InMemoryAttendanceRepo()
    emp_repo = _InMemoryEmployeeRepo([s.madrid_employee, terminated])
    store_repo = _InMemoryStoreRepo([s.madrid_store])

    use_case = ProxyClockAttendanceUseCase(
        att_repo,  # type: ignore[arg-type]
        emp_repo,  # type: ignore[arg-type]
        store_repo,  # type: ignore[arg-type]
        utc_now=lambda: utc_dt(2026, 12, 9, 8, 0),
    )

    # Blank reason rejected
    with pytest.raises(ValidationDomainError, match="reason"):
        await use_case.execute(
            s.owner,
            ProxyClockAttendanceCommand(
                employee_id=s.madrid_employee.id,
                event_type=AttendanceEventType.CLOCK_IN,
                reason=" ",
            ),
        )

    # Cannot clock_out when not clocked in
    with pytest.raises(ValidationDomainError):
        await use_case.execute(
            s.owner,
            ProxyClockAttendanceCommand(
                employee_id=s.madrid_employee.id,
                event_type=AttendanceEventType.CLOCK_OUT,
                reason="协助老员工",
            ),
        )

    # Terminated employee rejected
    with pytest.raises(FrozenRecordError):
        await use_case.execute(
            s.owner,
            ProxyClockAttendanceCommand(
                employee_id=terminated.id,
                event_type=AttendanceEventType.CLOCK_IN,
                reason="协助老员工",
            ),
        )

    # Unknown employee returns EntityNotFoundError
    with pytest.raises(EntityNotFoundError):
        await use_case.execute(
            s.owner,
            ProxyClockAttendanceCommand(
                employee_id=s.barcelona_employee.id,
                event_type=AttendanceEventType.CLOCK_IN,
                reason="协助老员工",
            ),
        )
