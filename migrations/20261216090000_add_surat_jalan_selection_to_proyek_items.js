const selectionTables = ["keranjangproyek", "keranjangproyek_composite"];

export async function up(knex) {
  for (const tableName of selectionTables) {
    if (await knex.schema.hasColumn(tableName, "include_in_surat_jalan")) {
      continue;
    }

    await knex.schema.alterTable(tableName, (table) => {
      table
        .boolean("include_in_surat_jalan")
        .notNullable()
        .defaultTo(false);
    });
  }
}

export async function down(knex) {
  for (const tableName of selectionTables) {
    if (!(await knex.schema.hasColumn(tableName, "include_in_surat_jalan"))) {
      continue;
    }

    await knex.schema.alterTable(tableName, (table) => {
      table.dropColumn("include_in_surat_jalan");
    });
  }
}
