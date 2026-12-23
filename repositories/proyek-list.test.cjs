const assert = require("node:assert/strict");
const test = require("node:test");
const { pool } = require("./db.2.0.0.cjs");
const projects = require("./proyek.cjs");

const captureProjectListCall = async (parameters) => {
  const originalExecute = pool.execute;
  let capturedQuery = "";
  let capturedValues = [];
  pool.execute = async (query, values) => {
    capturedQuery = query.replace(/\s+/g, " ").trim();
    capturedValues = values;
    return [[]];
  };
  try {
    await projects.list(parameters);
    return { query: capturedQuery, values: capturedValues };
  } finally {
    pool.execute = originalExecute;
  }
};

const captureProjectListQuery = async (parameters) =>
  (await captureProjectListCall(parameters)).query;

test("hides only completed and fully paid projects when the filter is off", async () => {
  const query = await captureProjectListQuery({ show_selesai_lunas: "false" });

  assert.match(query, /having not \(/i);
  assert.match(query, /lower\(trim\(coalesce\(sp\.nama, ''\)\)\) = 'selesai'/i);
  assert.match(
    query,
    /coalesce\(sum\(pp\.nominal\), 0\) >= coalesce\(kp\.totalpenawaran, p\.nilai, 0\)/i,
  );
});

test("does not exclude completed and fully paid projects when the filter is on or omitted", async () => {
  const shownQuery = await captureProjectListQuery({
    show_selesai_lunas: "true",
  });
  const legacyQuery = await captureProjectListQuery({});

  assert.doesNotMatch(shownQuery, /having not \(/i);
  assert.doesNotMatch(legacyQuery, /having not \(/i);
});

test("rejects invalid completed-paid filter values", async () => {
  await assert.rejects(
    projects.list({ show_selesai_lunas: "sometimes" }),
    /Filter Tampilkan Selesai Lunas tidak valid/,
  );
});

test("company filter includes matching and no-company projects", async () => {
  const query = await captureProjectListQuery({ id_perusahaan: 7 });

  assert.match(
    query,
    /and \(p\.id_perusahaan=\? or p\.id_perusahaan is null\)/i,
  );
});

test("omitted company filter does not add company scope", async () => {
  const query = await captureProjectListQuery({});

  assert.doesNotMatch(query, /p\.id_perusahaan=\?/i);
  assert.doesNotMatch(query, /p\.id_perusahaan is null/i);
});

test("project search matches project IDs", async () => {
  const { query, values } = await captureProjectListCall({ search: "1842" });

  assert.match(query, /LOWER\(COALESCE\(CAST\(p\.id AS CHAR\), ''\)\) LIKE \?/i);
  assert.equal(values.filter((value) => value === "%1842%").length, 5);
});
