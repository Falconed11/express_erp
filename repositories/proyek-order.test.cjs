const assert = require("node:assert/strict");
const test = require("node:test");
const {
  buildProjectOrderClause,
  parseStrictDateSort,
} = require("./proyek-order.cjs");

test("strict project date ordering puts newest offer date first without production priority", () => {
  assert.equal(
    buildProjectOrderClause("tanggal_penawaran", true),
    "ORDER BY p.tanggal_penawaran desc, p.tanggal desc, i.nama, p.id",
  );
});

test("default project ordering preserves production priority", () => {
  assert.equal(
    buildProjectOrderClause("tanggal_penawaran"),
    "ORDER BY CASE WHEN p.versi <=0 and jumlahbarangkeluar>0 THEN 1 ELSE 2 END, p.tanggal_penawaran desc, p.tanggal desc, i.nama, p.id",
  );
});

test("strict date ordering requires a supported date field", () => {
  assert.throws(() => buildProjectOrderClause(undefined, true), /wajib diisi/i);
  assert.throws(() => buildProjectOrderClause("nama", true), /tidak valid/i);
});

test("strict date sort option validates boolean query values", () => {
  assert.equal(parseStrictDateSort(undefined), false);
  assert.equal(parseStrictDateSort("1"), true);
  assert.equal(parseStrictDateSort("false"), false);
  assert.throws(() => parseStrictDateSort("yes"), /tidak valid/i);
});
