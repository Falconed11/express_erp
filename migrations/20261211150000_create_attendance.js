export async function up(knex) {
  await knex.schema.createTable("attendance_schedule", (table) => {
    table.increments("id").primary();
    table.date("effective_from").notNullable().unique();
    table.time("office_start").notNullable();
    table.time("office_end").notNullable();
    table.timestamp("created_at").notNullable().defaultTo(knex.fn.now());
    table.integer("created_by").nullable();
    table.timestamp("updated_at").notNullable().defaultTo(knex.fn.now());
    table.integer("updated_by").nullable();
    table
      .foreign("created_by", "fk_attendance_schedule_created_by")
      .references("id")
      .inTable("karyawan")
      .onUpdate("CASCADE")
      .onDelete("SET NULL");
    table
      .foreign("updated_by", "fk_attendance_schedule_updated_by")
      .references("id")
      .inTable("karyawan")
      .onUpdate("CASCADE")
      .onDelete("SET NULL");
  });

  await knex.schema.createTable(
    "attendance_schedule_weekly_holiday",
    (table) => {
      table.integer("schedule_id").unsigned().notNullable();
      table.integer("weekday").unsigned().notNullable();
      table.primary(["schedule_id", "weekday"]);
      table
        .foreign("schedule_id", "fk_attendance_weekly_holiday_schedule")
        .references("id")
        .inTable("attendance_schedule")
        .onUpdate("CASCADE")
        .onDelete("CASCADE");
    },
  );

  await knex.schema.createTable("attendance_holiday", (table) => {
    table.increments("id").primary();
    table.date("holiday_date").notNullable().unique();
    table.string("name", 150).notNullable();
    table.timestamp("created_at").notNullable().defaultTo(knex.fn.now());
    table.integer("created_by").nullable();
    table.timestamp("updated_at").notNullable().defaultTo(knex.fn.now());
    table.integer("updated_by").nullable();
    table
      .foreign("created_by", "fk_attendance_holiday_created_by")
      .references("id")
      .inTable("karyawan")
      .onUpdate("CASCADE")
      .onDelete("SET NULL");
    table
      .foreign("updated_by", "fk_attendance_holiday_updated_by")
      .references("id")
      .inTable("karyawan")
      .onUpdate("CASCADE")
      .onDelete("SET NULL");
  });

  await knex.schema.createTable("attendance_record", (table) => {
    table.increments("id").primary();
    table.integer("id_karyawan").notNullable();
    table.date("attendance_date").notNullable();
    table.date("schedule_effective_from").nullable();
    table.time("office_start_snapshot").nullable();
    table.time("office_end_snapshot").nullable();
    table.boolean("is_holiday_snapshot").notNullable().defaultTo(false);
    table.datetime("check_in_at").notNullable();
    table.decimal("check_in_latitude", 10, 7).notNullable();
    table.decimal("check_in_longitude", 10, 7).notNullable();
    table.decimal("check_in_accuracy_m", 10, 2).nullable();
    table.datetime("check_out_at").nullable();
    table.decimal("check_out_latitude", 10, 7).nullable();
    table.decimal("check_out_longitude", 10, 7).nullable();
    table.decimal("check_out_accuracy_m", 10, 2).nullable();
    table.timestamp("created_at").notNullable().defaultTo(knex.fn.now());
    table.integer("created_by").nullable();
    table.timestamp("updated_at").notNullable().defaultTo(knex.fn.now());
    table.integer("updated_by").nullable();
    table.string("updated_by_name_snapshot", 150).nullable();
    table.unique(["id_karyawan", "attendance_date"], {
      indexName: "uq_attendance_employee_date",
    });
    table.index(["attendance_date", "id_karyawan"], "idx_attendance_date_employee");
    table
      .foreign("id_karyawan", "fk_attendance_record_employee")
      .references("id")
      .inTable("karyawan")
      .onUpdate("CASCADE")
      .onDelete("RESTRICT");
    table
      .foreign("created_by", "fk_attendance_record_created_by")
      .references("id")
      .inTable("karyawan")
      .onUpdate("CASCADE")
      .onDelete("SET NULL");
    table
      .foreign("updated_by", "fk_attendance_record_updated_by")
      .references("id")
      .inTable("karyawan")
      .onUpdate("CASCADE")
      .onDelete("SET NULL");
  });

  await knex.schema.createTable("attendance_correction_audit", (table) => {
    table.increments("id").primary();
    table.integer("attendance_id").unsigned().notNullable();
    table.json("before_data").notNullable();
    table.json("after_data").notNullable();
    table.string("note", 500).notNullable();
    table.timestamp("changed_at").notNullable().defaultTo(knex.fn.now());
    table.integer("changed_by").nullable();
    table.string("changed_by_name", 150).notNullable();
    table.index(["attendance_id", "changed_at"], "idx_attendance_audit_record");
    table
      .foreign("attendance_id", "fk_attendance_audit_record")
      .references("id")
      .inTable("attendance_record")
      .onUpdate("CASCADE")
      .onDelete("CASCADE");
    table
      .foreign("changed_by", "fk_attendance_audit_changed_by")
      .references("id")
      .inTable("karyawan")
      .onUpdate("CASCADE")
      .onDelete("SET NULL");
  });
}

export async function down(knex) {
  await knex.schema.dropTableIfExists("attendance_correction_audit");
  await knex.schema.dropTableIfExists("attendance_record");
  await knex.schema.dropTableIfExists("attendance_holiday");
  await knex.schema.dropTableIfExists("attendance_schedule_weekly_holiday");
  await knex.schema.dropTableIfExists("attendance_schedule");
}
