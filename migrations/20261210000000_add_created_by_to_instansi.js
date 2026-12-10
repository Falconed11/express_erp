export async function up(knex) {
  await knex.schema.alterTable("instansi", (table) => {
    table.integer("created_by").nullable();
    table
      .foreign("created_by", "fk_instansi_created_by")
      .references("id")
      .inTable("karyawan")
      .onUpdate("CASCADE")
      .onDelete("SET NULL");
  });
  // Existing rows have no reliable creator history and remain unowned.
}

export async function down(knex) {
  await knex.schema.alterTable("instansi", (table) => {
    table.dropForeign(["created_by"], "fk_instansi_created_by");
    table.dropColumn("created_by");
  });
}
