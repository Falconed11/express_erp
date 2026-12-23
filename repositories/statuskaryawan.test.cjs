const assert = require("node:assert/strict");
const test = require("node:test");
const { pool } = require("./db.2.0.0.cjs");
const statuskaryawan = require("./statuskaryawan.cjs");

const captureListCall = async (parameters) => {
  const originalExecute = pool.execute;
  let capturedQuery = "";
  let capturedValues = [];
  pool.execute = async (query, values) => {
    capturedQuery = query;
    capturedValues = values;
    return [[]];
  };
  try {
    await statuskaryawan.list(parameters);
    return { query: capturedQuery, values: capturedValues };
  } finally {
    pool.execute = originalExecute;
  }
};

test("status list without an id does not send an unused bind value", async () => {
  const { query, values } = await captureListCall({ aktif: "1" });

  assert.doesNotMatch(query, /id=\?/);
  assert.deepEqual(values, []);
});

test("status list binds the id when filtering by id", async () => {
  const { query, values } = await captureListCall({ id: 7 });

  assert.match(query, /id=\?/);
  assert.deepEqual(values, [7]);
});
