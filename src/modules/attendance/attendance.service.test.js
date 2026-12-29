import assert from "node:assert/strict";
import test from "node:test";
import {
  createAttendanceService,
  getJakartaDateTime,
} from "./attendance.service.js";

const employee = { id: 8, id_karyawan: 12, peran: "sales" };
const manager = {
  id: 2,
  id_karyawan: 3,
  nama: "Manager",
  peran: "admin",
};
const schedule = {
  id: 1,
  effective_from: "2026-12-01",
  office_start: "09:00:00",
  office_end: "17:00:00",
  weekly_holidays: [1, 6],
};

const createModel = (overrides = {}) => ({
  getScheduleForDate: async () => schedule,
  getHoliday: async () => null,
  getRecordForEmployeeDate: async () => null,
  getEmployee: async (id) => ({ id }),
  createRecord: async (record) => ({ ...record, id: 1 }),
  createManagedRecord: async (record) => ({ ...record, id: 1 }),
  checkOut: async () => null,
  getSettings: async () => ({ schedule }),
  saveSchedule: async () => {},
  listHolidays: async () => [],
  getMonthlyReportData: async () => ({
    employee: { id: 12, name: "Karyawan" },
    schedules: [],
    records: [],
    holidays: [],
  }),
  createHoliday: async (holiday) => ({ id: 2, ...holiday }),
  importHolidays: async (holidays, mode, auditId) => ({
    holidays,
    mode,
    auditId,
  }),
  updateHoliday: async () => null,
  removeHoliday: async () => false,
  listRecords: async () => ({ items: [], total: 0 }),
  getRecordDate: async () => null,
  correctRecord: async () => null,
  setRecordActive: async ({ id, is_active }) => ({
    id,
    is_active,
    attendance_status: "hadir",
  }),
  getCorrectionHistory: async () => [],
  ...overrides,
});

test("Jakarta date and time use the configured timezone", () => {
  assert.deepEqual(
    getJakartaDateTime(new Date("2026-12-10T17:15:30.000Z")),
    { date: "2026-12-11", time: "00:15:30" },
  );
});

test("employee status identifies late check-in and missing checkout", async () => {
  const service = createAttendanceService(
    createModel({
      getRecordForEmployeeDate: async () => ({
        id: 4,
        attendance_date: "2026-12-11",
        check_in_at: "2026-12-11 09:30:00",
        check_out_at: null,
        office_start_snapshot: "09:00:00",
        office_end_snapshot: "17:00:00",
        is_holiday_snapshot: 0,
      }),
    }),
    { now: () => new Date("2026-12-11T03:30:00.000Z") },
  );

  const result = await service.me(employee);
  assert.equal(result.status, "late_checked_in");
  assert.deepEqual(result.warnings, ["late"]);

  const afterHours = createAttendanceService(
    createModel({
      getRecordForEmployeeDate: async () => ({
        id: 4,
        attendance_date: "2026-12-11",
        check_in_at: "2026-12-11 09:30:00",
        check_out_at: null,
        office_start_snapshot: "09:00:00",
        office_end_snapshot: "17:00:00",
        is_holiday_snapshot: 0,
      }),
    }),
    { now: () => new Date("2026-12-11T11:30:00.000Z") },
  );
  const afterHoursResult = await afterHours.me(employee);
  assert.equal(afterHoursResult.status, "checkout_overdue");
  assert.deepEqual(afterHoursResult.warnings, ["late", "missing_checkout"]);
});

test("check-in accepts missing GPS and records server Jakarta time", async () => {
  let inserted;
  const service = createAttendanceService(
    createModel({
      createRecord: async (record) => {
        inserted = record;
        return { ...record, id: 10 };
      },
    }),
    { now: () => new Date("2026-12-11T01:03:04.000Z") },
  );

  const record = await service.checkIn(
    {},
    employee,
  );
  assert.equal(inserted.check_in_at, "2026-12-11 08:03:04");
  assert.equal(inserted.check_in_latitude, null);
  assert.equal(inserted.check_in_longitude, null);
  assert.equal(inserted.check_in_accuracy_m, null);
  assert.equal(record.status, "checked_in");
});

