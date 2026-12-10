const assert = require("node:assert/strict");
const test = require("node:test");
const { pool } = require("./db.2.0.0.cjs");
const projects = require("./proyek.cjs");

test("saves a custom institution name on the project without creating a customer", async (t) => {
  const statements = [];
  let committed = false;
  const connection = {
    async beginTransaction() {},
    async commit() {
      committed = true;
    },
    async rollback() {},
    release() {},
    async execute(sql, values = []) {
      const query = sql.replace(/\s+/g, " ").trim();
      statements.push({ query, values });
      if (query.startsWith("SELECT id_karyawan FROM proyek")) {
        return [[{ id_karyawan: 12 }]];
      }
      if (query.startsWith("SELECT id FROM proyek_penawaran_approval")) {
        return [[]];
      }
      return [{ affectedRows: 1 }];
    },
  };
  const originalExecute = pool.execute;
  const originalGetConnection = pool.getConnection;
  pool.execute = async (sql, values = []) => {
    statements.push({ query: sql.replace(/\s+/g, " ").trim(), values });
    return [[{ id: 42, id_karyawan: 12, id_instansi: 7 }]];
  };
  pool.getConnection = async () => connection;
  t.after(() => {
    pool.execute = originalExecute;
    pool.getConnection = originalGetConnection;
  });

  await projects.update({
    id: 42,
    id_instansi: 7,
    instansi_kustom: "  Customer alias  ",
    user: { id_karyawan: 12, rank: 100 },
  });

  const update = statements.find((statement) =>
    statement.query.startsWith("UPDATE proyek SET"),
  );
  assert.ok(update);
  assert.match(update.query, /instansi_kustom=\?/);
  assert.deepEqual(update.values, ["Customer alias", 7, 42]);
  assert.equal(
    statements.some((statement) => statement.query.startsWith("INSERT")),
    false,
  );
  assert.equal(committed, true);
});

test("saves institution classifications when creating a project with a new institution", async (t) => {
  const statements = [];
  const connection = {
    async beginTransaction() {},
    async commit() {},
    async rollback() {},
    release() {},
    async execute(sql, values = []) {
      const query = sql.replace(/\s+/g, " ").trim();
      statements.push({ query, values });
      if (query.startsWith("insert into instansi")) {
        return [{ insertId: 31 }];
      }
      if (query.startsWith("insert into proyek ")) {
        return [{ insertId: 42 }];
      }
      if (query.startsWith("SELECT id_perusahaan FROM proyek")) {
        return [[{ id_perusahaan: 7 }]];
      }
      if (query.startsWith("SELECT ppd.persen FROM perusahaan_pajak_default")) {
        return [[]];
      }
      return [{ affectedRows: 1 }];
    },
  };
  const originalGetConnection = pool.getConnection;
  pool.getConnection = async () => connection;
  t.after(() => {
    pool.getConnection = originalGetConnection;
  });

  await projects.create({
    id_perusahaan: 7,
    id_statusproyek: 1,
    nama: "Project with new institution",
    tanggal_penawaran: "2026-12-10",
    instansi: "New Institution",
    swasta: "1",
    id_jenisinstansi: 12,
    id_golonganinstansi: 23,
    kota: "Jakarta",
    alamat: "Jl. Contoh",
    created_by: 8,
    verified: 1,
    lastuser: 8,
  });

  const institutionInsert = statements.find((statement) =>
    statement.query.startsWith("insert into instansi"),
  );
  assert.ok(institutionInsert);
  assert.deepEqual(institutionInsert.values, [
    "New Institution",
    "1",
    12,
    23,
    "Jakarta",
    "Jl. Contoh",
    8,
    8,
    8,
    1,
  ]);
});

test("saves institution classifications when updating a project with a new institution", async (t) => {
  const statements = [];
  const connection = {
    async beginTransaction() {},
    async commit() {},
    async rollback() {},
    release() {},
    async execute(sql, values = []) {
      const query = sql.replace(/\s+/g, " ").trim();
      statements.push({ query, values });
      if (query.startsWith("SELECT id_karyawan FROM proyek")) {
        return [[{ id_karyawan: 12 }]];
      }
      if (query.startsWith("insert into instansi")) {
        return [{ insertId: 31 }];
      }
      return [{ affectedRows: 1 }];
    },
  };
  const originalExecute = pool.execute;
  const originalGetConnection = pool.getConnection;
  pool.execute = async () => [[{ id: 42, id_karyawan: 12 }]];
  pool.getConnection = async () => connection;
  t.after(() => {
    pool.execute = originalExecute;
    pool.getConnection = originalGetConnection;
  });

  await projects.update({
    id: 42,
    instansi: "New Institution",
    swasta: "1",
    id_jenisinstansi: 12,
    id_golonganinstansi: 23,
    kota: "Jakarta",
    alamat: "Jl. Contoh",
    created_by: 8,
    verified: 1,
    lastuser: 8,
    user: { id_karyawan: 12, rank: 100 },
  });

  const institutionInsert = statements.find((statement) =>
    statement.query.startsWith("insert into instansi"),
  );
  assert.ok(institutionInsert);
  assert.deepEqual(institutionInsert.values, [
    "New Institution",
    "1",
    12,
    23,
    "Jakarta",
    "Jl. Contoh",
    8,
    8,
    8,
    1,
  ]);
});
