import { buildMonthlyAttendanceReport } from "./attendance-report.utils.js";

const TIME_ZONE = "Asia/Jakarta";
const MANAGER_ROLES = new Set(["admin", "owner", "super"]);
const ATTENDANCE_STATUSES = new Set(["hadir", "izin"]);
const WEEKDAY_COUNT = 7;

const httpError = (message, statusCode = 400) =>
  Object.assign(new Error(message), { statusCode });

const dateParts = (date, timeZone = TIME_ZONE) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  return Object.fromEntries(parts.map(({ type, value }) => [type, value]));
};

const timeParts = (date, timeZone = TIME_ZONE) => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  return Object.fromEntries(parts.map(({ type, value }) => [type, value]));
};

export const getJakartaDateTime = (date) => {
  const dateValues = dateParts(date);
  const timeValues = timeParts(date);
  return {
    date: `${dateValues.year}-${dateValues.month}-${dateValues.day}`,
    time: `${timeValues.hour}:${timeValues.minute}:${timeValues.second}`,
  };
};

const parsePositiveId = (value, label) => {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw httpError(`${label} tidak valid.`);
  }
  return id;
};

const parseDate = (value, label) => {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    Number(value.slice(0, 4)) < 1000
  ) {
    throw httpError(`${label} harus berupa tanggal YYYY-MM-DD yang valid.`);
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== value
  ) {
    throw httpError(`${label} harus berupa tanggal YYYY-MM-DD yang valid.`);
  }
  return value;
};

const parseMonth = (value) => {
  if (
    typeof value !== "string" ||
    !/^\d{4}-(?:0[1-9]|1[0-2])$/.test(value) ||
    Number(value.slice(0, 4)) < 1000
  ) {
    throw httpError("Periode harus berupa bulan YYYY-MM yang valid.");
  }
  return value;
};

const parseTime = (value, label) => {
  if (
    typeof value !== "string" ||
    !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value)
  ) {
    throw httpError(`${label} harus berformat HH:mm.`);
  }
  return value.length === 5 ? `${value}:00` : value;
};

const parseDateTime = (value, label) => {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(
      value,
    )
  ) {
    throw httpError(`${label} harus berformat tanggal dan waktu Jakarta.`);
  }
  const [date, time] = value.split("T");
  parseDate(date, label);
  return `${date} ${parseTime(time, label)}`;
};

const parseAttendanceStatus = (value) => {
  const status = value ?? "hadir";
  if (!ATTENDANCE_STATUSES.has(status)) {
    throw httpError("Status absensi tidak valid.");
  }
  return status;
};

const parseCoordinate = (value, label, min, max) => {
  const coordinate = Number(value);
  if (!Number.isFinite(coordinate) || coordinate < min || coordinate > max) {
    throw httpError(`${label} tidak valid.`);
  }
  return coordinate;
};

const parseLocation = (payload) => {
  const hasLatitude = payload?.latitude !== null && payload?.latitude !== undefined;
  const hasLongitude =
    payload?.longitude !== null && payload?.longitude !== undefined;
  if (!hasLatitude && !hasLongitude) {
    if (payload?.accuracy_m !== null && payload?.accuracy_m !== undefined) {
      throw httpError("Akurasi GPS memerlukan koordinat.");
    }
    return { latitude: null, longitude: null, accuracy: null };
  }
  if (!hasLatitude || !hasLongitude) {
    throw httpError("Latitude dan longitude harus diisi bersama.");
  }

  const accuracy =
    payload?.accuracy_m === null || payload?.accuracy_m === undefined
      ? null
      : Number(payload.accuracy_m);
  if (accuracy !== null && (!Number.isFinite(accuracy) || accuracy < 0)) {
    throw httpError("Akurasi GPS tidak valid.");
  }
  return {
    latitude: parseCoordinate(payload?.latitude, "Latitude", -90, 90),
    longitude: parseCoordinate(payload?.longitude, "Longitude", -180, 180),
    accuracy,
  };
};

const getEmployeeId = (user) => {
  const id = Number(user?.id_karyawan);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw httpError("Akun tidak terhubung dengan data karyawan.", 403);
  }
  return id;
};