test("check-in records GPS coordinates when available", async () => {
  let inserted;
  const service = createAttendanceService(
    createModel({
      createRecord: async (record) => {
        inserted = record;
        return { ...record, id: 10 };
      },
    }),
    { now: () => new Date("2026-12-11T01:03:04.000Z") },
  );

  await service.checkIn(
    { latitude: -6.2, longitude: 106.8, accuracy_m: 12 },
    employee,
  );
  assert.equal(inserted.check_in_latitude, -6.2);
  assert.equal(inserted.check_in_longitude, 106.8);
  assert.equal(inserted.check_in_accuracy_m, 12);
});

test("rejects incomplete or invalid optional GPS coordinates", async () => {
  const service = createAttendanceService(createModel());

  await assert.rejects(
    service.checkIn({ latitude: -6.2 }, employee),
    /Latitude dan longitude harus diisi bersama/,
  );
  await assert.rejects(
    service.checkIn({ accuracy_m: 10 }, employee),
    /Akurasi GPS memerlukan koordinat/,
  );
});

test("a concurrent duplicate check-in becomes a conflict", async () => {
  const service = createAttendanceService(
    createModel({
      createRecord: async () => {
        const error = new Error("Duplicate");
        error.code = "ER_DUP_ENTRY";
        throw error;
      },
    }),
    { now: () => new Date("2026-12-11T01:03:04.000Z") },
  );

  await assert.rejects(
    service.checkIn({ latitude: 0, longitude: 0 }, employee),
    (error) => error.statusCode === 409,
  );
});

test("managers can add attendance on weekly holidays with audit context", async () => {
  let submitted;
  const service = createAttendanceService(
    createModel({
      createManagedRecord: async (record) => {
        submitted = record;
        return { ...record, id: 15 };
      },
    }),
  );

  const result = await service.createRecord(
    {
      employee_id: 12,
      attendance_date: "2026-12-12",
      check_in_at: "2026-12-12T09:05",
      check_out_at: "2026-12-12T17:00",
      note: "Form absensi manual",
    },
    manager,
  );

  assert.equal(submitted.id_karyawan, 12);
  assert.equal(submitted.schedule_effective_from, schedule.effective_from);
  assert.equal(submitted.is_holiday_snapshot, true);
  assert.equal(submitted.check_in_latitude, null);
  assert.equal(submitted.changed_by, manager.id_karyawan);
  assert.equal(submitted.changed_by_name, manager.nama);
  assert.equal(submitted.note, "Form absensi manual");
  assert.equal(result.id, 15);
});

test("managers can add a full-day izin entry with a required reason", async () => {
  let submitted;
  const service = createAttendanceService(
    createModel({
      createManagedRecord: async (record) => {
        submitted = record;
        return { ...record, id: 16 };
      },
    }),
  );

  const result = await service.createRecord(
    {
      employee_id: 12,
      attendance_date: "2026-12-11",
      attendance_status: "izin",
      check_in_at: "",
      check_out_at: "",
      note: "Izin sakit",
    },
    manager,
  );

  assert.equal(submitted.attendance_status, "izin");
  assert.equal(submitted.attendance_reason, "Izin sakit");
  assert.equal(submitted.check_in_at, null);
  assert.equal(submitted.check_out_at, null);
  assert.equal(result.status, "izin");
  await assert.rejects(
    service.createRecord(
      {
        employee_id: 12,
        attendance_date: "2026-12-11",
        attendance_status: "izin",
        note: "",
      },
      manager,
    ),
    /Alasan penambahan wajib diisi/,
  );
});

test("manual attendance creation requires a manager, valid times, and a reason", async () => {
  const service = createAttendanceService(createModel());
  const payload = {
    employee_id: 12,
    attendance_date: "2026-12-11",
    check_in_at: "2026-12-11T09:00",
    check_out_at: "",
    note: "Penambahan manual",
  };

  await assert.rejects(
    service.createRecord(payload, employee),
    (error) => error.statusCode === 403,
  );
  await assert.rejects(
    service.createRecord(
      { ...payload, check_in_at: "2026-12-12T09:00" },
      manager,
    ),
    /Waktu check-in harus pada tanggal absensi/,
  );
  await assert.rejects(
    service.createRecord({ ...payload, note: "" }, manager),
    /Alasan penambahan wajib diisi/,
  );
});

