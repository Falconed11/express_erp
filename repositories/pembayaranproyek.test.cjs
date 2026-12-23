const assert = require("node:assert/strict");
const test = require("node:test");
const { buildListQuery } = require("./pembayaranproyek.cjs");

test("builds parameterized billing, settlement, company, and status filters", () => {
  const { sql, values } = buildListQuery({
    id_proyek: "42",
    id_perusahaan: "7",
    hide: 0,
    billingStart: "2026-12-01",
    billingEnd: "2026-12-15",
    start: "2026-12-03",
    end: "2026-12-20",
    status: "waiting",
  });

  assert.match(sql, /pp\.tanggal_penagihan>=\?/);
  assert.match(sql, /pp\.tanggal_penagihan<=\?/);
  assert.match(sql, /pp\.tanggal>=\?/);
  assert.match(sql, /pp\.tanggal<=\?/);
  assert.match(sql, /COALESCE\(p\.hide, 0\)=\?/);
  assert.match(sql, /COALESCE\(pp\.status_penagihan, CASE WHEN pp\.status = 1/);
  assert.deepEqual(values, [
    "42",
    "2026-12-03",
    "2026-12-20",
    "2026-12-01",
    "2026-12-15",
    "7",
    0,
    "waiting",
  ]);
});

test("keeps the existing settlement-date query behavior and rejects unknown statuses", () => {
  const query = buildListQuery({
    start: "2026-12-01",
    end: "2026-12-31",
  });

  assert.match(query.sql, /pp\.tanggal>=\?/);
  assert.match(query.sql, /pp\.tanggal<=\?/);
  assert.deepEqual(query.values, ["2026-12-01", "2026-12-31"]);
  assert.throws(
    () => buildListQuery({ status: "invalid" }),
    /Status pembayaran tidak valid/,
  );
});
