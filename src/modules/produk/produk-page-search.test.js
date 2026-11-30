import assert from "node:assert/strict";
import test from "node:test";
import { buildPageFilter } from "./produk.model.js";

test("mirip search keeps its any-word behavior by default", () => {
  const { where } = buildPageFilter({ nama: "hikvision 2mp" });

  assert.equal((where.match(/\)\s+AND\s+\(/g) ?? []).length, 0);
});

test("persis search requires each word in at least one searchable field", () => {
  const { where, values } = buildPageFilter({
    nama: "hikvision 2mp",
    searchMode: "persis",
  });

  assert.equal((where.match(/\)\s+AND\s+\(/g) ?? []).length, 1);
  assert.deepEqual(values, [
    "2025-01-01",
    ...Array(6).fill("%hikvision%"),
    ...Array(6).fill("%2mp%"),
  ]);
});
