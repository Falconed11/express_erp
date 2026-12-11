import assert from "node:assert/strict";
import test from "node:test";
import { createLemburModel } from "./lembur.model.js";

test("Overtime wages round each entry up to a whole hour without changing reported hours", async () => {
  const rawExpressions = [];
  const database = () => {
    const query = {
      join: () => query,
      leftJoin: () => query,
      where: () => query,
      whereRaw: () => query,
      whereIn: () => query,
      select: () => query,
      orderBy: () => query,
      limit: () => query,
      offset: () => query,
      count: () => query,
      first: async () => ({ total: 0, total_hours: 0, total_wages: 0 }),
      then: (resolve, reject) => Promise.resolve([]).then(resolve, reject),
    };
    return query;
  };
  database.raw = (sql) => {
    rawExpressions.push(sql);
    return sql;
  };

  await createLemburModel(database).list({
    from: null,
    to: null,
    idKaryawan: null,
    idProyek: null,
    idJenisLembur: null,
    search: "",
    limit: 25,
    offset: 0,
  });

  const wageExpressions = rawExpressions.filter((sql) =>
    sql.includes("total_wages"),
  );
  assert.equal(wageExpressions.length, 2);
  assert.ok(
    wageExpressions.every((sql) =>
      sql.includes("CEIL(TIMESTAMPDIFF(SECOND, ??, ??) / 3600) * ??"),
    ),
  );

  const hoursExpressions = rawExpressions.filter((sql) =>
    sql.includes("total_hours"),
  );
  assert.equal(hoursExpressions.length, 2);
  assert.ok(
    hoursExpressions.every((sql) =>
      sql.includes("TIMESTAMPDIFF(SECOND, ??, ??) / 3600"),
    ),
  );
  assert.ok(hoursExpressions.every((sql) => !sql.includes("CEIL(")));
});
