const USERNAME_MAX_LENGTH = 32;
const USERNAME_INDEX = "user_username_unique";

export const buildDuplicateUsername = (username, userId, attempt = 0) => {
  const suffix = `_${userId}${attempt ? `_${attempt}` : ""}`;
  const prefixLength =
    USERNAME_MAX_LENGTH - Array.from(suffix).length;
  const prefix = Array.from(username).slice(0, prefixLength).join("");
  return `${prefix}${suffix}`;
};

export async function up(knex) {
  await knex.raw(`
    ALTER TABLE \`user\`
      MODIFY COLUMN username VARCHAR(32)
        CHARACTER SET utf8mb4
        COLLATE utf8mb4_general_ci
        NOT NULL
  `);

  const duplicates = await knex("user")
    .select("username")
    .count({ count: "id" })
    .groupBy("username")
    .havingRaw("COUNT(*) > 1");

  for (const { username } of duplicates) {
    const accounts = await knex("user")
      .select("id", "username")
      .where("username", username)
      .orderBy("id", "asc");

    for (const account of accounts.slice(1)) {
      let candidate;
      let attempt = 0;

      while (true) {
        candidate = buildDuplicateUsername(
          account.username,
          account.id,
          attempt,
        );
        const existing = await knex("user")
          .select("id")
          .where("username", candidate)
          .whereNot("id", account.id)
          .first();
        if (!existing) break;
        attempt += 1;
      }

      await knex("user")
        .where("id", account.id)
        .update({ username: candidate });
    }
  }

  await knex.raw(`
    ALTER TABLE \`user\`
      ADD UNIQUE INDEX \`${USERNAME_INDEX}\` (username)
  `);
}

export async function down(knex) {
  await knex.raw(`
    ALTER TABLE \`user\`
      DROP INDEX \`${USERNAME_INDEX}\`
  `);
}
