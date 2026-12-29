export async function up(knex) {
  await knex.schema.alterTable("attendance_record", (table) => {
    table.string("attendance_status", 16).notNullable().defaultTo("hadir");
    table.string("attendance_reason", 500).nullable();
    table.datetime("check_in_at").nullable().alter();
  });
}

export async function down(knex) {
  const [{ count }] = await knex("attendance_record")
    .whereNull("check_in_at")
    .count({ count: "id" });
  if (Number(count) > 0) {
    throw new Error(
      "Cannot require attendance check-in while records have no check-in time.",
    );
  }

  await knex.schema.alterTable("attendance_record", (table) => {
    table.datetime("check_in_at").notNullable().alter();
    table.dropColumn("attendance_status");
    table.dropColumn("attendance_reason");
  });
}