test("duplicate manual attendance records return a conflict", async () => {
  const service = createAttendanceService(
    createModel({
      createManagedRecord: async () => {
        const error = new Error("Duplicate");
        error.code = "ER_DUP_ENTRY";
        throw error;
      },
    }),
  );

  await assert.rejects(
    service.createRecord(
      {
        employee_id: 12,
        attendance_date: "2026-12-11",
        check_in_at: "2026-12-11T09:00",
        note: "Penambahan manual",
      },
      manager,
    ),
    (error) => error.statusCode === 409,
  );
});

test("check-out accepts missing GPS and records the server time", async () => {
  let submitted;
  const service = createAttendanceService(
    createModel({
      checkOut: async (value) => {
        submitted = value;
        return {
          id: 5,
          attendance_date: value.date,
          check_in_at: `${value.date} 08:00:00`,
          check_out_at: value.checkOutAt,
          check_out_latitude: value.latitude,
          check_out_longitude: value.longitude,
          office_start_snapshot: "09:00:00",
          is_holiday_snapshot: 0,
        };
      },
    }),
    { now: () => new Date("2026-12-11T10:15:20.000Z") },
  );

  const result = await service.checkOut({}, employee);
  assert.equal(submitted.checkOutAt, "2026-12-11 17:15:20");
  assert.equal(submitted.latitude, null);
  assert.equal(submitted.longitude, null);
  assert.equal(submitted.accuracy, null);
  assert.equal(submitted.updatedBy, 12);
  assert.equal(result.status, "complete");
});

test("check-out records GPS coordinates when available", async () => {
  let submitted;
  const service = createAttendanceService(
    createModel({
      checkOut: async (value) => {
        submitted = value;
        return {
          id: 5,
          attendance_date: value.date,
          check_in_at: `${value.date} 08:00:00`,
          check_out_at: value.checkOutAt,
          check_out_latitude: value.latitude,
          check_out_longitude: value.longitude,
          office_start_snapshot: "09:00:00",
          is_holiday_snapshot: 0,
        };
      },
    }),
    { now: () => new Date("2026-12-11T10:15:20.000Z") },
  );

  await service.checkOut(
    { latitude: -6.21, longitude: 106.81, accuracy_m: 8 },
    employee,
  );
  assert.equal(submitted.latitude, -6.21);
  assert.equal(submitted.longitude, 106.81);
  assert.equal(submitted.accuracy, 8);
});

test("only managers can change the schedule and holidays", async () => {
  const service = createAttendanceService(createModel());
  await assert.rejects(service.settings(employee), (error) => error.statusCode === 403);
  await assert.rejects(
    service.updateSchedule(
      {
        office_start: "09:00",
        office_end: "17:00",
        weekly_holidays: [],
      },
      employee,
    ),
    (error) => error.statusCode === 403,
  );
  const result = await service.settings(manager);
  assert.equal(result.schedule, schedule);
});

test("employees with profiles can read one-off holidays", async () => {
  const holidays = [{ id: 4, holiday_date: "2020-01-01", name: "Libur" }];
  const service = createAttendanceService(
    createModel({ listHolidays: async () => holidays }),
  );
  const staff = { id: 20, id_karyawan: 24, peran: "staff" };

  assert.equal(await service.listHolidays(employee), holidays);
  assert.equal(await service.listHolidays(staff), holidays);
  await assert.rejects(
    service.listHolidays({ ...staff, id_karyawan: null }),
    (error) => error.statusCode === 403,
  );
  assert.equal(await service.listHolidays(manager), holidays);
});

