const test = require("node:test");
const assert = require("node:assert/strict");
const db = require("./db.cjs");
const { pool } = require("./db.2.0.0.cjs");

const withMockedQuery = async (run) => {
  const originalQuery = db.query;
  const calls = [];
  db.query = (sql, values, callback) => {
    if (typeof values === "function") {
      callback = values;
      values = [];
    }
    calls.push({ sql, values });
    callback(null, []);
  };
  try {
    await run(calls);
  } finally {
    db.query = originalQuery;
  }
};

test("dashboard binds report filters", async () => {
  const dashboard = require("./dashboard.cjs");
  await withMockedQuery(async (calls) => {
    await dashboard.sumPenawaran({
      startdate: "2026-01-01' UNION SELECT 1",
      enddate: "2026-01-31",
      swasta: "1 OR 1=1",
      versi: "1",
    });
    assert.equal(calls.length, 1);
    assert.doesNotMatch(calls[0].sql, /UNION|OR 1=1/);
    assert.deepEqual(calls[0].values, [
      "2026-01-01' UNION SELECT 1",
      "2026-01-31",
      "1 OR 1=1",
      "1",
    ]);
  });
});

test("operational report binds month and date filters", async () => {
  const laporan = require("./laporan.cjs");
  await withMockedQuery(async (calls) => {
    await laporan.totalOperasional({
      monthyear: "12-2026'; DROP TABLE proyek; --",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });
    assert.doesNotMatch(calls[0].sql, /DROP TABLE|--/);
    assert.deepEqual(calls[0].values, [
      "12-2026'; DROP TABLE proyek; --",
      "2026-01-01",
      "2026-12-31",
    ]);
  });
});

const cases = [
  {
    name: "subcategory",
    repository: "./subkategoriproduk.cjs",
    operation: "create",
    input: { id_kategoriproduk: "1 OR 1=1", nama: "A'); DROP TABLE produk; --" },
  },
  {
    name: "stock",
    repository: "./stok.cjs",
    operation: "update",
    input: {
      id: "1 OR 1=1",
      harga: "100",
      jumlah: "2",
      terbayar: "0",
      tanggal: "2026-12-18",
      jatuhtempo: "2026-12-31",
      id_produk: "1",
      id_gudang: "1",
      id_distributor: "1",
      keterangan: "test'; DROP TABLE stok; --",
    },
  },
  {
    name: "expense",
    repository: "./pengeluaran.cjs",
    operation: "create",
    input: {
      id_karyawan: "1",
      id_proyek: "1",
      id_kategori: "1",
      tanggal: "2026-12-18",
      harga: "100",
      keterangan: "test'); DROP TABLE pengeluaran; --",
    },
  },
  {
    name: "company expense",
    repository: "./pengeluaranperusahaan.cjs",
    operation: "update",
    input: {
      id: "1",
      id_distributor: "1",
      id_kategori: "1",
      nominal: "100",
      tanggal: "2026-12-18",
      keterangan: "test'; DROP TABLE pengeluaran; --",
    },
  },
];

for (const { name, repository, operation, input } of cases) {
  test(`${name} binds all create/update values`, async () => {
    const loaded = require(repository);
    await withMockedQuery(async (calls) => {
      await loaded[operation](input);
      assert.equal(calls.length, 1);
      assert.doesNotMatch(calls[0].sql, /DROP TABLE|OR 1=1/);
      assert.ok(calls[0].values.length > 0);
      assert.equal(calls[0].values.some((value) => typeof value === "string" && /DROP TABLE|OR 1=1/.test(value)), true);
      assert.equal(calls[0].sql.includes("?"), true);
    });
  });
}

test("nota create binds lookup and insert values", async () => {
  const nota = require("./nota.cjs");
  await withMockedQuery(async (calls) => {
    await nota.create({
      user: "test'; DROP TABLE nota; --",
      instansi: "Client",
      tanggal: "2026-12-18",
      id_karyawan: "7",
    });
    assert.equal(calls.length, 2);
    assert.match(calls[0].sql, /\?/);
    assert.deepEqual(calls[0].values, ["2026-12-18"]);
    assert.match(calls[1].sql, /\?/);
    assert.ok(calls[1].values.includes("test'; DROP TABLE nota; --"));
  });
});

const relatedCases = [
  {
    name: "gudang",
    repository: "./gudang.cjs",
    operation: "create",
    input: { nama: "Gudang'; DROP TABLE gudang; --", alamat: "Alamat" },
  },
  {
    name: "klien",
    repository: "./klien.cjs",
    operation: "update",
    input: { id: "1 OR 1=1", nama: "Klien'; DROP TABLE klien; --", alamat: "Alamat" },
  },
  {
    name: "nota cart",
    repository: "./keranjangnota.cjs",
    operation: "create",
    input: {
      id_produk: "1",
      id_nota: "1 OR 1=1",
      jumlah: "2",
      harga: "100",
    },
  },
];

for (const { name, repository, operation, input } of relatedCases) {
  test(`${name} binds request values`, async () => {
    const loaded = require(repository);
    await withMockedQuery(async (calls) => {
      await loaded[operation](input);
      assert.equal(calls.length, 1);
      assert.match(calls[0].sql, /\?/);
      assert.doesNotMatch(calls[0].sql, /DROP TABLE|OR 1=1/);
      assert.ok(calls[0].values.length > 0);
    });
  });
}

test("kwitansi destroy binds its id", async () => {
  const kwitansi = require("./kwitansi.cjs");
  await withMockedQuery(async (calls) => {
    await kwitansi.destroy({ id: "1 OR 1=1" });
    assert.equal(calls.length, 1);
    assert.match(calls[0].sql, /where id=\?/);
    assert.deepEqual(calls[0].values, ["1 OR 1=1"]);
  });
});

test("operational category create binds its name", async () => {
  const originalExecute = pool.execute;
  let call;
  pool.execute = async (sql, values) => {
    call = { sql, values };
    return [{ insertId: 1 }, []];
  };
  try {
    const category = require("./kategorioperasionalkantor.cjs");
    await category.create({
      nama: "Kategori'; DROP TABLE kategorioperasionalkantor; --",
    });
    assert.match(call.sql, /\?/);
    assert.doesNotMatch(call.sql, /DROP TABLE/);
    assert.deepEqual(call.values, [
      "Kategori'; DROP TABLE kategorioperasionalkantor; --",
    ]);
  } finally {
    pool.execute = originalExecute;
  }
});
