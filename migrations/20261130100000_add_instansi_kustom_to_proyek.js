export async function up(knex) {
  await knex.schema.alterTable("proyek", (table) => {
    table.string("instansi_kustom", 255).nullable();
  });
}

export async function down(knex) {
  await knex.schema.alterTable("proyek", (table) => {
    table.dropColumn("instansi_kustom");
  });
}
