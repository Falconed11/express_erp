import assert from "node:assert/strict";
import test from "node:test";
import { buildMonthlyAttendanceReport } from "./attendance-report.utils.js";

test("monthly report classifies attendance, holidays, absence, and incomplete days", () => {
  const report = buildMonthlyAttendanceReport({
    month: "2026-02",
    employee: { id: 12, name: "Karyawan" },
    today: "2026-02-06",
    currentTime: "16:00:00",
    schedules: [
      {
        id: 1,
        effective_from: "2026-01-01",
        office_start: "09:00:00",
        office_end: "17:00:00",
        weekly_holidays: [0, 6],
      },
    ],
    holidays: [
      { id: 1, holiday_date: "2026-02-01", name: "Libur khusus di Minggu" },
      { id: 2, holiday_date: "2026-02-02", name: "Libur perusahaan" },
    ],
    records: [
      {
        id: 41,
        attendance_date: "2026-02-03",
        check_in_at: "2026-02-03 09:30:00",
        check_out_at: "2026-02-03 16:00:00",
        office_start_snapshot: "09:00:00",
        office_end_snapshot: "17:00:00",
        is_holiday_snapshot: 0,
        is_edited: true,
        correction_note: "Waktu check-in diperbaiki",
        correction_by_name: "Admin HR",
      },
      {
        attendance_date: "2026-02-05",
        check_in_at: "2026-02-05 09:00:00",
        check_out_at: null,
        office_start_snapshot: "09:00:00",
        office_end_snapshot: "17:00:00",
        is_holiday_snapshot: 0,
      },
    ],
  });

  assert.equal(report.days[2].attendance.id, 41);
  assert.equal(report.days[2].attendance.check_in_at, "2026-02-03 09:30:00");
  assert.equal(report.days[2].attendance.is_edited, true);
  assert.equal(
    report.days[2].attendance.correction_note,
    "Waktu check-in diperbaiki",
  );
  assert.equal(report.days[2].attendance.correction_by_name, "Admin HR");
  assert.deepEqual(report.summary, {
    scheduled_workdays: 19,
    present: 2,
    izin: 0,
    late: 1,
    absent: 1,
    holidays: 9,
    early_checkouts: 1,
    missing_checkouts: 1,
  });
  assert.equal(report.days[0].status, "holiday");
  assert.equal(report.days[1].holiday_name, "Libur perusahaan");
  assert.deepEqual(report.days[1].holiday, {
    id: 2,
    name: "Libur perusahaan",
  });
  assert.equal(report.days[3].status, "absent");
  assert.equal(report.days[5].status, "pending");
  assert.equal(report.days[8].status, "upcoming");
  assert.equal(report.days[4].attendance.is_edited, false);
  assert.equal(report.days[4].attendance.correction_note, null);
  assert.equal(report.days[4].attendance.correction_by_name, null);
});

test("monthly reports count izin separately from presence and absence", () => {
  const report = buildMonthlyAttendanceReport({
    month: "2026-02",
    employee: { id: 12, name: "Karyawan" },
    today: "2026-02-06",
    currentTime: "16:00:00",
    schedules: [
      {
        effective_from: "2026-01-01",
        office_start: "09:00:00",
        office_end: "17:00:00",
        weekly_holidays: [0, 6],
      },
    ],
    holidays: [],
    records: [
      {
        id: 43,
        attendance_date: "2026-02-04",
        attendance_status: "izin",
        attendance_reason: "Izin sakit",
        check_in_at: null,
        check_out_at: null,
      },
    ],
  });

  assert.equal(report.days[3].status, "izin");
  assert.equal(report.days[3].is_present, false);
  assert.equal(report.days[3].is_absent, false);
  assert.equal(report.days[3].attendance.attendance_reason, "Izin sakit");
  assert.equal(report.summary.izin, 1);
  assert.equal(report.summary.present, 0);
});

test("monthly report applies schedule changes by effective date and handles leap days", () => {
  const report = buildMonthlyAttendanceReport({
    month: "2024-02",
    employee: { id: 12, name: "Karyawan" },
    today: "2024-02-28",
    currentTime: "12:00:00",
    schedules: [
      {
        effective_from: "2024-01-01",
        office_start: "09:00:00",
        office_end: "17:00:00",
        weekly_holidays: [],
      },
      {
        effective_from: "2024-02-15",
        office_start: "08:00:00",
        office_end: "16:00:00",
        weekly_holidays: [4],
      },
    ],
    holidays: [],
    records: [
      {
        id: 42,
        attendance_date: "2024-02-16",
        check_in_at: "2024-02-16 07:55:00",
        check_out_at: "2024-02-16 16:00:00",
        office_start_snapshot: "08:00:00",
        office_end_snapshot: "16:00:00",
        is_holiday_snapshot: 0,
      },
    ],
  });

  assert.equal(report.days.length, 29);
  assert.equal(report.days[13].status, "absent");
  assert.equal(report.days[14].status, "holiday");
  assert.equal(report.days[15].status, "present");
  assert.equal(report.days[15].attendance.id, 42);
  assert.equal(report.days[15].attendance.is_edited, false);
  assert.equal(report.days[15].attendance.office_start, "08:00:00");
  assert.equal(report.days[27].status, "pending");
});
