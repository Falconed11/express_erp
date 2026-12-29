export async function up(knex) {
  await knex.schema.alterTable("attendance_record", (table) => {
    table.boolean("is_active").notNullable().defaultTo(true);
  });
}

export async function down(knex) {
  const [{ count }] = await knex("attendance_record")
    .where("is_active", false)
    .count({ count: "id" });
  if (Number(count) > 0) {
    throw new Error(
      "Cannot remove attendance active status while inactive attendance records exist.",
    );
  }

  await knex.schema.alterTable("attendance_record", (table) => {
    table.dropColumn("is_active");
  });
}
