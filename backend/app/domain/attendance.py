"""Domain entities, ledger folding, state machine, and Spanish labor law engine.

Pure Python standard library only (enforced by scripts/check_domain_purity.py).
"""

from __future__ import annotations

from collections import defaultdict
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta, tzinfo
from decimal import Decimal
from enum import StrEnum
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from app.domain.break_policies import (
    BreakMode,
    BreakTrackingMode,
    EffectiveBreakPolicy,
    parse_hhmm_minutes,
)
from app.domain.employees import (
    STATUTORY_MAX_WEEKLY_HOURS,
    STATUTORY_RETENTION_YEARS,
    WorkScheduleType,
)
from app.domain.organization import ConflictError, ValidationDomainError

ADULT_DAILY_MAX_HOURS = Decimal("9.00")
MINOR_DAILY_MAX_HOURS = Decimal("8.00")
MIN_INTER_SHIFT_REST_SECONDS = 12 * 3600
ADULT_CONTINUOUS_THRESHOLD_MINUTES = 360  # 6.00h
ADULT_REQUIRED_BREAK_MINUTES = 15
MINOR_CONTINUOUS_THRESHOLD_MINUTES = 270  # 4.50h
MINOR_REQUIRED_BREAK_MINUTES = 30
ANNUAL_OVERTIME_WARNING_HOURS = Decimal("60.00")
ANNUAL_OVERTIME_MAX_HOURS = Decimal("80.00")
MAX_MANUAL_SHIFT_DURATION = timedelta(hours=16)


class AttendanceEventType(StrEnum):
    CLOCK_IN = "clock_in"
    BREAK_START = "break_start"
    BREAK_END = "break_end"
    CLOCK_OUT = "clock_out"
    CORRECTION = "correction"


class CorrectedEventType(StrEnum):
    CLOCK_IN = "clock_in"
    BREAK_START = "break_start"
    BREAK_END = "break_end"
    CLOCK_OUT = "clock_out"
    VOID = "void"


class AttendanceSource(StrEnum):
    WEB = "web"
    KIOSK = "kiosk"
    MANAGER_CORRECTION = "manager_correction"


class WorkMode(StrEnum):
    ONSITE = "onsite"
    REMOTE = "remote"


class SegmentType(StrEnum):
    WORK = "work"
    BREAK = "break"


class AttendanceDayReviewStatus(StrEnum):
    SUBMITTED = "submitted"
    APPROVED = "approved"


class AlertSeverity(StrEnum):
    WARNING = "warning"
    VIOLATION = "violation"


class AlertCode(StrEnum):
    DAILY_MAX_EXCEEDED = "DAILY_MAX_EXCEEDED"
    INTER_SHIFT_REST_VIOLATION = "INTER_SHIFT_REST_VIOLATION"
    MISSING_CONTINUOUS_BREAK = "MISSING_CONTINUOUS_BREAK"
    WEEKLY_OVERTIME = "WEEKLY_OVERTIME"
    PART_TIME_OVERTIME_PROHIBITED = "PART_TIME_OVERTIME_PROHIBITED"
    ANNUAL_OVERTIME_WARNING = "ANNUAL_OVERTIME_WARNING"
    ANNUAL_OVERTIME_EXCEEDED = "ANNUAL_OVERTIME_EXCEEDED"


class _ShiftState(StrEnum):
    NOT_CLOCKED_IN = "not_clocked_in"
    WORKING = "working"
    ON_BREAK = "on_break"


@dataclass(frozen=True, slots=True)
class AttendanceEvent:
    id: UUID
    tenant_id: UUID
    store_id: UUID
    employee_id: UUID
    event_type: AttendanceEventType
    occurred_at_utc: datetime
    store_timezone: str
    source: AttendanceSource
    recorded_by_user_id: UUID
    recorded_at_utc: datetime
    retention_until: datetime
    supersedes_event_id: UUID | None = None
    corrected_event_type: CorrectedEventType | None = None
    correction_reason: str = ""
    work_mode: WorkMode = WorkMode.ONSITE


@dataclass(frozen=True, slots=True)
class ComplianceAlert:
    code: AlertCode
    severity: AlertSeverity
    employee_id: UUID
    local_date: date
    message: str
    actual_value: Decimal | None = None
    limit_value: Decimal | None = None


@dataclass(frozen=True, slots=True)
class AttendanceSegment:
    type: SegmentType
    start_at: datetime
    end_at: datetime | None
    duration_minutes: int
    is_paid: bool


@dataclass(frozen=True, slots=True)
class AttendanceDayReview:
    id: UUID
    tenant_id: UUID
    employee_id: UUID
    store_id: UUID
    local_date: date
    status: AttendanceDayReviewStatus
    reviewed_by_user_id: UUID
    reviewed_at_utc: datetime
    note: str
    created_at: datetime
    updated_at: datetime


EXTENDED_BREAK_REASON = "extended_break"


@dataclass(frozen=True, slots=True)
class WorkSession:
    employee_id: UUID
    store_id: UUID
    store_timezone: str
    local_date: date
    clock_in_utc: datetime
    clock_out_utc: datetime | None
    break_minutes: int
    net_minutes: int
    net_hours: Decimal
    has_corrections: bool
    is_open: bool
    has_open_break: bool
    source_event_ids: tuple[UUID, ...]
    paid_break_minutes: int = 0
    auto_deducted_break_minutes: int = 0
    extended_break_minutes: int = 0
    extended_break_reason: str | None = None
    segments: tuple[AttendanceSegment, ...] = ()


@dataclass(frozen=True, slots=True)
class DailyAttendanceSummary:
    employee_id: UUID
    store_id: UUID
    store_timezone: str
    local_date: date
    sessions: tuple[WorkSession, ...]
    total_break_minutes: int
    total_net_minutes: int
    total_net_hours: Decimal
    has_corrections: bool
    alerts: tuple[ComplianceAlert, ...]
    total_paid_break_minutes: int = 0
    total_auto_deducted_break_minutes: int = 0
    total_extended_break_minutes: int = 0
    extended_break_reason: str | None = None
    segments: tuple[AttendanceSegment, ...] = ()
    planned_minutes: int = 0
    is_locked: bool = False
    daily_limit_minutes: int = 540
    review_status: AttendanceDayReviewStatus | None = None


@dataclass(frozen=True, slots=True)
class AttendanceLedgerReport:
    employee_id: UUID
    daily_summaries: tuple[DailyAttendanceSummary, ...]
    sessions: tuple[WorkSession, ...]
    total_net_hours: Decimal
    regular_hours: Decimal
    overtime_hours: Decimal
    annual_overtime_hours: Decimal
    alerts: tuple[ComplianceAlert, ...]


