export async function up(knex) {
  await knex.schema.alterTable("instansi", (table) => {
    table.boolean("verified").notNullable().defaultTo(false);
  });
}

export async function down(knex) {
  await knex.schema.alterTable("instansi", (table) => {
    table.dropColumn("verified");
  });
}