const getAuditId = (user) => {
  const id = Number(user?.id_karyawan);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

const getAuditName = (user) =>
  String(user?.nama ?? user?.username ?? "Pengguna").trim().slice(0, 150) ||
  "Pengguna";

const assertManager = (user) => {
  if (!MANAGER_ROLES.has(user?.peran)) {
    throw httpError("Anda tidak memiliki akses untuk mengelola absensi.", 403);
  }
};

const parseWeekdays = (value) => {
  if (!Array.isArray(value) || value.length > WEEKDAY_COUNT) {
    throw httpError("Hari libur mingguan tidak valid.");
  }
  const weekdays = value.map((day) => {
    const weekday = Number(day);
    if (!Number.isInteger(weekday) || weekday < 0 || weekday >= WEEKDAY_COUNT) {
      throw httpError("Hari libur mingguan tidak valid.");
    }
    return weekday;
  });
  if (new Set(weekdays).size !== weekdays.length) {
    throw httpError("Hari libur mingguan tidak boleh berulang.");
  }
  return weekdays.sort((left, right) => left - right);
};

const parseSchedule = (payload) => {
  const officeStart = parseTime(payload?.office_start, "Jam masuk");
  const officeEnd = parseTime(payload?.office_end, "Jam pulang");
  if (officeStart >= officeEnd) {
    throw httpError("Jam pulang harus setelah jam masuk pada hari yang sama.");
  }
  return {
    office_start: officeStart,
    office_end: officeEnd,
    weekly_holidays: parseWeekdays(payload?.weekly_holidays),
  };
};

const getWeekday = (date) => {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
};

const isHoliday = (date, schedule, holiday) =>
  Boolean(
    holiday ||
      schedule?.weekly_holidays?.includes(getWeekday(date)),
  );

const toComparableTime = (value) => {
  if (typeof value !== "string") return "";
  return value.includes(" ") ? value.slice(11, 19) : value.slice(0, 8);
};

const buildRecordStatus = (record) => {
  if (record.is_active === false || Number(record.is_active) === 0) {
    return { ...record, is_late: false, status: "inactive" };
  }
  if (record.attendance_status === "izin") {
    return { ...record, is_late: false, status: "izin" };
  }
  const late =
    Number(record.is_holiday_snapshot) !== 1 &&
    record.office_start_snapshot &&
    toComparableTime(record.check_in_at) >
      toComparableTime(record.office_start_snapshot);
  return {
    ...record,
    is_late: Boolean(late),
    status: record.check_out_at
      ? "complete"
      : late
        ? "late"
        : "checked_in",
  };
};

const parsePageValue = (value, fallback, min, max, label) => {
  const parsed = Number(value ?? fallback);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw httpError(`${label} tidak valid.`);
  }
  return parsed;
};

const parseHolidayInput = (payload) => {
  const holidayDate = parseDate(payload?.holiday_date, "Tanggal libur");
  const name = String(payload?.name ?? "").trim();
  if (!name || name.length > 150) {
    throw httpError("Nama libur wajib diisi (maksimal 150 karakter).");
  }
  return { holiday_date: holidayDate, name };
};

const parseHolidayImport = (payload) => {
  const mode = payload?.mode;
  if (mode !== "skip" && mode !== "update") {
    throw httpError("Mode import hari libur tidak valid.");
  }
  if (!Array.isArray(payload?.holidays) || payload.holidays.length === 0) {
    throw httpError("File harus berisi minimal satu hari libur.");
  }

  const seenDates = new Set();
  const holidays = payload.holidays.map((holiday, index) => {
    const rowNumber = index + 2;
    let parsed;
    try {
      parsed = parseHolidayInput(holiday);
    } catch (error) {
      throw httpError(`Baris ${rowNumber}: ${error.message}`);
    }
    if (seenDates.has(parsed.holiday_date)) {
      throw httpError(
        `Tanggal ${parsed.holiday_date} berulang pada baris ${rowNumber}.`,
      );
    }
    seenDates.add(parsed.holiday_date);
    return parsed;
  });

  return { mode, holidays };
};

