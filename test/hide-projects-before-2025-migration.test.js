import assert from "node:assert/strict";
import test from "node:test";
import {
  down,
  up,
} from "../migrations/20261223093000_hide_projects_before_2025.js";

const createKnexMock = ({
  hasHide = true,
  hasMigrationTable = true,
  projectIds = [{ id: 1 }, { id: 2 }],
} = {}) => {
  const queries = [];
  const schemaCalls = [];
  const knex = (tableName) => {
    const query = {
      tableName,
      conditions: [],
      select(column) {
        query.selectedColumn = column;
        return query;
      },
      where(column, operator, value) {
        if (typeof column === "function") {
          const nestedQuery = {
            conditions: [],
            where(nestedColumn, nestedOperator, nestedValue) {
              nestedQuery.conditions.push({
                type: "where",
                column: nestedColumn,
                operator: nestedOperator,
                value: nestedValue,
              });
              return nestedQuery;
            },
            orWhere(nestedColumn, nestedOperator, nestedValue) {
              nestedQuery.conditions.push({
                type: "orWhere",
                column: nestedColumn,
                operator: nestedOperator,
                value: nestedValue,
              });
              return nestedQuery;
            },
          };
          column(nestedQuery);
          query.conditions.push({
            type: "whereGroup",
            conditions: nestedQuery.conditions,
          });
          return query;
        }
        query.conditions.push({
          type: "where",
          column,
          operator,
          value,
        });
        return query;
      },
      whereNot(column, value) {
        query.conditions.push({ type: "whereNot", column, value });
        return query;
      },
      whereIn(column, subquery) {
        query.conditions.push({
          type: "whereIn",
          column,
          subqueryTable: subquery.tableName,
        });
        return query;
      },
      async insert(values) {
        queries.push({ type: "insert", tableName, values });
      },
      async update(values) {
        queries.push({
          type: "update",
          tableName,
          values,
          conditions: query.conditions,
        });
      },
      then(resolve, reject) {
        queries.push({
          type: "select",
          tableName,
          column: query.selectedColumn,
          conditions: query.conditions,
        });
        return Promise.resolve(
          tableName === "proyek" ? projectIds : [],
        ).then(resolve, reject);
      },
    };
    return query;
  };
  knex.schema = {
    async hasColumn(tableName, columnName) {
      return hasHide && tableName === "proyek" && columnName === "hide";
    },
    async hasTable(tableName) {
      return hasMigrationTable && tableName === "migration_hidden_projects_before_2025";
    },
    async createTable(tableName, callback) {
      const columns = [];
      callback({
        integer(columnName) {
          const definition = {
            notNullable() {
              return definition;
            },
            primary() {
              columns.push(columnName);
              return definition;
            },
          };
          return definition;
        },
      });
      schemaCalls.push({ type: "create", tableName, columns });
    },
    async dropTable(tableName) {
      schemaCalls.push({ type: "drop", tableName });
    },
  };
  return { knex, queries, schemaCalls };
};

test("hides projects when either project date is before 2025", async () => {
  const { knex, queries, schemaCalls } = createKnexMock();

  await up(knex);

  const selection = queries.find(
    ({ type, tableName }) => type === "select" && tableName === "proyek",
  );
  assert.deepEqual(selection.conditions, [
    {
      type: "whereNot",
      column: "hide",
      value: 1,
    },
    {
      type: "whereGroup",
      conditions: [
        {
          type: "where",
          column: "tanggal_penawaran",
          operator: "<",
          value: "2025-01-01",
        },
        {
          type: "orWhere",
          column: "tanggal",
          operator: "<",
          value: "2025-01-01",
        },
      ],
    },
  ]);
  assert.deepEqual(
    queries.find(({ type }) => type === "insert").values,
    [{ id: 1 }, { id: 2 }],
  );
  assert.deepEqual(
    queries.find(({ type, tableName }) => type === "update" && tableName === "proyek"),
    {
      type: "update",
      tableName: "proyek",
      values: { hide: 1 },
      conditions: [
        {
          type: "whereIn",
          column: "id",
          subqueryTable: "migration_hidden_projects_before_2025",
        },
      ],
    },
  );
  assert.equal(schemaCalls[0].type, "create");
});

test("rollback restores only projects hidden by this migration", async () => {
  const { knex, queries, schemaCalls } = createKnexMock();

  await down(knex);

  assert.deepEqual(
    queries.find(({ type, tableName }) => type === "update" && tableName === "proyek"),
    {
      type: "update",
      tableName: "proyek",
      values: { hide: 0 },
      conditions: [
        {
          type: "whereIn",
          column: "id",
          subqueryTable: "migration_hidden_projects_before_2025",
        },
      ],
    },
  );
  assert.deepEqual(schemaCalls, [
    { type: "drop", tableName: "migration_hidden_projects_before_2025" },
  ]);
});

test("fails clearly if the project hide column is missing", async () => {
  const { knex } = createKnexMock({ hasHide: false });

  await assert.rejects(up(knex), /proyek\.hide.*does not exist/i);
});
