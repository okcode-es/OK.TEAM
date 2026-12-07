"""Tests for POST /api/v1/shifts/batch (one-click batch shift scheduling)."""

from __future__ import annotations

from dataclasses import replace
from datetime import UTC, date, datetime
from decimal import Decimal
from pathlib import Path
from uuid import uuid4

from fastapi.testclient import TestClient

from app.domain.employees import EmploymentStatus, WorkScheduleType
from app.domain.leaves import LeaveRequest, LeaveStatus, LeaveType
from app.domain.organization import Membership
from app.domain.security import MembershipStatus, UserRole
from app.interfaces.api.deps import (
    get_employee_repository,
    get_leave_repository,
    get_membership_repository,
)
from tests.test_phase5e_workflows_and_reports import _build_env

_NOW = datetime(2026, 11, 26, 12, 0, tzinfo=UTC)


def _shift_item(
    employee_id: str,
    day_iso: str,
    *,
    start_hour: str = "08:00:00Z",
    end_hour: str = "16:00:00Z",
    break_mins: int = 30,
    store_id: str | None = None,
    status: str = "draft",
    notes: str = "",
) -> dict[str, object]:
    payload: dict[str, object] = {
        "employee_id": employee_id,
        "start_at_utc": f"{day_iso}T{start_hour}",
        "end_at_utc": f"{day_iso}T{end_hour}",
        "planned_break_minutes": break_mins,
        "status": status,
        "notes": notes,
    }
    if store_id is not None:
        payload["store_id"] = store_id
    return payload


def test_batch_create_shifts_happy_path_and_overlap_skip(tmp_path: Path) -> None:
    env = _build_env(tmp_path, now_utc=_NOW)
    client: TestClient = env["client"]
    hr_h = env["headers"](env["hr_id"])
    store_a = str(env["store_a_id"])
    emp1_id = str(env["emp1"].id)
    emp2_id = str(env["emp2"].id)

    days = ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"]
    items = [
        _shift_item(emp_id, day, store_id=store_a, notes="Morning")
        for emp_id in (emp1_id, emp2_id)
        for day in days
    ]

    resp = client.post("/api/v1/shifts/batch", headers=hr_h, json={"items": items})
    assert resp.status_code == 200
    body = resp.json()
    assert body["created_count"] == 10
    assert body["skipped_count"] == 0
    assert len(body["created"]) == 10

    # Re-sending the same batch + one new day + intra-batch duplicate on that new day
    second_items = [
        _shift_item(emp1_id, "2026-11-30", store_id=store_a),  # overlaps existing
        _shift_item(emp1_id, "2026-12-05", store_id=store_a),  # new Saturday shift
        _shift_item(
            emp1_id,
            "2026-12-05",
            start_hour="10:00:00Z",
            end_hour="14:00:00Z",
            store_id=store_a,
        ),  # overlaps the Saturday shift created earlier in the same batch
    ]
    resp2 = client.post("/api/v1/shifts/batch", headers=hr_h, json={"items": second_items})
    assert resp2.status_code == 200
    body2 = resp2.json()
    assert body2["created_count"] == 1
    assert body2["skipped_count"] == 2
    assert [s["reason_code"] for s in body2["skipped"]] == ["overlap", "overlap"]
    assert [s["index"] for s in body2["skipped"]] == [0, 2]

    weekly = client.get(
        f"/api/v1/shifts/weekly?week_start=2026-11-30&store_id={store_a}",
        headers=hr_h,
    )
    assert weekly.status_code == 200
    rows_by_emp = {r["employee_id"]: r for r in weekly.json()["rows"]}
    assert len(rows_by_emp[emp1_id]["shifts"]) == 6
    assert len(rows_by_emp[emp2_id]["shifts"]) == 5


