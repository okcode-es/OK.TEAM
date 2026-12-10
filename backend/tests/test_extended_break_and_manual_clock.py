"""Tests for automatic extended-break absorption on late clock-out and manual clock timestamps."""

from __future__ import annotations

from datetime import UTC, date, datetime
from decimal import Decimal
from uuid import uuid4

from app.domain.attendance import (
    EXTENDED_BREAK_REASON,
    AttendanceEvent,
    AttendanceEventType,
    AttendanceSource,
    SegmentType,
    WorkMode,
    compute_attendance_retention_until,
    evaluate_attendance_ledger,
    fold_attendance_events,
)
from app.domain.dashboard import build_today_clock_segments
from app.domain.employees import WorkScheduleType


def _ev(
    *,
    tenant_id,
    store_id,
    employee_id,
    event_type: AttendanceEventType,
    occurred_at_utc: datetime,
) -> AttendanceEvent:
    return AttendanceEvent(
        id=uuid4(),
        tenant_id=tenant_id,
        store_id=store_id,
        employee_id=employee_id,
        event_type=event_type,
        occurred_at_utc=occurred_at_utc,
        store_timezone="Europe/Madrid",
        source=AttendanceSource.WEB,
        recorded_by_user_id=uuid4(),
        recorded_at_utc=occurred_at_utc,
        work_mode=WorkMode.ONSITE,
        retention_until=compute_attendance_retention_until(occurred_at_utc),
    )


def test_late_clock_out_absorbs_excess_into_extended_break() -> None:
    """08:00-17:20 with 60m break on 8h target -> 80m break (+20m extended_break), 480m net."""
    t_id, s_id, e_id = uuid4(), uuid4(), uuid4()
    # Europe/Madrid in December is CET (UTC+1): 08:00 local = 07:00 UTC, 17:20 local = 16:20 UTC
    events = [
        _ev(
            tenant_id=t_id,
            store_id=s_id,
            employee_id=e_id,
            event_type=AttendanceEventType.CLOCK_IN,
            occurred_at_utc=datetime(2026, 12, 10, 7, 0, tzinfo=UTC),
        ),
        _ev(
            tenant_id=t_id,
            store_id=s_id,
            employee_id=e_id,
            event_type=AttendanceEventType.BREAK_START,
            occurred_at_utc=datetime(2026, 12, 10, 11, 0, tzinfo=UTC),
        ),
        _ev(
            tenant_id=t_id,
            store_id=s_id,
            employee_id=e_id,
            event_type=AttendanceEventType.BREAK_END,
            occurred_at_utc=datetime(2026, 12, 10, 12, 0, tzinfo=UTC),
        ),
        _ev(
            tenant_id=t_id,
            store_id=s_id,
            employee_id=e_id,
            event_type=AttendanceEventType.CLOCK_OUT,
            occurred_at_utc=datetime(2026, 12, 10, 16, 20, tzinfo=UTC),
        ),
    ]

    report = evaluate_attendance_ledger(
        employee_id=e_id,
        events=events,
        birth_date=date(1992, 5, 1),
        work_schedule_type=WorkScheduleType.FULL_TIME,
        contracted_weekly_hours=Decimal("40.00"),
        target_daily_minutes=480,
    )

    assert len(report.sessions) == 1
    sess = report.sessions[0]
    assert sess.net_minutes == 480
    assert sess.net_hours == Decimal("8.00")
    assert sess.break_minutes == 80
    assert sess.extended_break_minutes == 20
    assert sess.extended_break_reason == EXTENDED_BREAK_REASON

    # Segments reflect 4h work + 80m break (12:00-13:20 local) + 4h work
    assert len(sess.segments) == 3
    assert sess.segments[0].type == SegmentType.WORK
    assert sess.segments[0].duration_minutes == 240
    assert sess.segments[1].type == SegmentType.BREAK
    assert sess.segments[1].duration_minutes == 80
    assert sess.segments[1].end_at == datetime(2026, 12, 10, 12, 20, tzinfo=UTC)
    assert sess.segments[2].type == SegmentType.WORK
    assert sess.segments[2].start_at == datetime(2026, 12, 10, 12, 20, tzinfo=UTC)
    assert sess.segments[2].duration_minutes == 240

    assert len(report.daily_summaries) == 1
    summary = report.daily_summaries[0]
    assert summary.total_net_minutes == 480
    assert summary.total_break_minutes == 80
    assert summary.total_extended_break_minutes == 20
    assert summary.extended_break_reason == EXTENDED_BREAK_REASON

    # Dashboard today_segments stays consistent with folded extended break
    today_segs = build_today_clock_segments(
        e_id,
        events,
        date(2026, 12, 10),
        datetime(2026, 12, 10, 17, 0, tzinfo=UTC),
        target_daily_minutes=480,
    )
    assert len(today_segs) == 3
    assert today_segs[1].kind == "break"
    assert today_segs[1].duration_minutes == 80


