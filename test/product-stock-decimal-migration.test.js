import assert from "node:assert/strict";
import test from "node:test";
import { down, up } from "../migrations/20261216140000_allow_decimal_product_stock.js";

const createKnexMock = ({ unsafeTable = null } = {}) => {
  const alterations = [];
  const queries = [];
  const knex = (tableName) => {
    const query = {
      select(column) {
        query.selectedColumn = column;
        return query;
      },
      whereRaw(condition, bindings) {
        query.condition = condition;
        query.bindings = bindings;
        return query;
      },
      async first() {
        queries.push({
          tableName,
          column: query.selectedColumn,
          condition: query.condition,
          bindings: query.bindings,
        });
        return tableName === unsafeTable ? { id: 1 } : undefined;
      },
    };
    return query;
  };
  knex.schema = {
    async alterTable(tableName, callback) {
      const schema = {};
      for (const type of ["decimal", "integer"]) {
        schema[type] = (column, precision, scale) => {
          const alteration = { tableName, column, type, precision, scale };
          const definition = {
            notNullable() {
              alteration.notNullable = true;
              return definition;
            },
            alter() {
              alterations.push(alteration);
              return definition;
            },
          };
          return definition;
        };
      }
      callback(schema);
    },
  };

  return { knex, alterations, queries };
};

test("changes combined and outgoing stock columns to DECIMAL(15,2)", async () => {
  const { knex, alterations } = createKnexMock();
  await up(knex);

  assert.deepEqual(
    alterations.map(({ tableName, column, type, precision, scale }) => ({
      tableName,
      column,
      type,
      precision,
      scale,
    })),
    [
      {
        tableName: "produk",
        column: "stok",
        type: "decimal",
        precision: 15,
        scale: 2,
      },
      {
        tableName: "produkkeluar",
        column: "jumlah",
        type: "decimal",
        precision: 15,
        scale: 2,
      },
      {
        tableName: "produkmasuk",
        column: "keluar",
        type: "decimal",
        precision: 15,
        scale: 2,
      },
    ],
  );
});

test("refuses to roll back while fractional values exist", async () => {
  const { knex, alterations } = createKnexMock({
    unsafeTable: "produkkeluar",
  });
  await assert.rejects(
    down(knex),
    /Cannot restore produkkeluar\.jumlah to an integer/,
  );
  assert.equal(alterations.length, 0);
});
