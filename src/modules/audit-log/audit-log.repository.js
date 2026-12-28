import db from "../../config/knex.js";

const parseChanges = (value) => {
  if (typeof value === "string") return JSON.parse(value);
  return value ?? { affected: [] };
};

export const createAuditLogRepository = (database = db) => ({
  async list({
    operation_name,
    entity,
    changed_by,
    date_from,
    date_to,
    page,
    pageSize,
  }) {
    const applyFilters = (query) => {
      if (operation_name.length) {
        query.whereIn("audit.operation_name", operation_name);
      }
      if (entity) {
        query.whereRaw(
          "JSON_CONTAINS(??, JSON_OBJECT('entity', ?), '$.affected') = 1",
          ["audit.changes", entity],
        );
      }
      if (changed_by) {
        query.where("audit.changed_by", changed_by);
      }
      if (date_from) {
        query.where(
          "audit.changed_at",
          ">=",
          date_from.length === 10 ? `${date_from} 00:00:00` : date_from,
        );
      }
      if (date_to) {
        if (date_to.length > 10) {
          query.where("audit.changed_at", "<=", date_to);
        } else {
          const dateExclusive = new Date(`${date_to}T00:00:00.000Z`);
          dateExclusive.setUTCDate(dateExclusive.getUTCDate() + 1);
          query.where(
            "audit.changed_at",
            "<",
            `${dateExclusive.toISOString().slice(0, 10)} 00:00:00`,
          );
        }
      }
      return query;
    };

    const [countRow, rows] = await Promise.all([
      applyFilters(database("audit_log as audit"))
        .count({ total: "audit.id" })
        .first(),
      applyFilters(
        database("audit_log as audit")
          .leftJoin("karyawan as actor", "actor.id", "audit.changed_by")
          .select(
            "audit.id",
            "audit.operation_name",
            "audit.entity_id",
            "audit.changes",
            "audit.changed_by",
            "audit.changed_at",
            database.raw("COALESCE(??, 'Pengguna') as ??", [
              "actor.nama",
              "changed_by_name",
            ]),
          )
          .orderBy("audit.changed_at", "desc")
          .orderBy("audit.id", "desc"),
      )
        .limit(pageSize)
        .offset((page - 1) * pageSize),
    ]);

    const total = Number(countRow?.total ?? 0);
    return {
      items: rows.map((row) => ({
        ...row,
        changes: parseChanges(row.changes),
      })),
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    };
  },
});

export default createAuditLogRepository();