@dataclass(frozen=True, slots=True)
class _EffectivePunch:
    event_id: UUID
    store_id: UUID
    store_timezone: str
    punch_type: AttendanceEventType
    occurred_at_utc: datetime
    recorded_at_utc: datetime
    is_corrected: bool


def _last_sunday_of_month(year: int, month: int) -> date:
    next_month = date(year + 1, 1, 1) if month == 12 else date(year, month + 1, 1)
    last_day = next_month - timedelta(days=1)
    # weekday(): Monday=0 .. Sunday=6
    offset = (last_day.weekday() + 1) % 7
    return last_day - timedelta(days=offset)


class _SpainFallbackTz(tzinfo):
    """Pure-stdlib EU/Spain DST fallback with PEP-495 fold semantics when tzdata is absent."""

    def __init__(self, name: str, std_hours: int) -> None:
        self._name = name
        self._std = timedelta(hours=std_hours)
        self._dst = timedelta(hours=1)

    @staticmethod
    def _dst_bounds_utc(year: int) -> tuple[datetime, datetime]:
        spring_utc = datetime.combine(
            _last_sunday_of_month(year, 3), datetime.min.time()
        ) + timedelta(hours=1)
        autumn_utc = datetime.combine(
            _last_sunday_of_month(year, 10), datetime.min.time()
        ) + timedelta(hours=1)
        return spring_utc, autumn_utc

    def _is_utc_dst(self, utc_naive: datetime) -> bool:
        spring_utc, autumn_utc = self._dst_bounds_utc(utc_naive.year)
        return spring_utc <= utc_naive < autumn_utc

    def fromutc(self, dt: datetime) -> datetime:
        utc_naive = dt.replace(tzinfo=None)
        is_dst = self._is_utc_dst(utc_naive)
        offset = self._std + (self._dst if is_dst else timedelta(0))
        local_dt = (utc_naive + offset).replace(tzinfo=self)
        _, autumn_utc = self._dst_bounds_utc(utc_naive.year)
        if not is_dst and autumn_utc <= utc_naive < autumn_utc + self._dst:
            return local_dt.replace(fold=1)
        return local_dt

    def utcoffset(self, dt: datetime | None) -> timedelta:
        if dt is None:
            return self._std
        if dt.tzinfo is not self and dt.tzinfo is not None:
            utc_naive = dt.astimezone(UTC).replace(tzinfo=None)
            return self._std + (self._dst if self._is_utc_dst(utc_naive) else timedelta(0))
        local_naive = dt.replace(tzinfo=None)
        spring_utc, autumn_utc = self._dst_bounds_utc(local_naive.year)
        spring_local = spring_utc + self._std
        autumn_local_start = autumn_utc + self._std
        autumn_local_end = autumn_local_start + self._dst
        if local_naive < spring_local:
            is_dst = False
        elif local_naive < autumn_local_start:
            is_dst = True
        elif local_naive < autumn_local_end:
            is_dst = dt.fold == 0
        else:
            is_dst = False
        return self._std + (self._dst if is_dst else timedelta(0))

    def dst(self, dt: datetime | None) -> timedelta:
        return self.utcoffset(dt) - self._std

    def tzname(self, dt: datetime | None) -> str:
        return self._name


_FALLBACK_TZS: dict[str, tzinfo] = {
    "UTC": UTC,
    "Europe/Madrid": _SpainFallbackTz("Europe/Madrid", 1),
    "Africa/Ceuta": _SpainFallbackTz("Africa/Ceuta", 1),
    "Atlantic/Canary": _SpainFallbackTz("Atlantic/Canary", 0),
}


def resolve_timezone(tz_name: str) -> tzinfo:
    """Resolve IANA timezone via zoneinfo, with pure-stdlib Spain fallback if tzdata missing."""
    try:
        return ZoneInfo(tz_name)
    except ZoneInfoNotFoundError as exc:
        if tz_name in _FALLBACK_TZS:
            return _FALLBACK_TZS[tz_name]
        raise ValidationDomainError(f"Invalid IANA timezone: '{tz_name}'") from exc


def compute_attendance_retention_until(occurred_at_utc: datetime) -> datetime:
    """Compute statutory 4-year retention expiry in UTC (leap-day safe, RDL 8/2019)."""
    utc_dt = occurred_at_utc.astimezone(UTC)
    target_year = utc_dt.year + STATUTORY_RETENTION_YEARS
    try:
        return utc_dt.replace(year=target_year)
    except ValueError:
        return utc_dt.replace(year=target_year, day=28)


def is_minor_on_date(birth_date: date | None, work_date: date) -> bool:
    """Return True when employee is strictly under 18 years old on work_date."""
    if birth_date is None:
        return False
    age = work_date.year - birth_date.year - (
        (work_date.month, work_date.day) < (birth_date.month, birth_date.day)
    )
    return age < 18


def _minutes_to_hours(minutes: int) -> Decimal:
    return (Decimal(minutes) / Decimal(60)).quantize(Decimal("0.01"))


def _resolve_effective_punches(events: list[AttendanceEvent]) -> list[_EffectivePunch]:
    """Resolve raw + correction events (including void) into chronological effective punches."""
    superseded_ids: set[UUID] = {
        e.supersedes_event_id
        for e in events
        if e.event_type == AttendanceEventType.CORRECTION and e.supersedes_event_id is not None
    }

    effective: list[_EffectivePunch] = []
    for event in events:
        if event.id in superseded_ids:
            continue

        if event.event_type == AttendanceEventType.CORRECTION:
            if event.corrected_event_type is None:
                raise ValidationDomainError(
                    "Correction event must specify corrected_event_type"
                )
            if event.corrected_event_type == CorrectedEventType.VOID:
                continue
            punch_type = AttendanceEventType(event.corrected_event_type.value)
            effective.append(
                _EffectivePunch(
                    event_id=event.id,
                    store_id=event.store_id,
                    store_timezone=event.store_timezone,
                    punch_type=punch_type,
                    occurred_at_utc=event.occurred_at_utc.astimezone(UTC),
                    recorded_at_utc=event.recorded_at_utc.astimezone(UTC),
                    is_corrected=True,
                )
            )
        else:
            effective.append(
                _EffectivePunch(
                    event_id=event.id,
                    store_id=event.store_id,
                    store_timezone=event.store_timezone,
                    punch_type=event.event_type,
                    occurred_at_utc=event.occurred_at_utc.astimezone(UTC),
                    recorded_at_utc=event.recorded_at_utc.astimezone(UTC),
                    is_corrected=False,
                )
            )

    effective.sort(key=lambda p: (p.occurred_at_utc, p.recorded_at_utc, str(p.event_id)))
    return effective


