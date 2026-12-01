from datetime import UTC, date, datetime, timedelta
from unittest.mock import AsyncMock
from uuid import uuid4

from sqlalchemy import create_engine
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Session

from app.infrastructure.models import LeaveRequestModel
from app.infrastructure.repositories import SqlAlchemyLeaveRepository


async def test_approved_leave_query_limits_reads_to_roster_and_inclusive_dates() -> None:
    monday, sunday = date(2026, 11, 30), date(2026, 12, 6)
    before, after = monday - timedelta(days=1), sunday + timedelta(days=1)
    tenant, employee, visitor, store = uuid4(), uuid4(), uuid4(), uuid4()
    now = datetime.now(UTC)
    engine = create_engine("sqlite://")
    LeaveRequestModel.__table__.create(engine)
    with Session(engine) as session:
        expected = []
        for emp, org, start, end, status, deleted, visible in [
            (employee, tenant, before, monday, "approved", None, True),
            (visitor, tenant, sunday, after, "approved", None, True),
            (employee, tenant, before, after, "approved", None, True),
            (employee, tenant, before, before, "approved", None, False),
            (employee, tenant, after, after, "approved", None, False),
            (employee, tenant, monday, sunday, "pending_hr", None, False),
            (employee, tenant, monday, sunday, "approved", now, False),
            (employee, uuid4(), monday, sunday, "approved", None, False),
            (uuid4(), tenant, monday, sunday, "approved", None, False),
        ]:
            leave_id = uuid4()
            session.add(LeaveRequestModel(
                id=leave_id, employee_id=emp, tenant_id=org, store_id=store,
                start_date=start, end_date=end, status=status, deleted_at=deleted,
                leave_type="vacation", natural_days=(end - start).days + 1,
                requested_by_user_id=uuid4(), retention_until=now, created_at=now, updated_at=now,
            ))
            if visible:
                expected.append((start, leave_id))
        async_session = AsyncMock(spec=AsyncSession)
        async_session.execute.side_effect = session.execute
        repo = SqlAlchemyLeaveRepository(async_session)
        assert await repo.list_approved_overlapping(
            tenant, frozenset(), start_date=monday, end_date=sunday
        ) == []
        async_session.execute.assert_not_awaited()
        result = await repo.list_approved_overlapping(
            tenant, frozenset({employee, visitor}), start_date=monday, end_date=sunday
        )
        async_session.execute.assert_awaited_once()
        expected.sort(key=lambda item: (-item[0].toordinal(), item[1]))
        assert [row.id for row in result] == [leave_id for _, leave_id in expected]