test("monthly attendance report validates manager access and period", async () => {
  let reportArgs;
  const service = createAttendanceService(
    createModel({
      getMonthlyReportData: async (...args) => {
        reportArgs = args;
        return {
          employee: { id: 12, name: "Karyawan" },
          schedules: [],
          records: [],
          holidays: [],
        };
      },
    }),
    { now: () => new Date("2026-12-14T04:30:00.000Z") },
  );

  await assert.rejects(
    service.monthlyReport(
      { employee_id: "12", month: "2026-02" },
      { ...employee, peran: "staff" },
    ),
    (error) => error.statusCode === 403,
  );
  await assert.rejects(
    service.monthlyReport(
      { employee_id: "0", month: "2026-02" },
      manager,
    ),
    /Karyawan tidak valid/,
  );
  await assert.rejects(
    service.monthlyReport(
      { employee_id: "12", month: "2026-13" },
      manager,
    ),
    /YYYY-MM/,
  );

  const report = await service.monthlyReport(
    { employee_id: "12", month: "2024-02" },
    manager,
  );
  assert.deepEqual(reportArgs, [12, "2024-02-01", "2024-02-29"]);
  assert.equal(report.month, "2024-02");
  assert.deepEqual(report.employee, { id: 12, name: "Karyawan" });
  assert.equal(report.days.length, 29);
});

test("sales can read only their own monthly attendance report", async () => {
  let reportEmployeeId;
  const service = createAttendanceService(
    createModel({
      getMonthlyReportData: async (employeeId) => {
        reportEmployeeId = employeeId;
        return {
          employee: { id: employeeId, name: "Karyawan" },
          schedules: [],
          records: [],
          holidays: [],
        };
      },
    }),
  );

  const report = await service.monthlyReport(
    { employee_id: "12", month: "2026-02" },
    employee,
  );
  assert.equal(reportEmployeeId, 12);
  assert.equal(report.employee.id, 12);
  await assert.rejects(
    service.monthlyReport(
      { employee_id: "13", month: "2026-02" },
      employee,
    ),
    (error) => error.statusCode === 403,
  );
});

test("employees can list only their own attendance records", async () => {
  let recordFilters;
  const service = createAttendanceService(
    createModel({
      listRecords: async (filters) => {
        recordFilters = filters;
        return { items: [], total: 0 };
      },
    }),
  );

  await service.listRecords({ from: "2026-12-01", to: "2026-12-28" }, employee);
  assert.equal(recordFilters.employeeId, 12);
  assert.equal(recordFilters.includeInactive, false);

  const staff = { id: 20, id_karyawan: 24, peran: "staff" };
  await service.listRecords(
    { from: "2026-12-01", to: "2026-12-28" },
    staff,
  );
  assert.equal(recordFilters.employeeId, 24);
  assert.equal(recordFilters.includeInactive, false);

  await assert.rejects(
    service.listRecords(
      { from: "2026-12-01", to: "2026-12-28" },
      { ...employee, id_karyawan: null },
    ),
    (error) => error.statusCode === 403,
  );
  await assert.rejects(
    service.listRecords(
      { from: "2026-12-01", to: "2026-12-28" },
      { ...staff, id_karyawan: null },
    ),
    (error) => error.statusCode === 403,
  );
  await assert.rejects(
    service.listRecords(
      { from: "2026-12-01", to: "2026-12-28", include_inactive: "true" },
      staff,
    ),
    (error) => error.statusCode === 403,
  );
});

test("managers can include inactive attendance records in the list", async () => {
  let recordFilters;
  const service = createAttendanceService(
    createModel({
      listRecords: async (filters) => {
        recordFilters = filters;
        return { items: [], total: 0 };
      },
    }),
  );

  await service.listRecords({ include_inactive: "true" }, manager);
  assert.equal(recordFilters.employeeId, null);
  assert.equal(recordFilters.includeInactive, true);
});

test("only managers can deactivate and reactivate attendance records", async () => {
  let activeChange;
  const service = createAttendanceService(
    createModel({
      setRecordActive: async (value) => {
        activeChange = value;
        return {
          id: value.id,
          is_active: value.is_active,
          attendance_status: "hadir",
        };
      },
    }),
  );

  const deactivated = await service.setRecordActive(
    4,
    { is_active: false },
    manager,
  );
  assert.equal(activeChange.is_active, false);
  assert.equal(activeChange.changed_by, manager.id_karyawan);
  assert.equal(deactivated.status, "inactive");
  const reactivated = await service.setRecordActive(
    4,
    { is_active: true },
    manager,
  );
  assert.equal(reactivated.status, "checked_in");
  await assert.rejects(
    service.setRecordActive(4, { is_active: false }, employee),
    (error) => error.statusCode === 403,
  );
  await assert.rejects(
    service.setRecordActive(4, { is_active: "false" }, manager),
    /Status aktif absensi tidak valid/,
  );
});

