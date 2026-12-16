const quantityColumns = [
  { table: "produk", column: "stok" },
  { table: "produkkeluar", column: "jumlah" },
  { table: "produkmasuk", column: "keluar" },
];

export async function up(knex) {
  for (const { table, column } of quantityColumns) {
    await knex.schema.alterTable(table, (schema) => {
      schema.decimal(column, 15, 2).notNullable().alter();
    });
  }
}

export async function down(knex) {
  for (const { table, column } of quantityColumns) {
    const unsafeValue = await knex(table)
      .select("id")
      .whereRaw(
        `\`${column}\` <> FLOOR(\`${column}\`) OR \`${column}\` > ? OR \`${column}\` < ?`,
        [2147483647, -2147483648],
      )
      .first();
    if (unsafeValue) {
      throw new Error(
        `Cannot restore ${table}.${column} to an integer while fractional or out-of-range values exist.`,
      );
    }
  }

  for (const { table, column } of quantityColumns) {
    await knex.schema.alterTable(table, (schema) => {
      schema.integer(column).notNullable().alter();
    });
  }
}
