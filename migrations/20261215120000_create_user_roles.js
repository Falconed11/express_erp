export async function up(knex) {
  await knex.schema.createTable("user_roles", (table) => {
    table.charset("utf8mb4");
    table.collate("utf8mb4_general_ci");
    table.integer("id_user").notNullable();
    table.string("peran", 20).notNullable();
    table.primary(["id_user", "peran"], "pk_user_roles");
    table
      .foreign("id_user", "fk_user_roles_user")
      .references("id")
      .inTable("user")
      .onUpdate("CASCADE")
      .onDelete("CASCADE");
    table
      .foreign("peran", "fk_user_roles_role")
      .references("nama")
      .inTable("peran")
      .onUpdate("CASCADE")
      .onDelete("CASCADE");
  });

  await knex.raw(`
    INSERT INTO user_roles (id_user, peran)
    SELECT id, peran FROM \`user\`
  `);
}

export async function down(knex) {
  await knex.schema.dropTableIfExists("user_roles");
}
