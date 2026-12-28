import test from "node:test";
import assert from "node:assert/strict";
import { buildProductAuditEntries } from "./produk-audit.util.js";
import { buildAuditEntry } from "../../utils/audit.util.js";

test("buildProductAuditEntries combines actual field changes into one report", () => {
  const entries = buildProductAuditEntries({
    id_produk: 7,
    action: "update",
    before: { nama: "A", tipe: "X", stok: 10, keterangan: "awal" },
    after: { nama: "B", tipe: "X", stok: 15, keterangan: "awal" },
    changed_by: 12,
    changed_at: "2026-09-09T10:00:00Z",
  });

  assert.deepEqual(entries, [
    {
      operation_name: "UPDATE_PRODUK",
      entity_id: 7,
      changes: {
        affected: [
          {
            entity: "produk",
            record_id: 7,
            changes: {
              nama: { before: "A", after: "B" },
              stok: { before: 10, after: 15 },
            },
          },
        ],
      },
      changed_by: 12,
      changed_at: "2026-09-09T10:00:00Z",
    },
  ]);
});

test("buildProductAuditEntries uses operation_name and affected changes", () => {
  const entries = buildProductAuditEntries({
    id_produk: 9,
    action: "delete",
    before: { nama: "Hapus", aktif: 1 },
    after: { nama: null, aktif: null },
    changed_by: 3,
  });

  assert.equal(entries[0].operation_name, "DELETE_PRODUK");
  assert.equal(entries[0].entity_id, 9);
  assert.deepEqual(entries[0].changes, {
    affected: [
      {
        entity: "produk",
        record_id: 9,
        changes: {
          nama: { before: "Hapus", after: null },
          aktif: { before: 1, after: null },
        },
      },
    ],
  });
});

test("buildAuditEntry can represent multiple affected entities", () => {
  const [entry] = buildAuditEntry({
    operationName: "Transfer Produk",
    entityId: 9,
    tableName: "produk",
    action: "update",
    fields: [],
    affected: [
      {
        entity: "produk",
        record_id: 9,
        changes: { stok: { before: 4, after: 2 } },
      },
      {
        entity: "produkstokperusahaan",
        record_id: 15,
        changes: { stok: { before: 2, after: 4 } },
      },
    ],
  });

  assert.deepEqual(entry.changes.affected, [
    {
      entity: "produk",
      record_id: 9,
      changes: { stok: { before: 4, after: 2 } },
    },
    {
      entity: "produkstokperusahaan",
      record_id: 15,
      changes: { stok: { before: 2, after: 4 } },
    },
  ]);
});
