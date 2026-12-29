import db from "../../config/knex.js";
import { AUDIT_OPERATIONS } from "../../utils/audit.util.js";

const parseJson = (value, fallback = {}) => {
  if (!value) return fallback;
  if (typeof value === "object") return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

const isAttendanceActive = (value) =>
  value !== false && Number(value) !== 0;

const formatDate = (database, column, alias) =>
  database.raw("DATE_FORMAT(??, '%Y-%m-%d') as ??", [column, alias]);

const formatTime = (database, column, alias) =>
  database.raw("DATE_FORMAT(??, '%H:%i:%s') as ??", [column, alias]);

const formatDateTime = (database, column, alias) =>
  database.raw("DATE_FORMAT(??, '%Y-%m-%d %H:%i:%s') as ??", [
    column,
    alias,
  ]);

const recordQuery = (database) =>
  database("attendance_record as attendance")
    .join("karyawan as employee", "employee.id", "attendance.id_karyawan")
    .leftJoin("karyawan as creator", "creator.id", "attendance.created_by")
    .leftJoin("karyawan as updater", "updater.id", "attendance.updated_by")
    .select(
      "attendance.id",
      "attendance.id_karyawan",
      "employee.nama as employee_name",
      formatDate(database, "attendance.attendance_date", "attendance_date"),
      formatDate(
        database,
        "attendance.schedule_effective_from",
        "schedule_effective_from",
      ),
      formatTime(
        database,
        "attendance.office_start_snapshot",
        "office_start_snapshot",
      ),
      formatTime(
        database,
        "attendance.office_end_snapshot",
        "office_end_snapshot",
      ),
      "attendance.is_holiday_snapshot",
      "attendance.is_active",
      "attendance.attendance_status",
      "attendance.attendance_reason",
      formatDateTime(database, "attendance.check_in_at", "check_in_at"),
      "attendance.check_in_latitude",
      "attendance.check_in_longitude",
      "attendance.check_in_accuracy_m",
      formatDateTime(database, "attendance.check_out_at", "check_out_at"),
      "attendance.check_out_latitude",
      "attendance.check_out_longitude",
      "attendance.check_out_accuracy_m",
      "attendance.created_at",
      "attendance.created_by",
      "creator.nama as created_by_name",
      "attendance.updated_at",
      "attendance.updated_by",
      database.raw(
        "COALESCE(??, ??) as ??",
        [
          "updater.nama",
          "attendance.updated_by_name_snapshot",
          "updated_by_name",
        ],
      ),
    );

export const createAttendanceModel = (database = db) => ({
  async getScheduleForDate(date) {
    const schedule = await database("attendance_schedule")
      .select(
        "id",
        formatDate(database, "effective_from", "effective_from"),
        formatTime(database, "office_start", "office_start"),
        formatTime(database, "office_end", "office_end"),
      )
      .where("effective_from", "<=", date)
      .orderBy("effective_from", "desc")
      .first();
    if (!schedule) return null;
    const days = await database("attendance_schedule_weekly_holiday")
      .select("weekday")
      .where("schedule_id", schedule.id)
      .orderBy("weekday");
    return {
      ...schedule,
      weekly_holidays: days.map((row) => Number(row.weekday)),
    };
  },

  async getHoliday(date) {
    const row = await database("attendance_holiday")
      .select(
        "id",
        formatDate(database, "holiday_date", "holiday_date"),
        "name",
      )
      .where("holiday_date", date)
      .first();
    return row ?? null;
  },

  async listHolidays() {
    return database("attendance_holiday")
      .select(
        "id",
        formatDate(database, "holiday_date", "holiday_date"),
        "name",
        "created_at",
        "created_by",
        "updated_at",
        "updated_by",
      )
      .orderBy("holiday_date");
  },

  async getSettings(date) {
    const tomorrow = new Date(`${date}T00:00:00.000Z`);
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    const nextDate = tomorrow.toISOString().slice(0, 10);
    const [schedule, upcomingSchedule, holidays] = await Promise.all([
      this.getScheduleForDate(date),
      database("attendance_schedule")
        .select(
          "id",
          formatDate(database, "effective_from", "effective_from"),
          formatTime(database, "office_start", "office_start"),
          formatTime(database, "office_end", "office_end"),
        )
        .where("effective_from", ">", date)
        .orderBy("effective_from")
        .first(),
      database("attendance_holiday")
        .select(
          "id",
          formatDate(database, "holiday_date", "holiday_date"),
          "name",
          "updated_at",
          "updated_by",
        )
        .where("holiday_date", ">=", date)
        .orderBy("holiday_date")
        .limit(366),
    ]);
    if (upcomingSchedule) {
      const days = await database("attendance_schedule_weekly_holiday")
        .select("weekday")
        .where("schedule_id", upcomingSchedule.id)
        .orderBy("weekday");
      upcomingSchedule.weekly_holidays = days.map((row) => Number(row.weekday));
    }
    return {
      timezone: "Asia/Jakarta",
      effective_date: upcomingSchedule?.effective_from ?? nextDate,
      schedule,
      upcoming_schedule: upcomingSchedule ?? null,
      holidays,
    };
  },

  async saveSchedule(data) {
    return database.transaction(async (trx) => {
      const existing = await trx("attendance_schedule")
        .select("id")
        .where("effective_from", data.effective_from)
        .first();
      let scheduleId;
      if (existing) {
        scheduleId = existing.id;
        await trx("attendance_schedule")
          .where({ id: scheduleId })
          .update({
            office_start: data.office_start,
            office_end: data.office_end,
            updated_by: data.updated_by,
            updated_at: trx.fn.now(),
          });
      } else {
        const [id] = await trx("attendance_schedule").insert({
          effective_from: data.effective_from,
          office_start: data.office_start,
          office_end: data.office_end,
          created_by: data.created_by,
          updated_by: data.updated_by,
        });
        scheduleId = id;
      }

      await trx("attendance_schedule_weekly_holiday")
        .where({ schedule_id: scheduleId })
        .del();
      if (data.weekly_holidays.length) {
        await trx("attendance_schedule_weekly_holiday").insert(
          data.weekly_holidays.map((weekday) => ({
            schedule_id: scheduleId,
            weekday,
          })),
        );
      }
      return scheduleId;
    });
  },

  async createHoliday(data) {
    const [id] = await database("attendance_holiday").insert(data);
    return database("attendance_holiday")
      .select(
        "id",
        formatDate(database, "holiday_date", "holiday_date"),
        "name",
      )
      .where({ id })
      .first();
  },

  async importHolidays(holidays, mode, auditId) {
    return database.transaction(async (trx) => {
      const existing = await trx("attendance_holiday")
        .select(
          "id",
          formatDate(trx, "holiday_date", "holiday_date"),
          "name",
        )
        .whereIn(
          "holiday_date",
          holidays.map(({ holiday_date }) => holiday_date),
        );
      const existingByDate = new Map(
        existing.map((holiday) => [holiday.holiday_date, holiday]),
      );
      const result = {
        created: [],
        updated: [],
        skipped: [],
        unchanged: [],
      };

      for (const holiday of holidays) {
        const current = existingByDate.get(holiday.holiday_date);
        if (current && mode === "skip") {
          result.skipped.push({
            holiday_date: holiday.holiday_date,
            name: holiday.name,
          });
          continue;
        }

        if (current && current.name === holiday.name) {
          result.unchanged.push(holiday.holiday_date);
          continue;
        }

        if (current) {
          await trx("attendance_holiday")
            .where({ id: current.id })
            .update({
              name: holiday.name,
              updated_by: auditId,
              updated_at: trx.fn.now(),
            });
          result.updated.push(holiday.holiday_date);
          continue;
        }

        await trx("attendance_holiday").insert({
          ...holiday,
          created_by: auditId,
          updated_by: auditId,
        });
        result.created.push(holiday.holiday_date);
      }

      return result;
    });
  },

  async updateHoliday(id, data) {
    const existing = await database("attendance_holiday")
      .select("id")
      .where({ id })
      .first();
    if (!existing) return null;
    await database("attendance_holiday")
      .where({ id })
      .update({ ...data, updated_at: database.fn.now() });
    return database("attendance_holiday")
      .select(
        "id",
        formatDate(database, "holiday_date", "holiday_date"),
        "name",
      )
      .where({ id })
      .first();
  },

  async removeHoliday(id) {
    return Boolean(await database("attendance_holiday").where({ id }).del());
  },

  async createRecord(data) {
    const [id] = await database("attendance_record").insert(data);
    return recordQuery(database).where("attendance.id", id).first();
  },

  async createManagedRecord({
    note,
    changed_by,
    changed_by_name,
    ...record
  }) {
    return database.transaction(async (trx) => {
      const [id] = await trx("attendance_record").insert(record);
      await trx("audit_log").insert({
        operation_name: AUDIT_OPERATIONS.ATTENDANCE_CREATE,
        entity_id: id,
        changes: JSON.stringify({
          affected: [
            {
              entity: "attendance_record",
              record_id: id,
              changes: {
                check_in_at: { before: null, after: record.check_in_at },
                check_out_at: { before: null, after: record.check_out_at },
                attendance_status: {
                  before: null,
                  after: record.attendance_status,
                },
                attendance_reason: {
                  before: null,
                  after: record.attendance_reason,
                },
              },
              note,
              changed_by_name,
            },
          ],
        }),
        changed_by,
      });
      return recordQuery(trx).where("attendance.id", id).first();
    });
  },

  async getEmployee(id) {
    return database("karyawan").select("id").where({ id }).first();
  },

  async getRecordForEmployeeDate(employeeId, date) {
    return recordQuery(database)
      .where("attendance.id_karyawan", employeeId)
      .andWhere("attendance.attendance_date", date)
      .first();
  },

  async checkOut({
    employeeId,
    date,
    checkOutAt,
    latitude,
    longitude,
    accuracy,
    updatedBy,
    updatedByName,
  }) {
    const affectedRows = await database("attendance_record")
      .where({
        id_karyawan: employeeId,
        attendance_date: date,
      })
      .where("is_active", true)
      .whereNull("check_out_at")
      .whereNot("attendance_status", "izin")
      .update({
        check_out_at: checkOutAt,
        check_out_latitude: latitude,
        check_out_longitude: longitude,
        check_out_accuracy_m: accuracy,
        updated_by: updatedBy,
        updated_by_name_snapshot: updatedByName,
        updated_at: database.fn.now(),
      });
    return affectedRows
      ? this.getRecordForEmployeeDate(employeeId, date)
      : null;
  },

  async listRecords({
    from,
    to,
    search,
    employeeId,
    includeInactive,
    limit,
    offset,
  }) {
    const applyFilters = (query) => {
      query
        .where("attendance.attendance_date", ">=", from)
        .andWhere("attendance.attendance_date", "<=", to);
      if (!includeInactive) query.andWhere("attendance.is_active", true);
      if (employeeId !== null && employeeId !== undefined) {
        query.andWhere("attendance.id_karyawan", employeeId);
      }
      if (search) query.where("employee.nama", "like", `%${search}%`);
      return query;
    };
    const [items, count] = await Promise.all([
      applyFilters(recordQuery(database))
        .orderBy("attendance.attendance_date", "desc")
        .orderBy("employee.nama")
        .orderBy("attendance.id", "desc")
        .limit(limit)
        .offset(offset),
      applyFilters(
        database("attendance_record as attendance").join(
          "karyawan as employee",
          "employee.id",
          "attendance.id_karyawan",
        ),
      )
        .count({ total: "attendance.id" })
        .first(),
    ]);
    return { items, total: Number(count?.total ?? 0) };
  },

  async setRecordActive({
    id,
    is_active,
    changed_by,
    changed_by_name,
  }) {
    return database.transaction(async (trx) => {
      const current = await recordQuery(trx).where("attendance.id", id).first();
      if (!current) return null;
      const currentIsActive = isAttendanceActive(current.is_active);
      if (currentIsActive === is_active) return current;

      await trx("attendance_record").where({ id }).update({
        is_active,
        updated_by: changed_by,
        updated_by_name_snapshot: changed_by_name,
        updated_at: trx.fn.now(),
      });
      await trx("audit_log").insert({
        operation_name: is_active
          ? AUDIT_OPERATIONS.ATTENDANCE_REACTIVATE
          : AUDIT_OPERATIONS.ATTENDANCE_DEACTIVATE,
        entity_id: id,
        changes: JSON.stringify({
          affected: [
            {
              entity: "attendance_record",
              record_id: id,
              changes: {
                check_in_at: {
                  before: current.check_in_at,
                  after: current.check_in_at,
                },
                check_out_at: {
                  before: current.check_out_at,
                  after: current.check_out_at,
                },
                attendance_status: {
                  before: current.attendance_status,
                  after: current.attendance_status,
                },
                attendance_reason: {
                  before: current.attendance_reason,
                  after: current.attendance_reason,
                },
                is_active: {
                  before: currentIsActive,
                  after: is_active,
                },
              },
              note: is_active
                ? "Catatan absensi diaktifkan kembali."
                : "Catatan absensi dinonaktifkan.",
              changed_by_name,
            },
          ],
        }),
        changed_by,
      });
      return recordQuery(trx).where("attendance.id", id).first();
    });
  },

  async getMonthlyReportData(employeeId, from, to) {
    const employee = await database("karyawan")
      .select("id", "nama")
      .where({ id: employeeId })
      .first();
    if (!employee) return null;

    const scheduleQuery = () =>
      database("attendance_schedule").select(
        "id",
        formatDate(database, "effective_from", "effective_from"),
        formatTime(database, "office_start", "office_start"),
        formatTime(database, "office_end", "office_end"),
      );
    const [
      previousSchedule,
      periodSchedules,
      records,
      holidays,
      correctionRows,
    ] =
      await Promise.all([
        scheduleQuery()
          .where("effective_from", "<=", from)
          .orderBy("effective_from", "desc")
          .first(),
        scheduleQuery()
          .where("effective_from", ">", from)
          .andWhere("effective_from", "<=", to)
          .orderBy("effective_from"),
        recordQuery(database)
          .where("attendance.id_karyawan", employeeId)
          .andWhere("attendance.is_active", true)
          .andWhereBetween("attendance.attendance_date", [from, to])
          .orderBy("attendance.attendance_date"),
        database("attendance_holiday")
          .select(
            "id",
            formatDate(database, "holiday_date", "holiday_date"),
            "name",
          )
          .whereBetween("holiday_date", [from, to]),
        database("audit_log as audit")
          .join(
            "attendance_record as attendance",
            "attendance.id",
            "audit.entity_id",
          )
          .leftJoin("karyawan as actor", "actor.id", "audit.changed_by")
          .select(
            "audit.id",
            "audit.entity_id as attendance_id",
            "audit.operation_name",
            "audit.changes",
            "audit.changed_at",
            database.raw(
              "COALESCE(??, 'Pengguna') as ??",
              ["actor.nama", "changed_by_name"],
            ),
          )
          .where("attendance.id_karyawan", employeeId)
          .whereIn("audit.operation_name", [
            AUDIT_OPERATIONS.ATTENDANCE_CREATE,
            AUDIT_OPERATIONS.ATTENDANCE_CORRECT,
            AUDIT_OPERATIONS.ATTENDANCE_DEACTIVATE,
            AUDIT_OPERATIONS.ATTENDANCE_REACTIVATE,
          ])
          .andWhereBetween("attendance.attendance_date", [from, to])
          .orderBy("audit.changed_at", "desc")
          .orderBy("audit.id", "desc"),
      ]);
    const latestAuditByAttendanceId = new Map();
    for (const audit of correctionRows) {
      const attendanceId = Number(audit.attendance_id);
      const changes = parseJson(audit.changes);
      const details = changes.affected?.find(
        (item) => item.entity === "attendance_record",
      );
      audit.note = details?.note || "";
      audit.changed_by_name =
        details?.changed_by_name || audit.changed_by_name || "Pengguna";
      if (!latestAuditByAttendanceId.has(attendanceId)) {
        latestAuditByAttendanceId.set(attendanceId, audit);
      }
    }
    const schedules = [
      ...(previousSchedule ? [previousSchedule] : []),
      ...periodSchedules,
    ];
    const scheduleIds = schedules.map(({ id }) => id);
    const weeklyHolidayRows = scheduleIds.length
      ? await database("attendance_schedule_weekly_holiday")
          .select("schedule_id", "weekday")
          .whereIn("schedule_id", scheduleIds)
      : [];
    const weeklyHolidaysBySchedule = new Map();
    for (const row of weeklyHolidayRows) {
      const days = weeklyHolidaysBySchedule.get(row.schedule_id) ?? [];
      days.push(Number(row.weekday));
      weeklyHolidaysBySchedule.set(row.schedule_id, days);
    }

    return {
      employee: { id: Number(employee.id), name: employee.nama },
      schedules: schedules.map((schedule) => ({
        ...schedule,
        weekly_holidays: weeklyHolidaysBySchedule.get(schedule.id) ?? [],
      })),
      records: records.map((record) => ({
        ...record,
        is_edited: latestAuditByAttendanceId.has(Number(record.id)),
        is_active: isAttendanceActive(record.is_active),
        correction_note:
          latestAuditByAttendanceId.get(Number(record.id))?.note ?? null,
        correction_by_name:
          latestAuditByAttendanceId.get(Number(record.id))?.changed_by_name ??
          null,
      })),
      holidays,
    };
  },

  async getRecordDate(id) {
    const row = await database("attendance_record")
      .select(formatDate(database, "attendance_date", "attendance_date"))
      .where({ id })
      .first();
    return row?.attendance_date ?? null;
  },

  async correctRecord({
    id,
    check_in_at,
    check_out_at,
    attendance_status,
    attendance_reason,
    note,
    changed_by,
    changed_by_name,
  }) {
    return database.transaction(async (trx) => {
      const current = await recordQuery(trx).where("attendance.id", id).first();
      if (!current) return null;
      const beforeData = {
        check_in_at: current.check_in_at,
        check_out_at: current.check_out_at,
        attendance_status: current.attendance_status,
        attendance_reason: current.attendance_reason,
      };
      const afterData = {
        check_in_at,
        check_out_at,
        attendance_status,
        attendance_reason,
      };
      await trx("attendance_record").where({ id }).update({
        check_in_at,
        check_out_at,
        attendance_status,
        attendance_reason,
        updated_by: changed_by,
        updated_by_name_snapshot: changed_by_name,
        updated_at: trx.fn.now(),
      });
      await trx("audit_log").insert({
        operation_name: AUDIT_OPERATIONS.ATTENDANCE_CORRECT,
        entity_id: id,
        changes: JSON.stringify({
          affected: [
            {
              entity: "attendance_record",
              record_id: id,
              changes: {
                check_in_at: {
                  before: beforeData.check_in_at,
                  after: afterData.check_in_at,
                },
                check_out_at: {
                  before: beforeData.check_out_at,
                  after: afterData.check_out_at,
                },
                attendance_status: {
                  before: beforeData.attendance_status,
                  after: afterData.attendance_status,
                },
                attendance_reason: {
                  before: beforeData.attendance_reason,
                  after: afterData.attendance_reason,
                },
              },
              note,
              changed_by_name,
            },
          ],
        }),
        changed_by,
      });
      return recordQuery(trx).where("attendance.id", id).first();
    });
  },

  async getCorrectionHistory(id) {
    const rows = await database("audit_log as audit")
      .leftJoin("karyawan as actor", "actor.id", "audit.changed_by")
      .select(
        "audit.id",
        "audit.entity_id",
        "audit.operation_name",
        "audit.changes",
        formatDateTime(database, "audit.changed_at", "changed_at"),
        "audit.changed_by",
        database.raw(
          "COALESCE(??, 'Pengguna') as ??",
          ["actor.nama", "changed_by_name"],
        ),
      )
      .where("audit.entity_id", id)
      .whereIn("audit.operation_name", [
        AUDIT_OPERATIONS.ATTENDANCE_CREATE,
        AUDIT_OPERATIONS.ATTENDANCE_CORRECT,
        AUDIT_OPERATIONS.ATTENDANCE_DEACTIVATE,
        AUDIT_OPERATIONS.ATTENDANCE_REACTIVATE,
      ])
      .orderBy("audit.changed_at", "desc")
      .orderBy("audit.id", "desc");

    return rows.map((row) => {
      const changes = parseJson(row.changes);
      const details = changes.affected?.find(
        (item) => item.entity === "attendance_record",
      );
      const fields = details?.changes || {};
      return {
        id: row.id,
        attendance_id: row.entity_id,
        before_data: {
          check_in_at: fields.check_in_at?.before ?? null,
          check_out_at: fields.check_out_at?.before ?? null,
          attendance_status:
            fields.attendance_status?.before ??
            (row.operation_name === AUDIT_OPERATIONS.ATTENDANCE_CREATE
              ? null
              : "hadir"),
          attendance_reason: fields.attendance_reason?.before ?? null,
          is_active:
            fields.is_active?.before ??
            (row.operation_name === AUDIT_OPERATIONS.ATTENDANCE_CREATE
              ? null
              : true),
        },
        after_data: {
          check_in_at: fields.check_in_at?.after ?? null,
          check_out_at: fields.check_out_at?.after ?? null,
          attendance_status: fields.attendance_status?.after ?? "hadir",
          attendance_reason: fields.attendance_reason?.after ?? null,
          is_active: fields.is_active?.after ?? true,
        },
        note: details?.note || "",
        changed_at: row.changed_at,
        changed_by: row.changed_by,
        changed_by_name:
          details?.changed_by_name || row.changed_by_name || "Pengguna",
      };
    });
  },
});

export default createAttendanceModel();