def test_batch_create_skips_approved_leave_without_leaking_medical_type(tmp_path: Path) -> None:
    env = _build_env(tmp_path, now_utc=_NOW)
    client: TestClient = env["client"]
    hr_h = env["headers"](env["hr_id"])
    emp1 = env["emp1"]

    leave_repo = client.app.dependency_overrides[get_leave_repository]()
    leave_repo.leaves.append(
        LeaveRequest(
            id=uuid4(),
            tenant_id=env["tenant_id"],
            store_id=env["store_a_id"],
            employee_id=emp1.id,
            leave_type=LeaveType.SICK_LEAVE,
            start_date=date(2026, 12, 2),
            end_date=date(2026, 12, 3),
            natural_days=2,
            status=LeaveStatus.APPROVED,
            reason="Medical leave",
            requested_by_user_id=env["emp1_uid"],
            reviewed_by_user_id=env["hr_id"],
            reviewed_at_utc=_NOW,
            review_note="ok",
            manager_reviewed_by_user_id=None,
            manager_reviewed_at_utc=None,
            manager_review_note="",
            hr_reviewed_by_user_id=env["hr_id"],
            hr_reviewed_at_utc=_NOW,
            hr_review_note="ok",
            medical_document_id=None,
            retention_until=datetime(2030, 12, 31, tzinfo=UTC),
            created_at=_NOW,
            updated_at=_NOW,
        )
    )

    days = ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"]
    leave_items = [_shift_item(str(emp1.id), d, store_id=str(env["store_a_id"])) for d in days]
    resp = client.post(
        "/api/v1/shifts/batch",
        headers=hr_h,
        json={"items": leave_items},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["created_count"] == 3
    assert body["skipped_count"] == 2
    for skipped in body["skipped"]:
        assert skipped["reason_code"] == "leave_conflict"
        assert "sick" not in skipped["detail"].lower()


def test_batch_create_enforces_part_time_cap_and_minor_limit_incrementally(tmp_path: Path) -> None:
    env = _build_env(tmp_path, now_utc=_NOW)
    client: TestClient = env["client"]
    hr_h = env["headers"](env["hr_id"])
    emp_repo = client.app.dependency_overrides[get_employee_repository]()

    # Part-time emp1 has 20h/week (7.5h per shift -> 2 shifts = 15h ok, 3rd = 22.5h blocked)
    emp1 = env["emp1"]
    emp_repo.employees[emp1.id] = replace(
        emp1,
        work_schedule_type=WorkScheduleType.PART_TIME,
        contracted_weekly_hours=Decimal("20.00"),
    )
    # Make emp2 a minor (17 years old on 2026-12-01)
    emp2 = env["emp2"]
    emp_repo.employees[emp2.id] = replace(
        emp2,
        birth_date=date(2009, 5, 1),
    )

    items = [
        # Part-time: Mon, Tue (15h total -> ok), Wed, Thu (exceeds 20h -> skipped)
        _shift_item(str(emp1.id), "2026-11-30", store_id=str(env["store_a_id"])),
        _shift_item(str(emp1.id), "2026-12-01", store_id=str(env["store_a_id"])),
        _shift_item(str(emp1.id), "2026-12-02", store_id=str(env["store_a_id"])),
        _shift_item(str(emp1.id), "2026-12-03", store_id=str(env["store_a_id"])),
        # Minor: 9h net shift (08:00-17:30, 30m break) -> minor_daily_limit
        _shift_item(
            str(emp2.id),
            "2026-11-30",
            start_hour="08:00:00Z",
            end_hour="17:30:00Z",
            break_mins=30,
            store_id=str(env["store_a_id"]),
        ),
        # Minor: 7h net shift (08:00-15:30, 30m break) -> ok
        _shift_item(
            str(emp2.id),
            "2026-12-01",
            start_hour="08:00:00Z",
            end_hour="15:30:00Z",
            break_mins=30,
            store_id=str(env["store_a_id"]),
        ),
    ]

    resp = client.post("/api/v1/shifts/batch", headers=hr_h, json={"items": items})
    assert resp.status_code == 200
    body = resp.json()
    assert body["created_count"] == 3
    assert body["skipped_count"] == 3
    skipped_by_idx = {s["index"]: s["reason_code"] for s in body["skipped"]}
    assert skipped_by_idx == {
        2: "part_time_cap",
        3: "part_time_cap",
        4: "minor_daily_limit",
    }


def test_batch_create_rbac_scope_unschedulable_and_validation(tmp_path: Path) -> None:
    env = _build_env(tmp_path, now_utc=_NOW)
    client: TestClient = env["client"]
    store_a = str(env["store_a_id"])

    # Employee and Accountant cannot call batch create -> 403
    sample_body = {"items": [_shift_item(str(env["emp1"].id), "2026-11-30", store_id=store_a)]}
    emp_resp = client.post(
        "/api/v1/shifts/batch",
        headers=env["headers"](env["emp1_uid"]),
        json=sample_body,
    )
    assert emp_resp.status_code == 403
    acc_resp = client.post(
        "/api/v1/shifts/batch",
        headers=env["headers"](env["acc_id"]),
        json=sample_body,
    )
    assert acc_resp.status_code == 403

    # Empty batch -> 422
    empty_resp = client.post(
        "/api/v1/shifts/batch",
        headers=env["headers"](env["hr_id"]),
        json={"items": []},
    )
    assert empty_resp.status_code == 422

    # Store manager scoped to store_a + department "ventas"
    emp_repo = client.app.dependency_overrides[get_employee_repository]()
    mem_repo = client.app.dependency_overrides[get_membership_repository]()
    dept_mgr_uid = uuid4()
    dept_mgr_mid = uuid4()
    mem_repo._state.memberships[dept_mgr_mid] = Membership(
        id=dept_mgr_mid,
        tenant_id=env["tenant_id"],
        user_id=dept_mgr_uid,
        email="dept-mgr@dragon.es",
        display_name="Ventas Mgr",
        role=UserRole.STORE_MANAGER,
        status=MembershipStatus.ACTIVE,
        store_ids=frozenset({env["store_a_id"]}),
        department_scope="ventas",
        created_at=_NOW,
        updated_at=_NOW,
    )
    emp_repo.employees[env["emp1"].id] = replace(env["emp1"], department="ventas")
    emp_repo.employees[env["emp2"].id] = replace(env["emp2"], department="almacen")

    items = [
        _shift_item(str(env["emp1"].id), "2026-11-30", store_id=store_a),  # in-scope -> created
        _shift_item(str(env["emp_bcn"].id), "2026-11-30", store_id=store_a),  # store B -> forbidden
        _shift_item(str(env["emp2"].id), "2026-11-30", store_id=store_a),  # other dept -> forbidden
        _shift_item(str(uuid4()), "2026-11-30", store_id=store_a),  # unknown employee -> not_found
    ]
    resp = client.post(
        "/api/v1/shifts/batch",
        headers=env["headers"](dept_mgr_uid),
        json={"items": items},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["created_count"] == 1
    assert body["skipped_count"] == 3
    skipped_by_idx = {s["index"]: s["reason_code"] for s in body["skipped"]}
    assert skipped_by_idx == {
        1: "forbidden",
        2: "forbidden",
        3: "not_found",
    }

    # HR scheduling a LEGAL_HOLD employee skips with unschedulable
    emp_repo.employees[env["emp2"].id] = replace(
        env["emp2"],
        employment_status=EmploymentStatus.LEGAL_HOLD,
    )
    hr_resp = client.post(
        "/api/v1/shifts/batch",
        headers=env["headers"](env["hr_id"]),
        json={"items": [_shift_item(str(env["emp2"].id), "2026-11-30", store_id=store_a)]},
    )
    assert hr_resp.status_code == 200
    hr_body = hr_resp.json()
    assert hr_body["created_count"] == 0
    assert hr_body["skipped_count"] == 1
    assert hr_body["skipped"][0]["reason_code"] == "unschedulable"
