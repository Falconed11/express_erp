export async function up(knex) {
  await knex.schema.createTable("proyek_catatan_klien", (table) => {
    table.increments("id").primary();
    table.integer("id_proyek").notNullable();
    table.text("keterangan").notNullable();
    table.integer("urutan").notNullable().defaultTo(0);
    table.integer("created_by").nullable();
    table.integer("updated_by").nullable();
    table.datetime("created_at").notNullable().defaultTo(knex.fn.now());
    table
      .datetime("updated_at")
      .notNullable()
      .defaultTo(knex.raw("CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP"));

    table.index(["id_proyek", "urutan"], "idx_proyek_catatan_klien_order");
    table
      .foreign("id_proyek", "fk_proyek_catatan_klien_proyek")
      .references("id")
      .inTable("proyek")
      .onDelete("CASCADE")
      .onUpdate("CASCADE");
    table
      .foreign("created_by", "fk_proyek_catatan_klien_created_by")
      .references("id")
      .inTable("karyawan")
      .onDelete("SET NULL")
      .onUpdate("CASCADE");
    table
      .foreign("updated_by", "fk_proyek_catatan_klien_updated_by")
      .references("id")
      .inTable("karyawan")
      .onDelete("SET NULL")
      .onUpdate("CASCADE");
  });
}

export async function down(knex) {
  await knex.schema.dropTableIfExists("proyek_catatan_klien");
}