def test_on_time_clock_out_has_zero_extended_break() -> None:
    """08:00-17:00 with 60m break on 8h target -> 60m break, 0 extended break."""
    t_id, s_id, e_id = uuid4(), uuid4(), uuid4()
    events = [
        _ev(
            tenant_id=t_id,
            store_id=s_id,
            employee_id=e_id,
            event_type=AttendanceEventType.CLOCK_IN,
            occurred_at_utc=datetime(2026, 12, 10, 7, 0, tzinfo=UTC),
        ),
        _ev(
            tenant_id=t_id,
            store_id=s_id,
            employee_id=e_id,
            event_type=AttendanceEventType.BREAK_START,
            occurred_at_utc=datetime(2026, 12, 10, 11, 0, tzinfo=UTC),
        ),
        _ev(
            tenant_id=t_id,
            store_id=s_id,
            employee_id=e_id,
            event_type=AttendanceEventType.BREAK_END,
            occurred_at_utc=datetime(2026, 12, 10, 12, 0, tzinfo=UTC),
        ),
        _ev(
            tenant_id=t_id,
            store_id=s_id,
            employee_id=e_id,
            event_type=AttendanceEventType.CLOCK_OUT,
            occurred_at_utc=datetime(2026, 12, 10, 16, 0, tzinfo=UTC),
        ),
    ]

    sessions = fold_attendance_events(e_id, events, target_daily_minutes=480)
    assert len(sessions) == 1
    assert sessions[0].net_minutes == 480
    assert sessions[0].break_minutes == 60
    assert sessions[0].extended_break_minutes == 0
    assert sessions[0].extended_break_reason is None


def test_no_manual_break_late_clock_out_inserts_extended_break_segment() -> None:
    """08:00-17:20 without break punch on 8h target -> 80m extended break, 480m net."""
    t_id, s_id, e_id = uuid4(), uuid4(), uuid4()
    events = [
        _ev(
            tenant_id=t_id,
            store_id=s_id,
            employee_id=e_id,
            event_type=AttendanceEventType.CLOCK_IN,
            occurred_at_utc=datetime(2026, 12, 10, 7, 0, tzinfo=UTC),
        ),
        _ev(
            tenant_id=t_id,
            store_id=s_id,
            employee_id=e_id,
            event_type=AttendanceEventType.CLOCK_OUT,
            occurred_at_utc=datetime(2026, 12, 10, 16, 20, tzinfo=UTC),
        ),
    ]

    sessions = fold_attendance_events(e_id, events, target_daily_minutes=480)
    assert len(sessions) == 1
    sess = sessions[0]
    assert sess.net_minutes == 480
    assert sess.break_minutes == 80
    assert sess.extended_break_minutes == 80
    assert sess.extended_break_reason == EXTENDED_BREAK_REASON
    assert [s.type for s in sess.segments] == [
        SegmentType.WORK,
        SegmentType.BREAK,
        SegmentType.WORK,
    ]
    assert sess.segments[1].duration_minutes == 80


def test_split_shift_caps_combined_daily_net_and_records_extended_break() -> None:
    """Split shift 09:00-13:00 (4h) + 14:00-18:20 (4h20m) -> 20m extended break on 2nd session."""
    t_id, s_id, e_id = uuid4(), uuid4(), uuid4()
    events = [
        _ev(
            tenant_id=t_id,
            store_id=s_id,
            employee_id=e_id,
            event_type=AttendanceEventType.CLOCK_IN,
            occurred_at_utc=datetime(2026, 12, 10, 8, 0, tzinfo=UTC),
        ),
        _ev(
            tenant_id=t_id,
            store_id=s_id,
            employee_id=e_id,
            event_type=AttendanceEventType.CLOCK_OUT,
            occurred_at_utc=datetime(2026, 12, 10, 12, 0, tzinfo=UTC),
        ),
        _ev(
            tenant_id=t_id,
            store_id=s_id,
            employee_id=e_id,
            event_type=AttendanceEventType.CLOCK_IN,
            occurred_at_utc=datetime(2026, 12, 10, 13, 0, tzinfo=UTC),
        ),
        _ev(
            tenant_id=t_id,
            store_id=s_id,
            employee_id=e_id,
            event_type=AttendanceEventType.CLOCK_OUT,
            occurred_at_utc=datetime(2026, 12, 10, 17, 20, tzinfo=UTC),
        ),
    ]

    sessions = fold_attendance_events(e_id, events, target_daily_minutes=480)
    assert len(sessions) == 2
    assert sessions[0].net_minutes == 240
    assert sessions[0].extended_break_minutes == 0
    assert sessions[1].net_minutes == 240
    assert sessions[1].extended_break_minutes == 20
    assert sessions[1].extended_break_reason == EXTENDED_BREAK_REASON
