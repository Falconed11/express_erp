import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import Service from "../src/modules/produk-keluar/produk-keluar.service.js";

const require = createRequire(import.meta.url);
const { parseLocalizedQuantity } = require(
  "../repositories/produkkeluar-quantity.cjs",
);
const produkKeluarRepository = require("../repositories/produkkeluar.cjs");

test("parses decimal commas and localized thousands", () => {
  assert.equal(parseLocalizedQuantity("0,3"), 0.3);
  assert.equal(parseLocalizedQuantity("1,5"), 1.5);
  assert.equal(parseLocalizedQuantity("1.234,5"), 1234.5);
});

test("preserves dot-decimal values and empty optional quantities", () => {
  assert.equal(parseLocalizedQuantity("1.5"), 1.5);
  assert.equal(parseLocalizedQuantity(""), 0);
});

test("rejects malformed or non-finite quantities", () => {
  assert.throws(() => parseLocalizedQuantity("1,2,3"), /Jumlah tidak valid/);
  assert.throws(
    () => parseLocalizedQuantity(Number.POSITIVE_INFINITY),
    /Jumlah tidak valid/,
  );
});

test("rejects negative operational-production stock allocations", async () => {
  await assert.rejects(
    Service.create({
      input: {
        productId: 1,
        projectId: 2,
        date: "2026-12-16",
        desc: "Penggunaan stok",
        stockOut: [{ stockInId: 3, quantity: "-0,3" }],
      },
      created_by: 4,
    }),
    /Jumlah stok produk masuk harus lebih dari 0\./,
  );
});

test("rejects stock allocations with more than two decimal places", async () => {
  await assert.rejects(
    Service.create({
      input: {
        productId: 1,
        projectId: 2,
        date: "2026-12-16",
        desc: "Penggunaan stok",
        stockOut: [{ stockInId: 3, quantity: "0,333" }],
      },
      created_by: 4,
    }),
    /maksimal 2 angka desimal/,
  );
});

test("persists comma-decimal production stock-out as 0.3 in stock mutations", async () => {
  const statements = [];
  const conn = {
    __inTransaction: true,
    execute: async (sql, values = []) => {
      statements.push({ sql, values });
      if (/SELECT stok, satuan FROM produk/.test(sql))
        return [[{ stok: 5, satuan: "unit" }], []];
      if (/SELECT id_perusahaan FROM jurnal/.test(sql))
        return [[{ id_perusahaan: 7 }], []];
      if (/SELECT id, id_produk, id_vendor, jumlah, keluar, harga/.test(sql))
        return [
          [
            {
              id: 11,
              id_produk: 1,
              id_vendor: 3,
              jumlah: 2,
              keluar: 0,
              harga: 100,
              id_perusahaan: 7,
              pinjaman: 0,
              id_produkpinjaman: null,
            },
          ],
          [],
        ];
      if (/INSERT INTO produkkeluar/.test(sql))
        return [{ insertId: 44 }, []];
      if (/INSERT INTO produkstokperusahaan/.test(sql))
        return [{ affectedRows: 1 }, []];
      return [{ affectedRows: 1 }, []];
    },
  };

  await produkKeluarRepository.createInTransaction(
    {
      id_produk: 1,
      id_jurnal: 20,
      id_perusahaan: 7,
      metodepengeluaran: "proyek",
      produkmasuk: [{ id_produkmasuk: 11, jumlah: "0,3" }],
      jumlah: 0.3,
      tanggal: "2026-12-16",
    },
    conn,
  );

  const stockEntryUpdate = statements.find(({ sql }) =>
    /UPDATE produkmasuk SET keluar = keluar \+ \?/.test(sql),
  );
  const productStockUpdate = statements.find(({ sql }) =>
    /UPDATE produk SET stok = stok - \?/.test(sql),
  );
  const outputInsert = statements.find(({ sql }) =>
    /INSERT INTO produkkeluar/.test(sql),
  );
  assert.equal(stockEntryUpdate.values[0], 0.3);
  assert.equal(productStockUpdate.values[0], 0.3);
  assert.equal(outputInsert.values[9], 0.3);
});
