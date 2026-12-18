const assert = require("node:assert/strict");
const test = require("node:test");
const { pool } = require("./db.2.0.0.cjs");
const userRepository = require("./user.cjs");

const withMockedExecute = async (execute, callback) => {
  const originalExecute = pool.execute;
  pool.execute = execute;
  try {
    await callback();
  } finally {
    pool.execute = originalExecute;
  }
};

test("deletes only when every target role is below the actor's rank", async () => {
  const executedQueries = [];

  await withMockedExecute(async (query) => {
    executedQueries.push(query);
    if (query.startsWith("SELECT")) {
      return [
        [
          {
            primary_role: "sales",
            primary_rank: 5,
            nama: "sales",
            rank: 5,
          },
          {
            primary_role: "sales",
            primary_rank: 5,
            nama: "owner",
            rank: 8,
          },
        ],
        [],
      ];
    }
    return [{ affectedRows: 1 }, []];
  }, async () => {
    const result = await userRepository.destroy({
      id: 42,
      actor: { id: 7, rank: 2 },
    });

    assert.equal(result.affectedRows, 1);
    assert.equal(executedQueries.length, 2);
  });
});

test("rejects deletion when a target has a role at or above the actor's rank", async () => {
  const executedQueries = [];

  await withMockedExecute(async (query) => {
    executedQueries.push(query);
    return [
      [
        {
          primary_role: "sales",
          primary_rank: 5,
          nama: "sales",
          rank: 5,
        },
        {
          primary_role: "sales",
          primary_rank: 5,
          nama: "admin",
          rank: 2,
        },
      ],
      [],
    ];
  }, async () => {
    await assert.rejects(
      userRepository.destroy({
        id: 42,
        actor: { id: 7, rank: 2 },
      }),
      /Anda tidak memiliki izin untuk menetapkan peran ini/,
    );
    assert.equal(executedQueries.length, 1);
  });
});

test("never deletes a super account", async () => {
  await withMockedExecute(
    async () => [
      [
        {
          primary_role: "super",
          primary_rank: 1,
          nama: "admin",
          rank: 3,
        },
      ],
      [],
    ],
    async () => {
    await assert.rejects(
      userRepository.destroy({
        id: 42,
        actor: { id: 7, rank: 1 },
      }),
      /Tidak bisa menghapus user super/,
    );
    },
  );
});