export const createAttendanceService = (model, { now = () => new Date() } = {}) => {
  const getCurrentDateTime = () => getJakartaDateTime(now());

  const getHolidayData = async (date, schedule) => {
    const holiday = await model.getHoliday(date);
    return {
      holiday,
      isHoliday: isHoliday(date, schedule, holiday),
    };
  };

  const getEmployeeToday = async (user) => {
    const employeeId = getEmployeeId(user);
    const current = getCurrentDateTime();
    const weekday = getWeekday(current.date);
    const [schedule, holiday] = await Promise.all([
      model.getScheduleForDate(current.date),
      model.getHoliday(current.date),
    ]);
    const isTodayHoliday = isHoliday(current.date, schedule, holiday);
    const record = await model.getRecordForEmployeeDate(
      employeeId,
      current.date,
    );
    const isRecordActive =
      !record || (record.is_active !== false && Number(record.is_active) !== 0);
    const warnings = [];
    if (schedule && !isTodayHoliday && isRecordActive) {
      const officeStart = toComparableTime(schedule.office_start);
      const officeEnd = toComparableTime(schedule.office_end);
      if (
        (record?.check_in_at &&
          toComparableTime(record.check_in_at) > officeStart) ||
        (!record && current.time > officeStart)
      ) {
        warnings.push("late");
      }
      if (
        record?.check_in_at &&
        !record.check_out_at &&
        current.time >= officeEnd
      ) {
        warnings.push("missing_checkout");
      }
    }
    const status = record && !isRecordActive
      ? "inactive"
      : record?.attendance_status === "izin"
        ? "izin"
      : !schedule
        ? "schedule_unconfigured"
        : isTodayHoliday
          ? !record
            ? "holiday"
            : record.check_out_at
              ? "holiday_complete"
              : "holiday_checked_in"
          : !record
            ? warnings.includes("late")
              ? "late_not_checked_in"
              : "not_checked_in"
            : record.check_out_at
              ? "complete"
              : warnings.includes("missing_checkout")
                ? "checkout_overdue"
                : warnings.includes("late")
                  ? "late_checked_in"
                  : "checked_in";

    return {
      date: current.date,
      current_time: current.time,
      weekday,
      timezone: TIME_ZONE,
      schedule,
      is_holiday: isTodayHoliday,
      holiday,
      record: record ? buildRecordStatus(record) : null,
      status,
      warnings,
      can_check_in: Boolean(schedule && !record),
      can_check_out: Boolean(
        record &&
          isRecordActive &&
          record.attendance_status !== "izin" &&
          !record.check_out_at,
      ),
    };
  };

  return {
    async me(user) {
      return getEmployeeToday(user);
    },

    async checkIn(payload, user) {
      const employeeId = getEmployeeId(user);
      const current = getCurrentDateTime();
      const schedule = await model.getScheduleForDate(current.date);
      if (!schedule) {
        throw httpError("Jam kerja belum dikonfigurasi oleh manajemen.", 409);
      }
      const { holiday } = await getHolidayData(current.date, schedule);
      const existing = await model.getRecordForEmployeeDate(
        employeeId,
        current.date,
      );
      if (existing && Number(existing.is_active) === 0) {
        throw httpError(
          "Catatan absensi hari ini nonaktif. Minta manajer mengaktifkannya kembali.",
          409,
        );
      }
      const location = parseLocation(payload);
      try {
        const record = await model.createRecord({
          id_karyawan: employeeId,
          attendance_date: current.date,
          schedule_effective_from: schedule.effective_from,
          office_start_snapshot: schedule.office_start,
          office_end_snapshot: schedule.office_end,
          is_holiday_snapshot: isHoliday(current.date, schedule, holiday),
          attendance_status: "hadir",
          attendance_reason: null,
          check_in_at: `${current.date} ${current.time}`,
          check_in_latitude: location.latitude,
          check_in_longitude: location.longitude,
          check_in_accuracy_m: location.accuracy,
          created_by: getAuditId(user),
          updated_by: getAuditId(user),
        });
        return buildRecordStatus(record);
      } catch (error) {
        if (error?.code === "ER_DUP_ENTRY") {
          throw httpError("Anda sudah check-in hari ini.", 409);
        }
        throw error;
      }
    },

    async checkOut(payload, user) {
      const employeeId = getEmployeeId(user);
      const current = getCurrentDateTime();
      const location = parseLocation(payload);
      const record = await model.checkOut({
        employeeId,
        date: current.date,
        checkOutAt: `${current.date} ${current.time}`,
        latitude: location.latitude,
        longitude: location.longitude,
        accuracy: location.accuracy,
        updatedBy: getAuditId(user),
        updatedByName: getAuditName(user),
      });
      if (!record) {
        const existing = await model.getRecordForEmployeeDate(
          employeeId,
          current.date,
        );
        if (!existing) {
          throw httpError("Anda belum check-in hari ini.", 409);
        }
        if (existing.attendance_status === "izin") {
          throw httpError("Hari ini tercatat sebagai izin.", 409);
        }
        if (
          existing.is_active === false ||
          Number(existing.is_active) === 0
        ) {
          throw httpError(
            "Catatan absensi hari ini nonaktif. Minta manajer mengaktifkannya kembali.",
            409,
          );
        }
        throw httpError("Anda sudah check-out hari ini.", 409);
      }
      return buildRecordStatus(record);
    },

    async createRecord(payload, user) {
      assertManager(user);
      const employeeId = parsePositiveId(payload?.employee_id, "Karyawan");
      const attendanceDate = parseDate(
        payload?.attendance_date,
        "Tanggal absensi",
      );
      const attendanceStatus = parseAttendanceStatus(
        payload?.attendance_status,
      );
      const checkInAt =
        attendanceStatus === "izin"
          ? null
          : parseDateTime(payload?.check_in_at, "Waktu check-in");
      if (checkInAt && checkInAt.slice(0, 10) !== attendanceDate) {
        throw httpError("Waktu check-in harus pada tanggal absensi.");
      }
      const checkOutAt =
        attendanceStatus === "izin" ||
        payload?.check_out_at == null ||
        payload.check_out_at === ""
          ? null
          : parseDateTime(payload.check_out_at, "Waktu check-out");
      if (
        checkOutAt &&
        (!checkInAt ||
          checkOutAt.slice(0, 10) !== attendanceDate ||
          checkOutAt <= checkInAt)
      ) {
        throw httpError("Waktu check-out harus setelah check-in pada tanggal yang sama.");
      }
      const note = String(payload?.note ?? "").trim();
      if (!note || note.length > 500) {
        throw httpError("Alasan penambahan wajib diisi (maksimal 500 karakter).");
      }

      if (!(await model.getEmployee(employeeId))) {
        throw httpError("Karyawan tidak ditemukan.", 404);
      }
      const schedule = await model.getScheduleForDate(attendanceDate);
      const { holiday } = await getHolidayData(attendanceDate, schedule);
      try {
        const record = await model.createManagedRecord({
          id_karyawan: employeeId,
          attendance_date: attendanceDate,
          schedule_effective_from: schedule?.effective_from ?? null,
          office_start_snapshot: schedule?.office_start ?? null,
          office_end_snapshot: schedule?.office_end ?? null,
          is_holiday_snapshot: isHoliday(attendanceDate, schedule, holiday),
          attendance_status: attendanceStatus,
          attendance_reason:
            attendanceStatus === "izin" ? note : null,
          check_in_at: checkInAt,
          check_in_latitude: null,
          check_in_longitude: null,
          check_in_accuracy_m: null,
          check_out_at: checkOutAt,
          check_out_latitude: null,
          check_out_longitude: null,
          check_out_accuracy_m: null,
          created_by: getAuditId(user),
          updated_by: getAuditId(user),
          updated_by_name_snapshot: getAuditName(user),
          note,
          changed_by: getAuditId(user),
          changed_by_name: getAuditName(user),
        });
        return buildRecordStatus(record);
      } catch (error) {
        if (error?.code === "ER_DUP_ENTRY") {
          throw httpError(
            "Sudah ada catatan absensi untuk karyawan pada tanggal tersebut.",
            409,
          );
        }
        throw error;
      }
    },

    async settings(user) {
      assertManager(user);
      const current = getCurrentDateTime();
      return model.getSettings(current.date);
    },

    async listHolidays(user) {
      if (!MANAGER_ROLES.has(user?.peran)) getEmployeeId(user);
      return model.listHolidays();
    },

    async importHolidays(payload, user) {
      assertManager(user);
      const { mode, holidays } = parseHolidayImport(payload);
      try {
        return await model.importHolidays(
          holidays,
          mode,
          getAuditId(user),
        );
      } catch (error) {
        if (error?.code === "ER_DUP_ENTRY") {
          throw httpError(
            "Data hari libur berubah saat import; muat ulang lalu coba lagi.",
            409,
          );
        }
        throw error;
      }
    },

    async updateSchedule(payload, user) {
      assertManager(user);
      const data = parseSchedule(payload);
      const currentDate = getCurrentDateTime().date;
      const currentSchedule = await model.getScheduleForDate(currentDate);
      const effectiveFrom = currentSchedule
        ? addDays(currentDate, 1)
        : currentDate;
      await model.saveSchedule({
        ...data,
        effective_from: effectiveFrom,
        created_by: getAuditId(user),
        updated_by: getAuditId(user),
      });
      return {
        ...(await model.getSettings(currentDate)),
        saved_effective_from: effectiveFrom,
      };
    },

    async createHoliday(payload, user) {
      assertManager(user);
      const data = parseHolidayInput(payload);
      try {
        return await model.createHoliday({
          ...data,
          created_by: getAuditId(user),
          updated_by: getAuditId(user),
        });
      } catch (error) {
        if (error?.code === "ER_DUP_ENTRY") {
          throw httpError("Tanggal tersebut sudah terdaftar sebagai libur.", 409);
        }
        throw error;
      }
    },

    async updateHoliday(idValue, payload, user) {
      assertManager(user);
      const id = parsePositiveId(idValue, "Tanggal libur");
      const data = parseHolidayInput(payload);
      let updated;
      try {
        updated = await model.updateHoliday(id, {
          ...data,
          updated_by: getAuditId(user),
        });
      } catch (error) {
        if (error?.code === "ER_DUP_ENTRY") {
          throw httpError("Tanggal tersebut sudah terdaftar sebagai libur.", 409);
        }
        throw error;
      }
      if (!updated) throw httpError("Tanggal libur tidak ditemukan.", 404);
      return updated;
    },

    async removeHoliday(idValue, user) {
      assertManager(user);
      const id = parsePositiveId(idValue, "Tanggal libur");
      if (!(await model.removeHoliday(id))) {
        throw httpError("Tanggal libur tidak ditemukan.", 404);
      }
      return { id };
    },

    async listRecords(query, user) {
      const isManager = MANAGER_ROLES.has(user?.peran);
      const employeeId = isManager ? null : getEmployeeId(user);
      const currentDate = getCurrentDateTime().date;
      const currentMonth = `${currentDate.slice(0, 7)}-01`;
      const from = query.from ? parseDate(query.from, "Tanggal awal") : currentMonth;
      const to = query.to ? parseDate(query.to, "Tanggal akhir") : currentDate;
      if (from > to) {
        throw httpError("Tanggal awal tidak boleh melewati tanggal akhir.");
      }
      const search = String(query.search ?? "").trim();
      if (search.length > 100) {
        throw httpError("Pencarian maksimal 100 karakter.");
      }
      const includeInactiveValue = query.include_inactive;
      if (
        includeInactiveValue !== undefined &&
        !["true", "false"].includes(String(includeInactiveValue))
      ) {
        throw httpError("Filter data nonaktif tidak valid.");
      }
      const includeInactive = includeInactiveValue === "true";
      if (includeInactive && !isManager) {
        throw httpError(
          "Anda tidak memiliki akses untuk melihat absensi nonaktif.",
          403,
        );
      }
      const limit = parsePageValue(query.limit, 25, 1, 100, "Batas data");
      const offset = parsePageValue(
        query.offset,
        0,
        0,
        10000000,
        "Posisi data",
      );
      const result = await model.listRecords({
        from,
        to,
        search,
        employeeId,
        includeInactive,
        limit,
        offset,
      });
      return {
        ...result,
        items: result.items.map(buildRecordStatus),
      };
    },

    async setRecordActive(idValue, payload, user) {
      assertManager(user);
      const id = parsePositiveId(idValue, "Absensi");
      if (typeof payload?.is_active !== "boolean") {
        throw httpError("Status aktif absensi tidak valid.");
      }
      const record = await model.setRecordActive({
        id,
        is_active: payload.is_active,
        changed_by: getAuditId(user),
        changed_by_name: getAuditName(user),
      });
      if (!record) throw httpError("Data absensi tidak ditemukan.", 404);
      return buildRecordStatus(record);
    },

    async monthlyReport(query, user) {
      const isManager = MANAGER_ROLES.has(user?.peran);
      if (!isManager && user?.peran !== "sales") assertManager(user);
      const employeeId = parsePositiveId(query?.employee_id, "Karyawan");
      if (!isManager && Number(user?.id_karyawan) !== employeeId) {
        assertManager(user);
      }
      const month = parseMonth(query?.month);
      const [year, monthNumber] = month.split("-").map(Number);
      const lastDay = new Date(Date.UTC(year, monthNumber, 0))
        .getUTCDate()
        .toString()
        .padStart(2, "0");
      const current = getCurrentDateTime();
      const reportData = await model.getMonthlyReportData(
        employeeId,
        `${month}-01`,
        `${month}-${lastDay}`,
      );
      if (!reportData) throw httpError("Karyawan tidak ditemukan.", 404);
      return buildMonthlyAttendanceReport({
        ...reportData,
        month,
        today: current.date,
        currentTime: current.time,
      });
    },

    async correctRecord(idValue, payload, user) {
      assertManager(user);
      const id = parsePositiveId(idValue, "Absensi");
      const attendanceStatus = parseAttendanceStatus(
        payload?.attendance_status,
      );
      const note = String(payload?.note ?? "").trim();
      if (!note || note.length > 500) {
        throw httpError("Alasan koreksi wajib diisi (maksimal 500 karakter).");
      }
      const attendanceDate = await model.getRecordDate(id);
      if (!attendanceDate) throw httpError("Data absensi tidak ditemukan.", 404);
      const checkInAt =
        attendanceStatus === "izin"
          ? null
          : parseDateTime(payload?.check_in_at, "Waktu check-in");
      if (checkInAt && checkInAt.slice(0, 10) !== attendanceDate) {
        throw httpError("Waktu check-in harus pada tanggal absensi.");
      }
      const checkOutAt =
        attendanceStatus === "izin" ||
        payload?.check_out_at == null ||
        payload.check_out_at === ""
          ? null
          : parseDateTime(payload.check_out_at, "Waktu check-out");
      if (
        checkOutAt &&
        (!checkInAt ||
          checkOutAt.slice(0, 10) !== attendanceDate ||
          checkOutAt <= checkInAt)
      ) {
        throw httpError("Waktu check-out harus setelah check-in pada tanggal yang sama.");
      }
      const record = await model.correctRecord({
        id,
        check_in_at: checkInAt,
        check_out_at: checkOutAt,
        attendance_status: attendanceStatus,
        attendance_reason:
          attendanceStatus === "izin" ? note : null,
        note,
        changed_by: getAuditId(user),
        changed_by_name: getAuditName(user),
      });
      if (!record) throw httpError("Data absensi tidak ditemukan.", 404);
      return buildRecordStatus(record);
    },

    async correctionHistory(idValue, user) {
      assertManager(user);
      const id = parsePositiveId(idValue, "Absensi");
      if (!(await model.getRecordDate(id))) {
        throw httpError("Data absensi tidak ditemukan.", 404);
      }
      return model.getCorrectionHistory(id);
    },
  };
};

const addDays = (date, days) => {
  const parsed = new Date(`${date}T00:00:00.000Z`);
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
};
