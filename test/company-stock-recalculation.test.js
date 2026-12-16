import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import test from "node:test";
import Service from "../src/modules/produk-stock/produk-stock.service.js";

const require = createRequire(import.meta.url);
const stockRepository = require(
  "../src/modules/produk-stock/produk-stock.repository.cjs",
);
const produkKeluarSource = readFileSync(
  new URL("../repositories/produkkeluar.cjs", import.meta.url),
  "utf8",
);

const createConnection = ({ product = { id: 8 }, stockEntries = [] } = {}) => {
  const statements = [];
  const conn = {
    __inTransaction: true,
    execute: async (sql, values) => {
      statements.push({ sql, values });
      if (/SELECT id FROM produk/.test(sql))
        return [product ? [product] : [], []];
      if (/SELECT id, jumlah, keluar, id_perusahaan/.test(sql))
        return [stockEntries, []];
      if (/INSERT INTO produkstokperusahaan/.test(sql))
        return [{ affectedRows: 1 }, []];
      throw new Error(`Unexpected SQL in test: ${sql}`);
    },
  };
  return { conn, statements };
};

test("recalculates a fractional company balance from remaining stock entries", async () => {
  const { conn, statements } = createConnection({
    stockEntries: [
      { id: 1, jumlah: 1, keluar: 0.7, id_perusahaan: 12 },
      { id: 2, jumlah: 4, keluar: 1, id_perusahaan: 13 },
    ],
  });

  const result =
    await stockRepository.recalculateCompanyStockInTransaction({
      conn,
      id_produk: 8,
      id_perusahaan: 12,
      updated_by: 20,
    });

  assert.equal(result.id_produk, 8);
  assert.equal(result.id_perusahaan, 12);
  assert.ok(Math.abs(result.stok - 0.3) < 1e-12);
  const upsert = statements.find(({ sql }) =>
    /INSERT INTO produkstokperusahaan/.test(sql),
  );
  assert.ok(Math.abs(upsert.values[2] - 0.3) < 1e-12);
  assert.equal(upsert.values[4], 20);
});

test("recalculates an empty company balance to zero", async () => {
  const { conn, statements } = createConnection();

  const result =
    await stockRepository.recalculateCompanyStockInTransaction({
      conn,
      id_produk: 8,
      id_perusahaan: 12,
    });

  assert.equal(result.stok, 0);
  const upsert = statements.find(({ sql }) =>
    /INSERT INTO produkstokperusahaan/.test(sql),
  );
  assert.equal(upsert.values[2], 0);
});

test("manual recalculation uses the authenticated company and rejects other roles", async (t) => {
  const recalculate = t.mock.method(
    stockRepository,
    "recalculateCompanyStock",
    async ({ id_produk, id_perusahaan, updated_by }) => ({
      id_produk,
      id_perusahaan,
      stok: 0.3,
      updated_by,
    }),
  );

  const result = await Service.recalculateCompanyStock("8", {
    peran: "admin",
    id_perusahaan: 12,
    id_karyawan: 20,
  });

  assert.deepEqual(recalculate.mock.calls[0].arguments[0], {
    id_produk: 8,
    id_perusahaan: 12,
    updated_by: 20,
  });
  assert.equal(result.stok, 0.3);
  await assert.rejects(
    Service.recalculateCompanyStock("8", {
      peran: "sales",
      id_perusahaan: 12,
    }),
    { statusCode: 403 },
  );
  assert.equal(recalculate.mock.callCount(), 1);
});

test("operational stock delete and edit reconcile after stock changes", () => {
  const updateStart = produkKeluarSource.indexOf("async function update(params)");
  const updateEnd = produkKeluarSource.indexOf("async function destroy(params)");
  const updateBlock = produkKeluarSource.slice(updateStart, updateEnd);
  const deleteStart = produkKeluarSource.indexOf(
    "async function _deleteInTransaction",
  );
  const deleteBlock = produkKeluarSource.slice(deleteStart);

  assert.match(updateBlock, /skipCompanyStockRecalculation: true/);
  assert.match(updateBlock, /recalculateCompanyStockInTransaction/);
  assert.match(updateBlock, /oldCompanyId =[\s\S]*oldStockRows/);
  assert.match(deleteBlock, /recalculateCompanyStockInTransaction/);
  assert.match(deleteBlock, /UPDATE produkmasuk SET keluar = keluar - \?/);
});
