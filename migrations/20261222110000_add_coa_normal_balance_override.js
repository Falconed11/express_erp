export async function up(knex) {
  await knex.schema.alterTable("coa", (table) => {
    table.tinyint("normal_balance").nullable();
  });
}

export async function down(knex) {
  await knex.schema.alterTable("coa", (table) => {
    table.dropColumn("normal_balance");
  });
}
