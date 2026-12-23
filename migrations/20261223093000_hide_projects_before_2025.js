const CUTOFF_DATE = "2025-01-01";
const MIGRATION_PROJECTS_TABLE = "migration_hidden_projects_before_2025";

const projectsBefore2025 = (query) =>
  query.where((dateQuery) => {
    dateQuery
      .where("tanggal_penawaran", "<", CUTOFF_DATE)
      .orWhere("tanggal", "<", CUTOFF_DATE);
  });

export async function up(knex) {
  const hasHideColumn = await knex.schema.hasColumn("proyek", "hide");
  if (!hasHideColumn) {
    throw new Error(
      'Cannot hide projects: column "proyek.hide" does not exist',
    );
  }

  await knex.schema.createTable(MIGRATION_PROJECTS_TABLE, (table) => {
    table.integer("id").notNullable().primary();
  });

  const projectsToHide = await projectsBefore2025(
    knex("proyek").select("id").whereNot("hide", 1),
  );
  if (projectsToHide.length === 0) return;

  await knex(MIGRATION_PROJECTS_TABLE).insert(projectsToHide);
  await knex("proyek")
    .whereIn("id", knex(MIGRATION_PROJECTS_TABLE).select("id"))
    .update({ hide: 1 });
}

export async function down(knex) {
  if (!(await knex.schema.hasTable(MIGRATION_PROJECTS_TABLE))) return;
  if (!(await knex.schema.hasColumn("proyek", "hide"))) {
    throw new Error(
      'Cannot restore project visibility: column "proyek.hide" does not exist',
    );
  }

  await knex("proyek")
    .whereIn("id", knex(MIGRATION_PROJECTS_TABLE).select("id"))
    .update({ hide: 0 });
  await knex.schema.dropTable(MIGRATION_PROJECTS_TABLE);
}
