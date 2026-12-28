const parseJson = (value, fallback = {}) => {
  if (!value) return fallback;
  if (typeof value === "object") return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

const toOperationName = (action, entity, sourceChanges) => {
  if (entity === "produk") {
    return action === "delete" ? "DELETE_PRODUK" : "UPDATE_PRODUK";
  }
  if (entity === "attendance_record") {
    const changes = parseJson(sourceChanges);
    const fields =
      changes.affected?.[0]?.changes ||
      changes.attendance_record?.[action]?.fields ||
      {};
    return fields.check_in_at?.before == null &&
      fields.check_out_at?.before == null
      ? "CREATE_ATTENDANCE"
      : "CORRECT_ATTENDANCE";
  }
  return `${action || "update"}_${entity}`
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .toUpperCase();
};

const toAffectedEntries = (source, entityId, fallbackEntity) => {
  if (Array.isArray(source?.affected)) {
    return source.affected.flatMap((item) => {
      const entity = item.entity || fallbackEntity;
      const recordId = item.record_id ?? entityId;
      const itemChanges = parseJson(item.changes);
      const nested = toAffectedEntries(itemChanges, recordId, entity);
      if (nested.length === 1) {
        return [
          {
            ...nested[0],
            ...Object.fromEntries(
              Object.entries(item).filter(
                ([key]) => !["entity", "record_id", "changes"].includes(key),
              ),
            ),
          },
        ];
      }
      return nested;
    });
  }

  const entityChanges = fallbackEntity ? source?.[fallbackEntity] : null;
  if (entityChanges && typeof entityChanges === "object") {
    return Object.entries(entityChanges).map(([, details]) => {
      const entry = details && typeof details === "object" ? details : {};
      const { fields, ...metadata } = entry;
      return {
        entity: fallbackEntity,
        record_id: entityId,
        changes: fields || entry,
        ...metadata,
      };
    });
  }

  if (!fallbackEntity) return [];
  return [
    {
      entity: fallbackEntity,
      record_id: entityId,
      changes: source,
    },
  ];
};

export async function up(knex) {
  if (!(await knex.schema.hasColumn("audit_log", "operation_name"))) {
    await knex.schema.alterTable("audit_log", (table) => {
      table.string("operation_name", 64).nullable();
    });
  }

  const hasTableName = await knex.schema.hasColumn("audit_log", "table_name");
  const hasRecordId = await knex.schema.hasColumn("audit_log", "record_id");
  if (hasTableName) {
    const existingLogs = await knex("audit_log").select(
      "id",
      "table_name",
      "record_id",
      "action",
      "changes",
    );

    for (const log of existingLogs) {
      const oldChanges = parseJson(log.changes);
      const operationName = toOperationName(
        log.action,
        log.table_name,
        oldChanges,
      );
      const affected = toAffectedEntries(
        oldChanges,
        log.record_id,
        log.table_name,
      );

      await knex("audit_log")
        .where({ id: log.id })
        .update({
          operation_name: operationName,
          changes: JSON.stringify({ affected }),
        });
    }
  }

  if (await knex.schema.hasTable("attendance_correction_audit")) {
    const attendanceLogs = await knex("attendance_correction_audit").select(
      "attendance_id",
      "before_data",
      "after_data",
      "note",
      "changed_at",
      "changed_by",
      "changed_by_name",
    );

    for (const log of attendanceLogs) {
      const beforeData = parseJson(log.before_data);
      const afterData = parseJson(log.after_data);
      const isCreate =
        beforeData.check_in_at == null && beforeData.check_out_at == null;
      const operationName = isCreate
        ? "CREATE_ATTENDANCE"
        : "CORRECT_ATTENDANCE";

      const hasEntityId = await knex.schema.hasColumn("audit_log", "entity_id");
      let existingQuery = hasEntityId
        ? knex("audit_log").where({
            operation_name: operationName,
            entity_id: log.attendance_id,
            changed_at: log.changed_at,
          })
        : hasRecordId
          ? knex("audit_log").where({
              operation_name: operationName,
              record_id: log.attendance_id,
              changed_at: log.changed_at,
            })
          : null;
      if (existingQuery) {
        existingQuery =
          log.changed_by == null
            ? existingQuery.whereNull("changed_by")
            : existingQuery.where({ changed_by: log.changed_by });
      }
      const existing = existingQuery ? await existingQuery.first() : null;
      if (existing) continue;

      await knex("audit_log").insert({
        operation_name: operationName,
        ...(hasEntityId
          ? { entity_id: log.attendance_id }
          : { record_id: log.attendance_id }),
        changes: JSON.stringify({
          affected: [
            {
              entity: "attendance_record",
              record_id: log.attendance_id,
              changes: {
                check_in_at: {
                  before: beforeData.check_in_at ?? null,
                  after: afterData.check_in_at ?? null,
                },
                check_out_at: {
                  before: beforeData.check_out_at ?? null,
                  after: afterData.check_out_at ?? null,
                },
              },
              note: log.note,
              changed_by_name: log.changed_by_name,
            },
          ],
        }),
        changed_by: log.changed_by,
        changed_at: log.changed_at,
      });
    }
  }

  if (await knex.schema.hasColumn("audit_log", "table_name")) {
    const [oldIndexRows] = await knex.raw(
      "SELECT index_name FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'audit_log' AND index_name IN ('idx_audit_log_record', 'idx_audit_log_filter')",
    );
    const oldIndexes = new Set(oldIndexRows.map((row) => row.index_name));
    if (oldIndexes.size > 0) {
      await knex.schema.alterTable("audit_log", (table) => {
        if (oldIndexes.has("idx_audit_log_record")) {
          table.dropIndex(
            ["table_name", "record_id", "changed_at"],
            "idx_audit_log_record",
          );
        }
        if (oldIndexes.has("idx_audit_log_filter")) {
          table.dropIndex(
            ["table_name", "action", "changed_at"],
            "idx_audit_log_filter",
          );
        }
      });
    }
  }

  if (
    (await knex.schema.hasColumn("audit_log", "record_id")) &&
    !(await knex.schema.hasColumn("audit_log", "entity_id"))
  ) {
    await knex.schema.alterTable("audit_log", (table) => {
      table.renameColumn("record_id", "entity_id");
    });
  }

  if (await knex.schema.hasColumn("audit_log", "table_name")) {
    await knex.schema.alterTable("audit_log", (table) => {
      table.dropColumn("table_name");
      table.dropColumn("action");
    });
  }
  await knex.schema.alterTable("audit_log", (table) => {
    table.string("operation_name", 64).notNullable().alter();
  });

  const [entityIndexRows] = await knex.raw(
    "SELECT 1 FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'audit_log' AND index_name = 'idx_audit_log_entity' LIMIT 1",
  );
  const [operationIndexRows] = await knex.raw(
    "SELECT 1 FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'audit_log' AND index_name = 'idx_audit_log_operation' LIMIT 1",
  );
  const hasEntityIndex = entityIndexRows.length > 0;
  const hasOperationIndex = operationIndexRows.length > 0;
  await knex.schema.alterTable("audit_log", (table) => {
    if (!hasEntityIndex) {
      table.index(
        ["entity_id", "changed_at"],
        "idx_audit_log_entity",
      );
    }
    if (!hasOperationIndex) {
      table.index(
        ["operation_name", "changed_at"],
        "idx_audit_log_operation",
      );
    }
  });

  if (await knex.schema.hasTable("attendance_correction_audit")) {
    await knex.schema.dropTable("attendance_correction_audit");
  }
}

export async function down(knex) {
  if (!(await knex.schema.hasTable("attendance_correction_audit"))) {
    await knex.schema.createTable("attendance_correction_audit", (table) => {
      table.increments("id").primary();
      table.integer("attendance_id").unsigned().notNullable();
      table.json("before_data").notNullable();
      table.json("after_data").notNullable();
      table.string("note", 500).notNullable();
      table.timestamp("changed_at").notNullable().defaultTo(knex.fn.now());
      table.integer("changed_by").nullable();
      table.string("changed_by_name", 150).notNullable();
    });
  }

  await knex.schema.alterTable("audit_log", (table) => {
    table.dropIndex(["entity_id", "changed_at"], "idx_audit_log_entity");
    table.dropIndex(
      ["operation_name", "changed_at"],
      "idx_audit_log_operation",
    );
  });
  await knex.schema.alterTable("audit_log", (table) => {
    table.renameColumn("entity_id", "record_id");
    table.string("table_name", 64).nullable();
    table.string("action", 16).nullable();
  });

  const logs = await knex("audit_log").select(
    "id",
    "operation_name",
    "record_id",
    "changes",
    "changed_at",
    "changed_by",
  );
  for (const log of logs) {
    const changes = parseJson(log.changes);
    const affected = toAffectedEntries(changes, log.record_id)[0];
    const tableName =
      affected?.entity ||
      Object.keys(changes)[0] ||
      (log.operation_name?.includes("PRODUK") ? "produk" : "unknown");
    const operationName = String(log.operation_name || "");
    const actionName =
      operationName === "DELETE_PRODUK" ||
      operationName === "Delete Produk" ||
      operationName.startsWith("DELETE_")
        ? "delete"
        : operationName === "CREATE_ATTENDANCE" ||
            operationName === "Tambah Absensi" ||
            operationName.startsWith("CREATE_")
          ? "create"
          : "update";
    const { entity: _entity, record_id: _recordId, changes: fields, ...metadata } =
      affected || {};
    const details = { fields: fields || {}, ...metadata };
    await knex("audit_log")
      .where({ id: log.id })
      .update({
        table_name: tableName,
        action: actionName,
        changes: JSON.stringify({
          [tableName]: {
            [actionName]: details,
          },
        }),
      });

    if (tableName === "attendance_record") {
      const fields = details.fields || {};
      await knex("attendance_correction_audit").insert({
        attendance_id: log.record_id,
        before_data: JSON.stringify({
          check_in_at: fields.check_in_at?.before ?? null,
          check_out_at: fields.check_out_at?.before ?? null,
        }),
        after_data: JSON.stringify({
          check_in_at: fields.check_in_at?.after ?? null,
          check_out_at: fields.check_out_at?.after ?? null,
        }),
        note: details.note || "Koreksi absensi",
        changed_at: log.changed_at,
        changed_by: log.changed_by,
        changed_by_name: details.changed_by_name || "Pengguna",
      });
    }
  }

  await knex("audit_log").where("table_name", "attendance_record").del();

  await knex.schema.alterTable("audit_log", (table) => {
    table.string("table_name", 64).notNullable().alter();
    table.string("action", 16).notNullable().alter();
    table.dropColumn("operation_name");
  });
  await knex.schema.alterTable("audit_log", (table) => {
    table.index(
      ["table_name", "record_id", "changed_at"],
      "idx_audit_log_record",
    );
    table.index(
      ["table_name", "action", "changed_at"],
      "idx_audit_log_filter",
    );
  });
}