test("monthly attendance report returns not found for an unknown employee", async () => {
  const service = createAttendanceService(
    createModel({ getMonthlyReportData: async () => null }),
  );

  await assert.rejects(
    service.monthlyReport(
      { employee_id: "999", month: "2026-12" },
      manager,
    ),
    (error) => error.statusCode === 404,
  );
});

test("holiday create and update accept past dates", async () => {
  const service = createAttendanceService(
    createModel({
      createHoliday: async (holiday) => ({ id: 4, ...holiday }),
      updateHoliday: async (id, holiday) => ({ id, ...holiday }),
    }),
    { now: () => new Date("2026-12-11T04:30:00.000Z") },
  );

  const created = await service.createHoliday(
    { holiday_date: "2020-01-01", name: "Libur lama" },
    manager,
  );
  const updated = await service.updateHoliday(
    4,
    { holiday_date: "2020-01-01", name: "Nama baru" },
    manager,
  );

  assert.equal(created.holiday_date, "2020-01-01");
  assert.equal(updated.name, "Nama baru");
});

test("holiday imports validate rows and pass selected duplicate mode", async () => {
  let imported;
  const service = createAttendanceService(
    createModel({
      importHolidays: async (...args) => {
        imported = args;
        return { created: ["2026-12-20"], updated: [], skipped: [] };
      },
    }),
  );
  const holidays = [
    { holiday_date: "2026-12-20", name: "Libur perusahaan" },
  ];

  await assert.rejects(
    service.importHolidays({ mode: "invalid", holidays }, manager),
    /Mode import hari libur tidak valid/,
  );
  await assert.rejects(
    service.importHolidays(
      {
        mode: "skip",
        holidays: [...holidays, ...holidays],
      },
      manager,
    ),
    /berulang/,
  );
  await assert.rejects(
    service.importHolidays({ mode: "skip", holidays }, employee),
    (error) => error.statusCode === 403,
  );

  await service.importHolidays({ mode: "update", holidays }, manager);
  assert.deepEqual(imported, [holidays, "update", manager.id_karyawan]);
});

test("weekly holidays suppress late warnings", async () => {
  const saturday = createAttendanceService(
    createModel({
      getScheduleForDate: async () => ({
        ...schedule,
        weekly_holidays: [6],
      }),
    }),
    { now: () => new Date("2026-12-11T19:00:00.000Z") },
  );

  const result = await saturday.me(employee);
  assert.equal(result.date, "2026-12-12");
  assert.equal(result.is_holiday, true);
  assert.deepEqual(result.warnings, []);
});

test("warns employees who have not checked in after the fixed start time", async () => {
  const service = createAttendanceService(createModel(), {
    now: () => new Date("2026-12-11T04:30:00.000Z"),
  });

  const result = await service.me(employee);
  assert.equal(result.status, "late_not_checked_in");
  assert.deepEqual(result.warnings, ["late"]);
});

test("date-specific holidays suppress late warnings", async () => {
  const service = createAttendanceService(
    createModel({
      getHoliday: async () => ({
        holiday_date: "2026-12-11",
        name: "Libur khusus",
      }),
    }),
    { now: () => new Date("2026-12-11T04:30:00.000Z") },
  );

  const result = await service.me(employee);
  assert.equal(result.status, "holiday");
  assert.equal(result.is_holiday, true);
  assert.deepEqual(result.warnings, []);
});

