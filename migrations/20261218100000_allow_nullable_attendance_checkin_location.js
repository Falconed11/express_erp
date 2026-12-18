export async function up(knex) {
  await knex.schema.alterTable("attendance_record", (table) => {
    table.decimal("check_in_latitude", 10, 7).nullable().alter();
    table.decimal("check_in_longitude", 10, 7).nullable().alter();
  });
}

export async function down(knex) {
  const [{ count }] = await knex("attendance_record")
    .whereNull("check_in_latitude")
    .orWhereNull("check_in_longitude")
    .count({ count: "id" });
  if (Number(count) > 0) {
    throw new Error(
      "Cannot require check-in GPS while attendance records have missing coordinates.",
    );
  }

  await knex.schema.alterTable("attendance_record", (table) => {
    table.decimal("check_in_latitude", 10, 7).notNullable().alter();
    table.decimal("check_in_longitude", 10, 7).notNullable().alter();
  });
}
