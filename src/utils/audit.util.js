export const normalizeAuditValue = (value) => {
  if (value === undefined || value === null) return null;
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return value;
  }
  return JSON.stringify(value);
};

export const getIndonesiaDateTime = (value = new Date()) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(value);
  const part = (type) => parts.find((item) => item.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")} ${part("hour")}:${part("minute")}:${part("second")}`;
};

export const AUDIT_OPERATIONS = Object.freeze({
  PRODUCT_UPDATE: "UPDATE_PRODUK",
  PRODUCT_DELETE: "DELETE_PRODUK",
  ATTENDANCE_CREATE: "CREATE_ATTENDANCE",
  ATTENDANCE_CORRECT: "CORRECT_ATTENDANCE",
  ATTENDANCE_DEACTIVATE: "DEACTIVATE_ATTENDANCE",
  ATTENDANCE_REACTIVATE: "REACTIVATE_ATTENDANCE",
});

export const buildAuditEntry = ({
  operationName,
  entityId,
  tableName,
  action,
  before = {},
  after = {},
  fields,
  extra = {},
  affected = [],
  changedBy,
  changedAt,
}) => {
  const fieldChanges = {};

  for (const field of fields) {
    const beforeValue = normalizeAuditValue(before[field]);
    const afterValue = normalizeAuditValue(after[field]);
    if (beforeValue === afterValue) continue;
    fieldChanges[field] = { before: beforeValue, after: afterValue };
  }

  if (
    Object.keys(fieldChanges).length === 0 &&
    Object.keys(extra).length === 0 &&
    affected.length === 0
  )
    return [];

  return [
    {
      operation_name: operationName,
      entity_id: entityId,
      changes: {
        affected:
          affected.length > 0
            ? affected
            : [
                {
                  entity: tableName,
                  record_id: entityId,
                  changes: fieldChanges,
                  ...extra,
                },
              ],
      },
      changed_by: changedBy,
      changed_at: changedAt,
    },
  ];
};
