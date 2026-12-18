import test from "node:test";
import assert from "node:assert/strict";
import { generateDefaultCRUDModel } from "./default.model.js";

test("default filter ignores malicious table and column fields", async () => {
  const model = generateDefaultCRUDModel(
    "produk",
    ["nama"],
    ["nama"],
    {
      validFilterColumns: ["nama"],
    },
  );
  let sql;
  let values;
  const conn = {
    async execute(query, params) {
      sql = query;
      values = params;
      return [[{ id: 1 }]];
    },
  };

  await model.getAll(
    {
      nama: {
        value: "Malicious",
        operator: "=",
        table: "produk; DROP TABLE produk",
        column: "nama; DROP TABLE produk",
      },
    },
    conn,
  );

  assert.match(sql, /AND main\.nama = \?/);
  assert.deepEqual(values, ["Malicious"]);
});

test("default filter rejects unsupported operators", async () => {
  const model = generateDefaultCRUDModel(
    "produk",
    ["nama"],
    ["nama"],
    { validFilterColumns: ["nama"] },
  );
  await assert.rejects(
    model.getAll(
      { nama: { value: "A", operator: "= 1 OR 1=1" } },
      {
        async execute() {
          return [[], []];
        },
      },
    ),
    /Filter operator is not supported/,
  );
});