def _compute_auto_deduct_minutes(
    clock_in_utc: datetime,
    clock_out_utc: datetime,
    store_timezone: str,
    gross_minutes: int,
    break_policy: EffectiveBreakPolicy,
) -> int:
    if break_policy.break_mode == BreakMode.FIXED_DURATION:
        return min(gross_minutes, break_policy.duration_minutes or 0)

    if not break_policy.windows:
        return 0

    tz = resolve_timezone(store_timezone)
    local_in_date = clock_in_utc.astimezone(tz).date()
    local_out_date = clock_out_utc.astimezone(tz).date()
    overlap_mins = 0
    cursor = local_in_date
    while cursor <= local_out_date:
        for window in break_policy.windows:
            s_min = parse_hhmm_minutes(window.start)
            e_min = parse_hhmm_minutes(window.end)
            w_start_utc = datetime(
                cursor.year, cursor.month, cursor.day, s_min // 60, s_min % 60, tzinfo=tz
            ).astimezone(UTC)
            w_end_utc = datetime(
                cursor.year, cursor.month, cursor.day, e_min // 60, e_min % 60, tzinfo=tz
            ).astimezone(UTC)
            ov_start = max(clock_in_utc, w_start_utc)
            ov_end = min(clock_out_utc, w_end_utc)
            if ov_end > ov_start:
                overlap_mins += int((ov_end - ov_start).total_seconds()) // 60
        cursor += timedelta(days=1)

    return min(gross_minutes, overlap_mins)


