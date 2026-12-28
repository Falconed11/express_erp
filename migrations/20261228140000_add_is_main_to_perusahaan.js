export async function up(knex) {
  await knex.schema.alterTable("perusahaan", (table) => {
    table.boolean("is_main").notNullable().defaultTo(false);
  });
}

export async function down(knex) {
  await knex.schema.alterTable("perusahaan", (table) => {
    table.dropColumn("is_main");
  });
}
