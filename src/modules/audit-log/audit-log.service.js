import { AUDIT_OPERATIONS } from "../../utils/audit.util.js";

const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 100;

export const AUDIT_OPERATION_GROUPS = Object.freeze([
  Object.freeze({
    entity: "produk",
    operationNames: Object.freeze([
      AUDIT_OPERATIONS.PRODUCT_UPDATE,
      AUDIT_OPERATIONS.PRODUCT_DELETE,
    ]),
  }),
  Object.freeze({
    entity: "attendance_record",
    operationNames: Object.freeze([
      AUDIT_OPERATIONS.ATTENDANCE_CREATE,
      AUDIT_OPERATIONS.ATTENDANCE_CORRECT,
    ]),
  }),
]);

const invalid = (message) =>
  Object.assign(new Error(message), { statusCode: 400 });

const parsePositiveInteger = (value, label, fallback) => {
  if (value === undefined || value === "") return fallback;
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number <= 0) {
    throw invalid(`${label} harus berupa bilangan bulat positif.`);
  }
  return number;
};

const parseDateOnly = (value, label) => {
  if (value === undefined || value === "") return "";
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    Number.isNaN(Date.parse(`${value}T00:00:00Z`)) ||
    new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value
  ) {
    throw invalid(`${label} harus berupa tanggal YYYY-MM-DD yang valid.`);
  }
  return value;
};

const parseDateFilter = (value, label) => {
  if (value === undefined || value === "") return "";
  if (typeof value !== "string") {
    throw invalid(`${label} harus berupa tanggal atau waktu yang valid.`);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return parseDateOnly(value, label);
  }

  const match =
    /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
  if (!match) {
    throw invalid(`${label} harus berupa tanggal atau waktu yang valid.`);
  }

  const [, dateValue, hourValue, minuteValue, secondValue = "00"] = match;
  const date = parseDateOnly(dateValue, label);
  if (
    Number(hourValue) > 23 ||
    Number(minuteValue) > 59 ||
    Number(secondValue) > 59
  ) {
    throw invalid(`${label} harus berupa tanggal atau waktu yang valid.`);
  }
  return `${date} ${hourValue}:${minuteValue}:${secondValue}`;
};

const getDateTimeBoundary = (value, endOfDate) => {
  if (!value) return "";
  return value.length === 10
    ? `${value} ${endOfDate ? "23:59:59" : "00:00:00"}`
    : value;
};

export const normalizeAuditLogFilters = (query = {}) => {
  const page = parsePositiveInteger(query.page, "Halaman", 1);
  const pageSize = parsePositiveInteger(
    query.pageSize,
    "Jumlah per halaman",
    DEFAULT_PAGE_SIZE,
  );
  if (pageSize > MAX_PAGE_SIZE) {
    throw invalid(`Jumlah per halaman maksimal ${MAX_PAGE_SIZE}.`);
  }

  let operationValues = [];
  if (Array.isArray(query.operation_name)) {
    operationValues = query.operation_name;
  } else if (query.operation_name !== undefined) {
    operationValues = [query.operation_name];
  }
  const operationNames = [
    ...new Set(
      operationValues.map((operationName) => {
        if (typeof operationName !== "string") {
          throw invalid("Nama operasi tidak valid.");
        }
        const normalizedName = operationName.trim();
        if (normalizedName.length > 64) {
          throw invalid("Nama operasi maksimal 64 karakter.");
        }
        return normalizedName;
      }),
    ),
  ].filter(Boolean);

  const entity = String(query.entity ?? "").trim();
  if (entity && !/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(entity)) {
    throw invalid("Jenis entitas tidak valid.");
  }

  const changedBy = query.changed_by
    ? parsePositiveInteger(query.changed_by, "Karyawan", null)
    : null;
  const dateFrom = parseDateFilter(query.date_from, "Tanggal mulai");
  const dateTo = parseDateFilter(query.date_to, "Tanggal akhir");
  if (
    dateFrom &&
    dateTo &&
    getDateTimeBoundary(dateFrom, false) >
      getDateTimeBoundary(dateTo, true)
  ) {
    throw invalid("Tanggal mulai tidak boleh setelah tanggal akhir.");
  }

  return {
    operation_name: operationNames,
    entity,
    changed_by: changedBy,
    date_from: dateFrom,
    date_to: dateTo,
    page,
    pageSize,
  };
};

export const createAuditLogService = (repository) => ({
  async list(query) {
    const filters = normalizeAuditLogFilters(query);
    const result = await repository.list(filters);
    return {
      ...result,
      operationGroups: AUDIT_OPERATION_GROUPS,
      operationNames: [
        ...new Set(
          AUDIT_OPERATION_GROUPS.flatMap((group) => group.operationNames),
        ),
      ],
    };
  },
});

export default createAuditLogService;