def _build_auto_deduct_segments(
    clock_in_utc: datetime,
    clock_out_utc: datetime,
    store_timezone: str,
    gross_minutes: int,
    auto_deducted_mins: int,
    break_policy: EffectiveBreakPolicy,
) -> tuple[AttendanceSegment, ...]:
    """Split a closed shift without manual breaks into chronological WORK/BREAK segments."""
    if break_policy.break_mode == BreakMode.FIXED_WINDOW and break_policy.windows:
        tz = resolve_timezone(store_timezone)
        local_in_date = clock_in_utc.astimezone(tz).date()
        local_out_date = clock_out_utc.astimezone(tz).date()
        raw_overlaps: list[tuple[datetime, datetime]] = []
        cursor = local_in_date
        while cursor <= local_out_date:
            for window in break_policy.windows:
                s_min = parse_hhmm_minutes(window.start)
                e_min = parse_hhmm_minutes(window.end)
                w_start_utc = datetime(
                    cursor.year, cursor.month, cursor.day, s_min // 60, s_min % 60, tzinfo=tz
                ).astimezone(UTC)
                w_end_utc = datetime(
                    cursor.year, cursor.month, cursor.day, e_min // 60, e_min % 60, tzinfo=tz
                ).astimezone(UTC)
                ov_start = max(clock_in_utc, w_start_utc)
                ov_end = min(clock_out_utc, w_end_utc)
                if ov_end > ov_start:
                    raw_overlaps.append((ov_start, ov_end))
            cursor += timedelta(days=1)

        if raw_overlaps:
            raw_overlaps.sort(key=lambda iv: (iv[0], iv[1]))
            merged: list[tuple[datetime, datetime]] = [raw_overlaps[0]]
            for ov_start, ov_end in raw_overlaps[1:]:
                prev_start, prev_end = merged[-1]
                if ov_start <= prev_end:
                    merged[-1] = (prev_start, max(prev_end, ov_end))
                else:
                    merged.append((ov_start, ov_end))

            segments: list[AttendanceSegment] = []
            cursor_utc = clock_in_utc
            for ov_start, ov_end in merged:
                if ov_start > cursor_utc:
                    work_mins = max(0, int((ov_start - cursor_utc).total_seconds()) // 60)
                    segments.append(
                        AttendanceSegment(
                            type=SegmentType.WORK,
                            start_at=cursor_utc,
                            end_at=ov_start,
                            duration_minutes=work_mins,
                            is_paid=True,
                        )
                    )
                brk_mins = max(0, int((ov_end - ov_start).total_seconds()) // 60)
                segments.append(
                    AttendanceSegment(
                        type=SegmentType.BREAK,
                        start_at=ov_start,
                        end_at=ov_end,
                        duration_minutes=brk_mins,
                        is_paid=break_policy.is_paid,
                    )
                )
                cursor_utc = ov_end
            if clock_out_utc > cursor_utc:
                work_mins = max(0, int((clock_out_utc - cursor_utc).total_seconds()) // 60)
                segments.append(
                    AttendanceSegment(
                        type=SegmentType.WORK,
                        start_at=cursor_utc,
                        end_at=clock_out_utc,
                        duration_minutes=work_mins,
                        is_paid=True,
                    )
                )
            return tuple(segments)

    if break_policy.break_mode == BreakMode.FIXED_DURATION:
        if auto_deducted_mins >= gross_minutes:
            return (
                AttendanceSegment(
                    type=SegmentType.BREAK,
                    start_at=clock_in_utc,
                    end_at=clock_out_utc,
                    duration_minutes=auto_deducted_mins,
                    is_paid=break_policy.is_paid,
                ),
            )
        before_mins = (gross_minutes - auto_deducted_mins) // 2
        after_mins = gross_minutes - auto_deducted_mins - before_mins
        break_start = clock_in_utc + timedelta(minutes=before_mins)
        break_end = break_start + timedelta(minutes=auto_deducted_mins)
        segments = []
        if before_mins > 0:
            segments.append(
                AttendanceSegment(
                    type=SegmentType.WORK,
                    start_at=clock_in_utc,
                    end_at=break_start,
                    duration_minutes=before_mins,
                    is_paid=True,
                )
            )
        segments.append(
            AttendanceSegment(
                type=SegmentType.BREAK,
                start_at=break_start,
                end_at=break_end,
                duration_minutes=auto_deducted_mins,
                is_paid=break_policy.is_paid,
            )
        )
        if after_mins > 0:
            segments.append(
                AttendanceSegment(
                    type=SegmentType.WORK,
                    start_at=break_end,
                    end_at=clock_out_utc,
                    duration_minutes=after_mins,
                    is_paid=True,
                )
            )
        return tuple(segments)

    return (
        AttendanceSegment(
            type=SegmentType.WORK,
            start_at=clock_in_utc,
            end_at=clock_out_utc,
            duration_minutes=gross_minutes,
            is_paid=True,
        ),
    )


def _apply_extended_break_to_segments(
    segments: tuple[AttendanceSegment, ...],
    clock_in_utc: datetime,
    clock_out_utc: datetime,
    extended_mins: int,
) -> tuple[AttendanceSegment, ...]:
    """Fold excess minutes beyond daily target into break segments."""
    if extended_mins <= 0:
        return segments

    seg_list = list(segments)
    brk_indices = [idx for idx, s in enumerate(seg_list) if s.type == SegmentType.BREAK]
    if brk_indices:
        brk_idx = brk_indices[-1]
        brk_seg = seg_list[brk_idx]
        if (
            brk_idx + 1 < len(seg_list)
            and seg_list[brk_idx + 1].type == SegmentType.WORK
            and brk_seg.end_at is not None
            and seg_list[brk_idx + 1].end_at is not None
            and extended_mins <= seg_list[brk_idx + 1].duration_minutes
        ):
            next_seg = seg_list[brk_idx + 1]
            new_brk_end = brk_seg.end_at + timedelta(minutes=extended_mins)
            seg_list[brk_idx] = AttendanceSegment(
                type=SegmentType.BREAK,
                start_at=brk_seg.start_at,
                end_at=new_brk_end,
                duration_minutes=brk_seg.duration_minutes + extended_mins,
                is_paid=brk_seg.is_paid,
            )
            remaining_work = next_seg.duration_minutes - extended_mins
            if remaining_work > 0:
                seg_list[brk_idx + 1] = AttendanceSegment(
                    type=SegmentType.WORK,
                    start_at=new_brk_end,
                    end_at=next_seg.end_at,
                    duration_minutes=remaining_work,
                    is_paid=True,
                )
            else:
                seg_list.pop(brk_idx + 1)
            return tuple(seg_list)

        # Fallback: trim work segments from the end and add extended_mins to the last break
        to_trim = extended_mins
        for idx in range(len(seg_list) - 1, -1, -1):
            if to_trim <= 0:
                break
            cur = seg_list[idx]
            if cur.type != SegmentType.WORK:
                continue
            cut = min(cur.duration_minutes, to_trim)
            new_dur = cur.duration_minutes - cut
            to_trim -= cut
            if new_dur > 0:
                seg_list[idx] = AttendanceSegment(
                    type=SegmentType.WORK,
                    start_at=cur.start_at,
                    end_at=cur.end_at,
                    duration_minutes=new_dur,
                    is_paid=True,
                )
            else:
                seg_list[idx] = AttendanceSegment(
                    type=SegmentType.WORK,
                    start_at=cur.start_at,
                    end_at=cur.start_at,
                    duration_minutes=0,
                    is_paid=True,
                )
        seg_list[brk_idx] = AttendanceSegment(
            type=SegmentType.BREAK,
            start_at=brk_seg.start_at,
            end_at=brk_seg.end_at,
            duration_minutes=brk_seg.duration_minutes + extended_mins,
            is_paid=brk_seg.is_paid,
        )
        return tuple(s for s in seg_list if s.type == SegmentType.BREAK or s.duration_minutes > 0)

    # No existing break segment: insert a centered break segment of extended_mins
    gross_mins = max(0, int((clock_out_utc - clock_in_utc).total_seconds()) // 60)
    work_mins = max(0, gross_mins - extended_mins)
    first_work = work_mins // 2
    second_work = work_mins - first_work
    b_start = clock_in_utc + timedelta(minutes=first_work)
    b_end = b_start + timedelta(minutes=extended_mins)
    out: list[AttendanceSegment] = []
    if first_work > 0:
        out.append(
            AttendanceSegment(
                type=SegmentType.WORK,
                start_at=clock_in_utc,
                end_at=b_start,
                duration_minutes=first_work,
                is_paid=True,
            )
        )
    out.append(
        AttendanceSegment(
            type=SegmentType.BREAK,
            start_at=b_start,
            end_at=b_end,
            duration_minutes=extended_mins,
            is_paid=False,
        )
    )
    if second_work > 0:
        out.append(
            AttendanceSegment(
                type=SegmentType.WORK,
                start_at=b_end,
                end_at=clock_out_utc,
                duration_minutes=second_work,
                is_paid=True,
            )
        )
    return tuple(out)


def fold_attendance_events(
    employee_id: UUID,
    events: list[AttendanceEvent],
    *,
    break_policy: EffectiveBreakPolicy | None = None,
    now_utc: datetime | None = None,
    target_daily_minutes: int | None = None,
) -> tuple[WorkSession, ...]:
    """Fold raw and correction events into chronological WorkSessions, enforcing state machine."""
    effective = _resolve_effective_punches(events)
    if not effective:
        return ()

    sessions: list[WorkSession] = []
    daily_net_accumulated: dict[date, int] = defaultdict(int)
    state = _ShiftState.NOT_CLOCKED_IN

    current_in: _EffectivePunch | None = None
    current_work_start: datetime | None = None
    current_break_start: datetime | None = None
    break_seconds = 0
    has_corrections = False
    event_ids: list[UUID] = []
    session_segments: list[AttendanceSegment] = []

    for punch in effective:
        if punch.punch_type == AttendanceEventType.CLOCK_IN:
            if state != _ShiftState.NOT_CLOCKED_IN:
                raise ValidationDomainError(
                    "Invalid state transition: cannot clock_in while shift is already open"
                )
            state = _ShiftState.WORKING
            current_in = punch
            current_work_start = punch.occurred_at_utc
            current_break_start = None
            break_seconds = 0
            has_corrections = punch.is_corrected
            event_ids = [punch.event_id]
            session_segments = []

        elif punch.punch_type == AttendanceEventType.BREAK_START:
            if state != _ShiftState.WORKING or current_work_start is None:
                raise ValidationDomainError(
                    "Invalid state transition: break_start requires an active working shift"
                )
            work_mins = max(
                0, int((punch.occurred_at_utc - current_work_start).total_seconds()) // 60
            )
            session_segments.append(
                AttendanceSegment(
                    type=SegmentType.WORK,
                    start_at=current_work_start,
                    end_at=punch.occurred_at_utc,
                    duration_minutes=work_mins,
                    is_paid=True,
                )
            )
            state = _ShiftState.ON_BREAK
            current_work_start = None
            current_break_start = punch.occurred_at_utc
            has_corrections = has_corrections or punch.is_corrected
            event_ids.append(punch.event_id)

        elif punch.punch_type == AttendanceEventType.BREAK_END:
            if state != _ShiftState.ON_BREAK or current_break_start is None:
                raise ValidationDomainError(
                    "Invalid state transition: break_end requires an open break"
                )
            brk_secs = int((punch.occurred_at_utc - current_break_start).total_seconds())
            break_seconds += brk_secs
            session_segments.append(
                AttendanceSegment(
                    type=SegmentType.BREAK,
                    start_at=current_break_start,
                    end_at=punch.occurred_at_utc,
                    duration_minutes=max(0, brk_secs // 60),
                    is_paid=bool(break_policy and break_policy.is_paid),
                )
            )
            current_break_start = None
            current_work_start = punch.occurred_at_utc
            state = _ShiftState.WORKING
            has_corrections = has_corrections or punch.is_corrected
            event_ids.append(punch.event_id)

        elif punch.punch_type == AttendanceEventType.CLOCK_OUT:
            if state == _ShiftState.ON_BREAK:
                raise ValidationDomainError(
                    "Invalid state transition: cannot clock_out while on an open break"
                )
            if state != _ShiftState.WORKING or current_in is None or current_work_start is None:
                raise ValidationDomainError(
                    "Invalid state transition: clock_out requires an active clock_in"
                )

            work_mins = max(
                0, int((punch.occurred_at_utc - current_work_start).total_seconds()) // 60
            )
            session_segments.append(
                AttendanceSegment(
                    type=SegmentType.WORK,
                    start_at=current_work_start,
                    end_at=punch.occurred_at_utc,
                    duration_minutes=work_mins,
                    is_paid=True,
                )
            )

            total_seconds = int(
                (punch.occurred_at_utc - current_in.occurred_at_utc).total_seconds()
            )
            gross_mins = max(0, total_seconds // 60)
            manual_break_mins = break_seconds // 60
            auto_deducted_mins = 0
            if (
                break_policy is not None
                and break_policy.tracking_mode == BreakTrackingMode.AUTO_DEDUCT
                and manual_break_mins == 0
                and gross_mins >= break_policy.min_shift_minutes_for_auto_deduct
            ):
                auto_deducted_mins = _compute_auto_deduct_minutes(
                    current_in.occurred_at_utc,
                    punch.occurred_at_utc,
                    current_in.store_timezone,
                    gross_mins,
                    break_policy,
                )

            if (
                break_policy is not None
                and break_policy.tracking_mode == BreakTrackingMode.AUTO_DEDUCT
                and auto_deducted_mins > 0
                and manual_break_mins == 0
            ):
                final_segments = _build_auto_deduct_segments(
                    current_in.occurred_at_utc,
                    punch.occurred_at_utc,
                    current_in.store_timezone,
                    gross_mins,
                    auto_deducted_mins,
                    break_policy,
                )
            else:
                final_segments = tuple(session_segments)

            break_mins = manual_break_mins + auto_deducted_mins
            if break_policy is not None and break_policy.is_paid:
                paid_break_mins = break_mins
                net_mins = gross_mins
            else:
                paid_break_mins = 0
                if auto_deducted_mins > 0:
                    net_mins = max(0, gross_mins - break_mins)
                else:
                    net_mins = max(0, total_seconds - break_seconds) // 60

            local_dt = current_in.occurred_at_utc.astimezone(
                resolve_timezone(current_in.store_timezone)
            )
            session_local_date = local_dt.date()

            extended_break_mins = 0
            extended_reason: str | None = None
            if target_daily_minutes is not None and target_daily_minutes > 0:
                remaining_target = max(
                    0, target_daily_minutes - daily_net_accumulated[session_local_date]
                )
                if net_mins > remaining_target:
                    extended_break_mins = net_mins - remaining_target
                    break_mins += extended_break_mins
                    net_mins = remaining_target
                    extended_reason = EXTENDED_BREAK_REASON
                    final_segments = _apply_extended_break_to_segments(
                        final_segments,
                        current_in.occurred_at_utc,
                        punch.occurred_at_utc,
                        extended_break_mins,
                    )
            daily_net_accumulated[session_local_date] += net_mins

            has_corrections = has_corrections or punch.is_corrected
            event_ids.append(punch.event_id)

            sessions.append(
                WorkSession(
                    employee_id=employee_id,
                    store_id=current_in.store_id,
                    store_timezone=current_in.store_timezone,
                    local_date=session_local_date,
                    clock_in_utc=current_in.occurred_at_utc,
                    clock_out_utc=punch.occurred_at_utc,
                    break_minutes=break_mins,
                    net_minutes=net_mins,
                    net_hours=_minutes_to_hours(net_mins),
                    has_corrections=has_corrections,
                    is_open=False,
                    has_open_break=False,
                    source_event_ids=tuple(event_ids),
                    paid_break_minutes=paid_break_mins,
                    auto_deducted_break_minutes=auto_deducted_mins,
                    extended_break_minutes=extended_break_mins,
                    extended_break_reason=extended_reason,
                    segments=final_segments,
                )
            )
            state = _ShiftState.NOT_CLOCKED_IN
            current_in = None
            current_work_start = None
            current_break_start = None
            break_seconds = 0
            has_corrections = False
            event_ids = []
            session_segments = []

    if state != _ShiftState.NOT_CLOCKED_IN and current_in is not None:
        local_dt = current_in.occurred_at_utc.astimezone(
            resolve_timezone(current_in.store_timezone)
        )
        is_break = state == _ShiftState.ON_BREAK
        seg_start = current_break_start if is_break else current_work_start
        if seg_start is not None:
            if now_utc is not None:
                now_norm = (
                    now_utc.astimezone(UTC)
                    if now_utc.tzinfo is not None
                    else now_utc.replace(tzinfo=UTC)
                )
                open_duration = max(0, int((now_norm - seg_start).total_seconds()) // 60)
            else:
                open_duration = 0
            session_segments.append(
                AttendanceSegment(
                    type=SegmentType.BREAK if is_break else SegmentType.WORK,
                    start_at=seg_start,
                    end_at=None,
                    duration_minutes=open_duration,
                    is_paid=(not is_break) or bool(break_policy and break_policy.is_paid),
                )
            )
        sessions.append(
            WorkSession(
                employee_id=employee_id,
                store_id=current_in.store_id,
                store_timezone=current_in.store_timezone,
                local_date=local_dt.date(),
                clock_in_utc=current_in.occurred_at_utc,
                clock_out_utc=None,
                break_minutes=break_seconds // 60,
                net_minutes=0,
                net_hours=Decimal("0.00"),
                has_corrections=has_corrections,
                is_open=True,
                has_open_break=is_break,
                source_event_ids=tuple(event_ids),
                segments=tuple(session_segments),
            )
        )

    return tuple(sessions)


def compute_auto_break_end_utc(
    events: Sequence[AttendanceEvent],
    employee_id: UUID,
    default_break_minutes: int | None,
    now_utc: datetime,
    *,
    effective_policy: EffectiveBreakPolicy | None = None,
) -> tuple[datetime | None, datetime | None]:
    """Return (scheduled_end_utc, due_end_utc) for an active open break if fixed break is set."""
    if effective_policy is not None:
        if (
            effective_policy.tracking_mode != BreakTrackingMode.MANUAL_PUNCH
            or not effective_policy.auto_end_manual_break
        ):
            return (None, None)
        if effective_policy.break_mode == BreakMode.FIXED_DURATION:
            duration: int | None = (
                effective_policy.duration_minutes
                if effective_policy.duration_minutes is not None
                else default_break_minutes
            )
        elif effective_policy.windows:
            duration = 0  # resolved per matching/nearest window below
        else:
            duration = default_break_minutes
    else:
        duration = default_break_minutes

    if duration is None:
        return (None, None)

    event_list = list(events)
    sessions = fold_attendance_events(employee_id, event_list)
    open_session = next((s for s in sessions if s.is_open and s.has_open_break), None)
    if open_session is None:
        return (None, None)

    source_ids = set(open_session.source_event_ids)
    effective = _resolve_effective_punches(event_list)
    active_break_start_utc: datetime | None = None
    for punch in effective:
        if punch.event_id in source_ids and punch.punch_type == AttendanceEventType.BREAK_START:
            active_break_start_utc = punch.occurred_at_utc

    if active_break_start_utc is None:
        return (None, None)

    if (
        effective_policy is not None
        and effective_policy.break_mode == BreakMode.FIXED_WINDOW
        and effective_policy.windows
    ):
        tz = resolve_timezone(open_session.store_timezone)
        local_start = active_break_start_utc.astimezone(tz)
        local_mins = local_start.hour * 60 + local_start.minute
        parsed_wins = sorted(
            (parse_hhmm_minutes(w.start), parse_hhmm_minutes(w.end))
            for w in effective_policy.windows
        )
        inside = next((w for w in parsed_wins if w[0] <= local_mins < w[1]), None)
        if inside is not None:
            scheduled_end_utc = datetime(
                local_start.year,
                local_start.month,
                local_start.day,
                inside[1] // 60,
                inside[1] % 60,
                tzinfo=tz,
            ).astimezone(UTC)
        else:
            nearest = next((w for w in parsed_wins if w[0] >= local_mins), parsed_wins[0])
            scheduled_end_utc = active_break_start_utc + timedelta(
                minutes=(nearest[1] - nearest[0])
            )
    else:
        scheduled_end_utc = active_break_start_utc + timedelta(minutes=duration)
    now_norm = (
        now_utc.astimezone(UTC) if now_utc.tzinfo is not None else now_utc.replace(tzinfo=UTC)
    )
    if scheduled_end_utc <= now_norm:
        return (scheduled_end_utc, scheduled_end_utc)
    return (scheduled_end_utc, None)


def evaluate_attendance_ledger(
    *,
    employee_id: UUID,
    events: list[AttendanceEvent],
    birth_date: date | None,
    work_schedule_type: WorkScheduleType,
    contracted_weekly_hours: Decimal,
    date_from: date | None = None,
    date_to: date | None = None,
    break_policy: EffectiveBreakPolicy | None = None,
    now_utc: datetime | None = None,
    target_daily_minutes: int | None = None,
) -> AttendanceLedgerReport:
    """Fold events and evaluate all 6 Spanish statutory labor law rules."""
    all_sessions = fold_attendance_events(
        employee_id,
        events,
        break_policy=break_policy,
        now_utc=now_utc,
        target_daily_minutes=target_daily_minutes,
    )
    alerts: list[ComplianceAlert] = []

    # 1. Group closed sessions by local_date for Daily Max (Art. 34.3 ET)
    daily_minutes: dict[date, int] = defaultdict(int)
    for session in all_sessions:
        if not session.is_open:
            daily_minutes[session.local_date] += session.net_minutes

    for local_dt, total_mins in sorted(daily_minutes.items()):
        daily_hours = _minutes_to_hours(total_mins)
        minor = is_minor_on_date(birth_date, local_dt)
        daily_limit = MINOR_DAILY_MAX_HOURS if minor else ADULT_DAILY_MAX_HOURS
        if daily_hours > daily_limit:
            alerts.append(
                ComplianceAlert(
                    code=AlertCode.DAILY_MAX_EXCEEDED,
                    severity=AlertSeverity.VIOLATION,
                    employee_id=employee_id,
                    local_date=local_dt,
                    message=(
                        f"Daily worked hours ({daily_hours}h) exceed statutory limit "
                        f"({daily_limit}h, Art. 34.3 ET)"
                    ),
                    actual_value=daily_hours,
                    limit_value=daily_limit,
                )
            )

    # 2. Inter-Shift Rest >= 12h UTC gap (Art. 34.3 ET) — only across distinct workdays
    for idx in range(1, len(all_sessions)):
        prev_session = all_sessions[idx - 1]
        curr_session = all_sessions[idx]
        if prev_session.clock_out_utc is None:
            continue
        if prev_session.local_date == curr_session.local_date:
            continue
        gap_seconds = int(
            (curr_session.clock_in_utc - prev_session.clock_out_utc).total_seconds()
        )
        if gap_seconds < MIN_INTER_SHIFT_REST_SECONDS:
            gap_hours = (Decimal(gap_seconds) / Decimal(3600)).quantize(Decimal("0.01"))
            alerts.append(
                ComplianceAlert(
                    code=AlertCode.INTER_SHIFT_REST_VIOLATION,
                    severity=AlertSeverity.VIOLATION,
                    employee_id=employee_id,
                    local_date=curr_session.local_date,
                    message=(
                        f"Inter-shift rest ({gap_hours}h) is below statutory minimum "
                        "of 12.00h (Art. 34.3 ET)"
                    ),
                    actual_value=gap_hours,
                    limit_value=Decimal("12.00"),
                )
            )

    # 3. Continuous Shift Break (Art. 34.4 ET)
    for session in all_sessions:
        if session.is_open:
            continue
        minor = is_minor_on_date(birth_date, session.local_date)
        threshold_mins = (
            MINOR_CONTINUOUS_THRESHOLD_MINUTES if minor else ADULT_CONTINUOUS_THRESHOLD_MINUTES
        )
        required_break = MINOR_REQUIRED_BREAK_MINUTES if minor else ADULT_REQUIRED_BREAK_MINUTES
        if session.net_minutes > threshold_mins and session.break_minutes < required_break:
            alerts.append(
                ComplianceAlert(
                    code=AlertCode.MISSING_CONTINUOUS_BREAK,
                    severity=AlertSeverity.VIOLATION,
                    employee_id=employee_id,
                    local_date=session.local_date,
                    message=(
                        f"Continuous shift ({_minutes_to_hours(session.net_minutes)}h) lacks "
                        f"required >= {required_break} min break (Art. 34.4 ET)"
                    ),
                    actual_value=Decimal(session.break_minutes),
                    limit_value=Decimal(required_break),
                )
            )

    # 4 & 5. Weekly Regular Limit (Art. 34.1 ET) & Part-Time Overtime Prohibition (Art. 12.4.c ET)
    regular_weekly_limit = min(contracted_weekly_hours, STATUTORY_MAX_WEEKLY_HOURS)
    regular_weekly_limit_minutes = int(
        (regular_weekly_limit * Decimal(60)).quantize(Decimal("1"))
    )
    weekly_minutes: dict[tuple[int, int], int] = defaultdict(int)
    weekly_last_date: dict[tuple[int, int], date] = {}
    daily_overtime_minutes: dict[date, int] = defaultdict(int)

    for session in all_sessions:
        if session.is_open:
            continue
        iso = session.local_date.isocalendar()
        week_key = (iso.year, iso.week)
        prev_cum = weekly_minutes[week_key]
        new_cum = prev_cum + session.net_minutes
        weekly_minutes[week_key] = new_cum
        if week_key not in weekly_last_date or session.local_date > weekly_last_date[week_key]:
            weekly_last_date[week_key] = session.local_date

        prev_ot = max(0, prev_cum - regular_weekly_limit_minutes)
        new_ot = max(0, new_cum - regular_weekly_limit_minutes)
        delta_ot = new_ot - prev_ot
        if delta_ot > 0:
            daily_overtime_minutes[session.local_date] += delta_ot

    annual_overtime_minutes_by_year: dict[int, int] = defaultdict(int)
    for ot_date, ot_mins in daily_overtime_minutes.items():
        annual_overtime_minutes_by_year[ot_date.year] += ot_mins
    annual_overtime_by_year: dict[int, Decimal] = {
        year: _minutes_to_hours(mins) for year, mins in annual_overtime_minutes_by_year.items()
    }

    for week_key, mins in sorted(weekly_minutes.items()):
        weekly_hours = _minutes_to_hours(mins)
        week_date = weekly_last_date[week_key]
        if mins > regular_weekly_limit_minutes:
            overtime = _minutes_to_hours(mins - regular_weekly_limit_minutes)

            if work_schedule_type == WorkScheduleType.PART_TIME:
                alerts.append(
                    ComplianceAlert(
                        code=AlertCode.PART_TIME_OVERTIME_PROHIBITED,
                        severity=AlertSeverity.VIOLATION,
                        employee_id=employee_id,
                        local_date=week_date,
                        message=(
                            f"Part-time employee worked {weekly_hours}h exceeding contracted "
                            f"{regular_weekly_limit}h/week (Art. 12.4.c ET)"
                        ),
                        actual_value=weekly_hours,
                        limit_value=regular_weekly_limit,
                    )
                )
            else:
                alerts.append(
                    ComplianceAlert(
                        code=AlertCode.WEEKLY_OVERTIME,
                        severity=AlertSeverity.WARNING,
                        employee_id=employee_id,
                        local_date=week_date,
                        message=(
                            f"Weekly worked hours ({weekly_hours}h) exceed regular limit "
                            f"({regular_weekly_limit}h): {overtime}h overtime (Art. 34.1 ET)"
                        ),
                        actual_value=weekly_hours,
                        limit_value=regular_weekly_limit,
                    )
                )

    # 6. Annual Overtime Cap (Art. 35.2 ET): >= 60h warning, > 80h violation
    for year, year_overtime in sorted(annual_overtime_by_year.items()):
        year_end_date = max(
            (s.local_date for s in all_sessions if s.local_date.year == year),
            default=date(year, 12, 31),
        )
        if year_overtime > ANNUAL_OVERTIME_MAX_HOURS:
            alerts.append(
                ComplianceAlert(
                    code=AlertCode.ANNUAL_OVERTIME_EXCEEDED,
                    severity=AlertSeverity.VIOLATION,
                    employee_id=employee_id,
                    local_date=year_end_date,
                    message=(
                        f"Annual overtime ({year_overtime}h) exceeds statutory 80.00h/year cap "
                        "(Art. 35.2 ET)"
                    ),
                    actual_value=year_overtime,
                    limit_value=ANNUAL_OVERTIME_MAX_HOURS,
                )
            )
        elif year_overtime >= ANNUAL_OVERTIME_WARNING_HOURS:
            alerts.append(
                ComplianceAlert(
                    code=AlertCode.ANNUAL_OVERTIME_WARNING,
                    severity=AlertSeverity.WARNING,
                    employee_id=employee_id,
                    local_date=year_end_date,
                    message=(
                        f"Annual overtime ({year_overtime}h) approaching statutory 80.00h/year cap "
                        "(Art. 35.2 ET)"
                    ),
                    actual_value=year_overtime,
                    limit_value=ANNUAL_OVERTIME_MAX_HOURS,
                )
            )

    # Apply optional date_from / date_to filter to returned summaries, sessions, and alerts
    filtered_sessions = tuple(
        s
        for s in all_sessions
        if (date_from is None or s.local_date >= date_from)
        and (date_to is None or s.local_date <= date_to)
    )
    filtered_alerts = tuple(
        a
        for a in alerts
        if (date_from is None or a.local_date >= date_from)
        and (date_to is None or a.local_date <= date_to)
    )

    alerts_by_date: dict[date, list[ComplianceAlert]] = defaultdict(list)
    for alert in filtered_alerts:
        alerts_by_date[alert.local_date].append(alert)

    sessions_by_date: dict[date, list[WorkSession]] = defaultdict(list)
    for session in filtered_sessions:
        sessions_by_date[session.local_date].append(session)

    daily_summaries: list[DailyAttendanceSummary] = []
    for dt in sorted(sessions_by_date.keys()):
        day_sessions = tuple(sessions_by_date[dt])
        total_break = sum(s.break_minutes for s in day_sessions)
        total_paid_break = sum(s.paid_break_minutes for s in day_sessions)
        total_auto_deduct = sum(s.auto_deducted_break_minutes for s in day_sessions)
        total_extended_break = sum(s.extended_break_minutes for s in day_sessions)
        extended_reason = EXTENDED_BREAK_REASON if total_extended_break > 0 else None
        total_net = sum(s.net_minutes for s in day_sessions)
        day_segments = tuple(
            sorted(
                (seg for s in day_sessions for seg in s.segments),
                key=lambda seg: (seg.start_at, 0 if seg.type == SegmentType.WORK else 1),
            )
        )
        daily_limit_minutes = 480 if is_minor_on_date(birth_date, dt) else 540
        daily_summaries.append(
            DailyAttendanceSummary(
                employee_id=employee_id,
                store_id=day_sessions[0].store_id,
                store_timezone=day_sessions[0].store_timezone,
                local_date=dt,
                sessions=day_sessions,
                total_break_minutes=total_break,
                total_net_minutes=total_net,
                total_net_hours=_minutes_to_hours(total_net),
                has_corrections=any(s.has_corrections for s in day_sessions),
                alerts=tuple(alerts_by_date.get(dt, [])),
                total_paid_break_minutes=total_paid_break,
                total_auto_deducted_break_minutes=total_auto_deduct,
                total_extended_break_minutes=total_extended_break,
                extended_break_reason=extended_reason,
                segments=day_segments,
                daily_limit_minutes=daily_limit_minutes,
            )
        )

    total_net_mins = sum(s.net_minutes for s in filtered_sessions if not s.is_open)
    total_net_hours = _minutes_to_hours(total_net_mins)

    # Attribute weekly overtime increments to the triggering local_date within [date_from, date_to]
    filtered_overtime_mins = sum(
        mins
        for ot_date, mins in daily_overtime_minutes.items()
        if (date_from is None or ot_date >= date_from)
        and (date_to is None or ot_date <= date_to)
    )
    overtime_hours = _minutes_to_hours(filtered_overtime_mins)
    regular_hours = max(Decimal("0.00"), (total_net_hours - overtime_hours)).quantize(
        Decimal("0.01")
    )

    ref_year = (
        date_to.year
        if date_to is not None
        else (filtered_sessions[-1].local_date.year if filtered_sessions else 0)
    )
    annual_overtime_hours = annual_overtime_by_year.get(ref_year, Decimal("0.00")).quantize(
        Decimal("0.01")
    )

    return AttendanceLedgerReport(
        employee_id=employee_id,
        daily_summaries=tuple(daily_summaries),
        sessions=filtered_sessions,
        total_net_hours=total_net_hours,
        regular_hours=regular_hours,
        overtime_hours=overtime_hours,
        annual_overtime_hours=annual_overtime_hours,
        alerts=filtered_alerts,
    )


def latest_effective_punch_utc(events: Sequence[AttendanceEvent]) -> datetime | None:
    """Return the latest effective punch timestamp in UTC, or None if no effective punches."""
    effective = _resolve_effective_punches(list(events))
    if not effective:
        return None
    return max(p.occurred_at_utc for p in effective)


def parse_hhmm_to_utc(local_date: date, hhmm: str, store_timezone: str) -> datetime:
    """Strictly parse 'HH:MM' in the store's IANA timezone and convert to UTC."""
    if len(hhmm) != 5 or hhmm[2] != ":":
        raise ValidationDomainError(f"Invalid HH:MM time format: '{hhmm}'")
    hh_str, mm_str = hhmm[:2], hhmm[3:]
    if not (hh_str.isdigit() and mm_str.isdigit()):
        raise ValidationDomainError(f"Invalid HH:MM time format: '{hhmm}'")
    hour = int(hh_str)
    minute = int(mm_str)
    if not (0 <= hour <= 23 and 0 <= minute <= 59):
        raise ValidationDomainError(f"Invalid HH:MM time format: '{hhmm}'")
    tz = resolve_timezone(store_timezone)
    local_dt = datetime.combine(local_date, time(hour=hour, minute=minute), tzinfo=tz)
    utc_dt = local_dt.astimezone(UTC)
    if utc_dt.astimezone(tz).replace(tzinfo=None) != local_dt.replace(tzinfo=None):
        raise ValidationDomainError(
            f"Invalid time range: '{local_date.isoformat()} {hhmm}' does not exist "
            f"in timezone '{store_timezone}' due to DST transition"
        )
    return utc_dt


def validate_and_build_manual_day_timestamps(
    *,
    local_date: date,
    clock_in_time: str,
    break_start_time: str | None,
    break_end_time: str | None,
    clock_out_time: str | None,
    store_timezone: str,
    now_utc: datetime,
) -> list[tuple[AttendanceEventType, datetime]]:
    """Validate RDL 8/2019 manual day time inputs and convert them to ordered UTC timestamps."""
    if (break_start_time is None) != (break_end_time is None):
        raise ValidationDomainError(
            "break_start_time and break_end_time must both be set or both omitted"
        )

    tz = resolve_timezone(store_timezone)
    store_local_today = now_utc.astimezone(tz).date()
    if local_date > store_local_today:
        raise ValidationDomainError("Cannot record manual attendance in the future")
    if local_date < store_local_today and clock_out_time is None:
        raise ValidationDomainError("clock_out_time is required for past dates")

    clock_in_utc = parse_hhmm_to_utc(local_date, clock_in_time, store_timezone)
    sequence: list[tuple[AttendanceEventType, datetime]] = [
        (AttendanceEventType.CLOCK_IN, clock_in_utc)
    ]

    # Overnight shift: clock_out at/before clock_in on the wall clock => it falls on local_date + 1.
    next_day = local_date + timedelta(days=1)
    is_overnight = clock_out_time is not None and clock_out_time <= clock_in_time

    if break_start_time is not None and break_end_time is not None:
        # For overnight shifts, breaks whose wall-clock time is earlier than clock_in belong to
        # the early morning of the following day.
        break_start_date = (
            next_day if is_overnight and break_start_time < clock_in_time else local_date
        )
        break_end_date = (
            next_day if is_overnight and break_end_time < clock_in_time else local_date
        )
        break_start_utc = parse_hhmm_to_utc(break_start_date, break_start_time, store_timezone)
        break_end_utc = parse_hhmm_to_utc(break_end_date, break_end_time, store_timezone)
        sequence.append((AttendanceEventType.BREAK_START, break_start_utc))
        sequence.append((AttendanceEventType.BREAK_END, break_end_utc))

    if clock_out_time is not None:
        clock_out_utc = parse_hhmm_to_utc(
            next_day if is_overnight else local_date, clock_out_time, store_timezone
        )
        sequence.append((AttendanceEventType.CLOCK_OUT, clock_out_utc))

    for idx in range(1, len(sequence)):
        if sequence[idx][1] <= sequence[idx - 1][1]:
            raise ValidationDomainError(
                "Invalid time range: timestamps must be in strictly increasing order "
                "(clock_in < break_start < break_end < clock_out)"
            )

    if sequence[-1][1] - sequence[0][1] > MAX_MANUAL_SHIFT_DURATION:
        raise ValidationDomainError(
            "Invalid time range: a single shift cannot exceed 16 hours in total"
        )

    max_future = now_utc + timedelta(minutes=5)
    min_past = now_utc - timedelta(days=31)
    for _, ts in sequence:
        if ts > max_future:
            raise ValidationDomainError("Cannot record attendance in the future")
        if ts < min_past:
            raise ValidationDomainError(
                "Invalid time range: cannot record attendance older than 31 days"
            )

    return sequence


def check_manual_day_session_overlap(
    existing_sessions: Sequence[WorkSession],
    new_start_utc: datetime,
    new_end_utc: datetime | None,
) -> None:
    """Raise ConflictError if a manual day interval overlaps existing sessions or an open shift."""
    for sess in existing_sessions:
        if sess.is_open:
            raise ConflictError("Manual attendance conflicts with an existing open shift")
        if sess.clock_out_utc is None:
            continue
        if new_end_utc is None:
            if new_start_utc < sess.clock_out_utc:
                raise ConflictError("Manual attendance overlaps existing attendance session")
        elif new_start_utc < sess.clock_out_utc and new_end_utc > sess.clock_in_utc:
            raise ConflictError("Manual attendance overlaps existing attendance session")
