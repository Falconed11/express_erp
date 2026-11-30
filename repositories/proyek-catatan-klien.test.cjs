const assert = require("node:assert/strict");
const test = require("node:test");
const { pool } = require("./db.2.0.0.cjs");
const projectClientNotes = require("./proyek-catatan-klien.cjs");

const createTransactionPool = ({
  isApproved = false,
  updateUnchanged = false,
} = {}) => {
  const statements = [];
  let committed = false;
  let rolledBack = false;
  const connection = {
    async beginTransaction() {},
    async commit() {
      committed = true;
    },
    async rollback() {
      rolledBack = true;
    },
    release() {},
    async execute(sql, values = []) {
      const query = sql.replace(/\s+/g, " ").trim();
      statements.push({ query, values });
      if (query.startsWith("SELECT id, id_karyawan FROM proyek")) {
        return [[{ id: 42, id_karyawan: 12 }]];
      }
      if (query.startsWith("SELECT id FROM proyek_penawaran_approval")) {
        return [isApproved ? [{ id: 8 }] : []];
      }
      if (query.startsWith("SELECT COALESCE(MAX(urutan)")) {
        return [[{ next_order: 2 }]];
      }
      if (query.startsWith("INSERT INTO proyek_catatan_klien")) {
        return [{ insertId: 99 }];
      }
      if (query.startsWith("UPDATE proyek_catatan_klien")) {
        return [{ affectedRows: updateUnchanged ? 0 : 1 }];
      }
      if (query.startsWith("SELECT id FROM proyek_catatan_klien")) {
        return [[{ id: 8 }]];
      }
      return [{ affectedRows: 1 }];
    },
  };
  return {
    statements,
    get committed() {
      return committed;
    },
    get rolledBack() {
      return rolledBack;
    },
    async getConnection() {
      return connection;
    },
  };
};

const withPool = async (testContext, fakePool, callback) => {
  const originalGetConnection = pool.getConnection;
  pool.getConnection = fakePool.getConnection;
  testContext.after(() => {
    pool.getConnection = originalGetConnection;
  });
  return callback();
};

test("creates a trimmed client note in project order", async (t) => {
  const fakePool = createTransactionPool();
  const result = await withPool(t, fakePool, () =>
    projectClientNotes.create({
      id_proyek: "42",
      keterangan: "  Deliver before Friday  ",
      user: { id_karyawan: 12, rank: 100 },
    }),
  );

  assert.deepEqual(result, {
    id: 99,
    id_proyek: 42,
    keterangan: "Deliver before Friday",
    urutan: 2,
  });
  assert.equal(fakePool.committed, true);
  assert.equal(fakePool.rolledBack, false);
  const insert = fakePool.statements.find((statement) =>
    statement.query.startsWith("INSERT INTO proyek_catatan_klien"),
  );
  assert.deepEqual(insert.values, [42, "Deliver before Friday", 2, 12, 12]);
});

test("rejects note writes on an approved offer and rolls back", async (t) => {
  const fakePool = createTransactionPool({ isApproved: true });

  await assert.rejects(
    withPool(t, fakePool, () =>
      projectClientNotes.create({
        id_proyek: 42,
        keterangan: "Locked note",
        user: { id_karyawan: 12, rank: 100 },
      }),
    ),
    { statusCode: 409 },
  );
  assert.equal(fakePool.committed, false);
  assert.equal(fakePool.rolledBack, true);
  assert.equal(
    fakePool.statements.some((statement) =>
      statement.query.startsWith("INSERT INTO proyek_catatan_klien"),
    ),
    false,
  );
});

test("accepts saving an unchanged existing note", async (t) => {
  const fakePool = createTransactionPool({ updateUnchanged: true });
  const result = await withPool(t, fakePool, () =>
    projectClientNotes.update({
      id: 8,
      id_proyek: 42,
      keterangan: "Existing note",
      user: { id_karyawan: 12, rank: 100 },
    }),
  );

  assert.deepEqual(result, {
    id: 8,
    id_proyek: 42,
    keterangan: "Existing note",
  });
  assert.equal(fakePool.committed, true);
});