test("schedule changes apply from the next Jakarta date", async () => {
  let savedSchedule;
  const service = createAttendanceService(
    createModel({
      saveSchedule: async (value) => {
        savedSchedule = value;
      },
    }),
    { now: () => new Date("2026-12-11T04:30:00.000Z") },
  );

  const result = await service.updateSchedule(
    {
      office_start: "08:30",
      office_end: "16:30",
      weekly_holidays: [1, 6],
    },
    manager,
  );
  assert.equal(savedSchedule.effective_from, "2026-12-12");
  assert.deepEqual(savedSchedule.weekly_holidays, [1, 6]);
  assert.equal(result.saved_effective_from, "2026-12-12");
});

test("managers must provide a correction reason and cannot move attendance dates", async () => {
  const service = createAttendanceService(
    createModel({
      getRecordDate: async () => "2026-12-11",
    }),
  );

  await assert.rejects(
    service.correctRecord(
      4,
      {
        check_in_at: "2026-12-11T09:00",
        check_out_at: "",
        note: "",
      },
      manager,
    ),
    /Alasan koreksi wajib diisi/,
  );
  await assert.rejects(
    service.correctRecord(
      4,
      {
        check_in_at: "2026-12-12T09:00",
        check_out_at: "",
        note: "Koreksi",
      },
      manager,
    ),
    /Waktu check-in harus pada tanggal absensi/,
  );
});

test("corrections retain the manager identity and reason for the audit log", async () => {
  let correction;
  const service = createAttendanceService(
    createModel({
      getRecordDate: async () => "2026-12-11",
      correctRecord: async (value) => {
        correction = value;
        return {
          id: value.id,
          check_in_at: value.check_in_at,
          check_out_at: value.check_out_at,
          office_start_snapshot: "09:00:00",
          is_holiday_snapshot: 0,
        };
      },
    }),
  );

  await service.correctRecord(
    4,
    {
      check_in_at: "2026-12-11T09:00",
      check_out_at: "2026-12-11T17:00",
      note: "Koreksi berdasarkan formulir",
    },
    manager,
  );
  assert.equal(correction.changed_by, 3);
  assert.equal(correction.changed_by_name, "Manager");
  assert.equal(correction.note, "Koreksi berdasarkan formulir");
});

test("managers can correct an attendance record to full-day izin", async () => {
  let correction;
  const service = createAttendanceService(
    createModel({
      getRecordDate: async () => "2026-12-11",
      correctRecord: async (value) => {
        correction = value;
        return {
          id: value.id,
          attendance_status: value.attendance_status,
          attendance_reason: value.attendance_reason,
          check_in_at: value.check_in_at,
          check_out_at: value.check_out_at,
        };
      },
    }),
  );

  const result = await service.correctRecord(
    4,
    {
      attendance_status: "izin",
      check_in_at: "",
      check_out_at: "",
      note: "Izin keperluan keluarga",
    },
    manager,
  );

  assert.equal(correction.attendance_status, "izin");
  assert.equal(correction.attendance_reason, "Izin keperluan keluarga");
  assert.equal(correction.check_in_at, null);
  assert.equal(correction.check_out_at, null);
  assert.equal(result.status, "izin");
});

test("employees cannot check out a day recorded as izin", async () => {
  const service = createAttendanceService(
    createModel({
      getRecordForEmployeeDate: async () => ({
        id: 4,
        attendance_status: "izin",
        check_out_at: null,
      }),
    }),
    { now: () => new Date("2026-12-11T03:30:00.000Z") },
  );

  await assert.rejects(service.checkOut({}, employee), /tercatat sebagai izin/);
});

test("employee status reports izin without attendance warnings", async () => {
  const service = createAttendanceService(
    createModel({
      getRecordForEmployeeDate: async () => ({
        id: 4,
        attendance_status: "izin",
        attendance_reason: "Izin sakit",
        check_in_at: null,
        check_out_at: null,
        office_start_snapshot: "09:00:00",
        office_end_snapshot: "17:00:00",
        is_holiday_snapshot: 0,
      }),
    }),
    { now: () => new Date("2026-12-11T10:30:00.000Z") },
  );

  const result = await service.me(employee);
  assert.equal(result.status, "izin");
  assert.equal(result.record.status, "izin");
  assert.deepEqual(result.warnings, []);
  assert.equal(result.can_check_out, false);
});
