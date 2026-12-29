const formatDate = (year, month, day) =>
  `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

const getWeekday = (date) => {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
};

const toComparableTime = (value) => {
  if (typeof value !== "string") return "";
  return value.includes(" ") ? value.slice(11, 19) : value.slice(0, 8);
};

export const buildMonthlyAttendanceReport = ({
  month,
  employee,
  schedules,
  holidays,
  records,
  today,
  currentTime,
}) => {
  const [year, monthNumber] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const schedulesByDate = [...schedules].sort((left, right) =>
    left.effective_from.localeCompare(right.effective_from),
  );
  const holidayByDate = new Map(
    holidays.map((holiday) => [holiday.holiday_date, holiday]),
  );
  const recordByDate = new Map(
    records.map((record) => [record.attendance_date, record]),
  );
  let scheduleIndex = 0;
  let effectiveSchedule = null;
  const days = [];

  for (let dayNumber = 1; dayNumber <= daysInMonth; dayNumber += 1) {
    const date = formatDate(year, monthNumber, dayNumber);
    while (
      scheduleIndex < schedulesByDate.length &&
      schedulesByDate[scheduleIndex].effective_from <= date
    ) {
      effectiveSchedule = schedulesByDate[scheduleIndex];
      scheduleIndex += 1;
    }

    const record = recordByDate.get(date) ?? null;
    const dateHoliday = holidayByDate.get(date) ?? null;
    const isWeeklyHoliday = Boolean(
      effectiveSchedule?.weekly_holidays?.includes(getWeekday(date)),
    );
    const isHoliday = Boolean(
      dateHoliday || isWeeklyHoliday || Number(record?.is_holiday_snapshot) === 1,
    );
    const isScheduledWorkday = Boolean(effectiveSchedule && !isHoliday);
    const officeStart =
      record?.office_start_snapshot ?? effectiveSchedule?.office_start;
    const officeEnd =
      record?.office_end_snapshot ?? effectiveSchedule?.office_end;
    const isIzin = record?.attendance_status === "izin";
    const isLate = Boolean(
      record &&
        !isIzin &&
        isScheduledWorkday &&
        officeStart &&
        toComparableTime(record.check_in_at) > toComparableTime(officeStart),
    );
    const isEarlyCheckout = Boolean(
      record &&
        !isIzin &&
        isScheduledWorkday &&
        record.check_out_at &&
        officeEnd &&
        toComparableTime(record.check_out_at) < toComparableTime(officeEnd),
    );
    const isPastDate = date < today;
    const currentWorkdayEnded =
      date === today && officeEnd && currentTime >= toComparableTime(officeEnd);
    const isMissingCheckout = Boolean(
      record &&
        !isIzin &&
        isScheduledWorkday &&
        !record.check_out_at &&
        (isPastDate || currentWorkdayEnded),
    );

    let status;
    if (isIzin) {
      status = "izin";
    } else if (!effectiveSchedule) {
      status = record ? "recorded_unconfigured" : "unconfigured";
    } else if (isHoliday) {
      status = record ? "holiday_attendance" : "holiday";
    } else if (record) {
      status = isLate ? "late" : "present";
    } else if (date > today) {
      status = "upcoming";
    } else if (date === today) {
      status = "pending";
    } else {
      status = "absent";
    }

    days.push({
      date,
      day: dayNumber,
      weekday: getWeekday(date),
      status,
      is_holiday: isHoliday,
      holiday_name:
        dateHoliday?.name ??
        (isWeeklyHoliday ? "Libur mingguan" : isHoliday ? "Hari libur" : null),
      is_scheduled_workday: isScheduledWorkday,
      is_present: Boolean(record && !isIzin && isScheduledWorkday),
      is_late: isLate,
      is_absent: status === "absent",
      is_early_checkout: isEarlyCheckout,
      is_missing_checkout: isMissingCheckout,
      holiday: dateHoliday
        ? {
            id: dateHoliday.id,
            name: dateHoliday.name,
          }
        : null,
      attendance: record
        ? {
            id: record.id,
            check_in_at: record.check_in_at,
            check_out_at: record.check_out_at,
            attendance_status: record.attendance_status ?? "hadir",
            attendance_reason: record.attendance_reason ?? null,
            office_start: officeStart ?? null,
            office_end: officeEnd ?? null,
            is_edited: Boolean(record.is_edited),
            correction_note: record.correction_note ?? null,
            correction_by_name: record.correction_by_name ?? null,
          }
        : null,
    });
  }

  return {
    month,
    from: formatDate(year, monthNumber, 1),
    to: formatDate(year, monthNumber, daysInMonth),
    employee,
    summary: {
      scheduled_workdays: days.filter((day) => day.is_scheduled_workday).length,
      present: days.filter((day) => day.is_present).length,
      izin: days.filter((day) => day.status === "izin").length,
      late: days.filter((day) => day.is_late).length,
      absent: days.filter((day) => day.is_absent).length,
      holidays: days.filter((day) => day.is_holiday).length,
      early_checkouts: days.filter((day) => day.is_early_checkout).length,
      missing_checkouts: days.filter((day) => day.is_missing_checkout).length,
    },
    days,
  };
};
