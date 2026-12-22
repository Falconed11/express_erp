import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const readSeedService = () =>
  readFileSync(
    new URL(
      "../src/modules/system-seed/system-seed.service.js",
      import.meta.url,
    ),
    "utf8",
  );

test("HPP system seed uses debit normal balance", () => {
  const source = readSeedService();

  assert.match(
    source,
    /const hppType = await syncByName\(trx, "coa_type", "HPP", \{\s*normal_balance: 1,\s*aktif: true,/s,
    "HPP type should use normal_balance = 1 (debit).",
  );

  assert.match(
    source,
    /if \(type && type.normal_balance !== 1\)\s*details.push\("HPP COA type has the wrong normal balance\."\);/s,
    "Seed validation should expect HPP normal_balance = 1.",
  );
});

test("product-loan seed uses complete COA names and upgrades legacy aliases", () => {
  const source = readSeedService();
  const accountNames = [
    "Piutang Antarperusahaan",
    "Hutang Antarperusahaan",
    "Keuntungan Selisih Pengembalian Pinjaman",
    "Kerugian Selisih Pengembalian Pinjaman",
  ];

  for (const name of accountNames) {
    assert.ok(name.length <= 64, `${name} exceeds the COA name limit.`);
    assert.ok(source.includes(`name: "${name}"`), `${name} is not seeded.`);
  }

  assert.match(source, /legacyNames = \[\]/);
  assert.match(source, /"Untung Selisih Pinjaman"/);
  assert.match(source, /"Rugi Selisih Pinjaman"/);
  assert.match(source, /"Keuntungan Selisih Penge"/);
  assert.match(source, /"Kerugian Selisih Pengemb"/);
  assert.match(source, /subtype: "Pendapatan Lain-lain"/);
  assert.match(source, /subtype: "Biaya Lain-lain"/);
  assert.match(
    source,
    /name: "Keuntungan Selisih Pengembalian Pinjaman",\s*subtype: "Pendapatan Lain-lain",\s*parent: pendapatanBiayaLainLainType\.id,/s,
  );
  assert.match(
    source,
    /name: "Kerugian Selisih Pengembalian Pinjaman",\s*subtype: "Biaya Lain-lain",\s*parent: pendapatanBiayaLainLainType\.id,/s,
  );
  assert.doesNotMatch(source, /"coa_type", "Pendapatan Lain-lain"/);
  assert.doesNotMatch(source, /"coa_type", "Biaya Lain-lain"/);
  assert.match(source, /"coa_type",\s*"Pendapatan Biaya Lain-lain"/);
  assert.match(source, /"Pendapatan Biaya Lain-la"/);
});

test("system seed follows the current Neraca and Perubahan Modal report templates", () => {
  const source = readSeedService();

  assert.match(source, /NERACA: "NERACA"/);
  assert.match(source, /LAPORAN_PERUBAHAN_MODAL: "LAPORAN_PERUBAHAN_MODAL"/);
  assert.match(source, /syncReportNode\(trx, "Neraca", 1\)/);
  assert.match(source, /syncReportNode\(trx, "Perubahan Modal", 1\)/);
  assert.match(source, /syncReportNode\(trx, "Aktiva", 0\)/);
  assert.match(source, /syncReportNode\(trx, "Pasiva", 0\)/);
  assert.match(source, /syncReportNode\(trx, "Penambahan Modal", 0\)/);
  assert.match(source, /syncReportNode\(trx, "Pengurangan Modal", 0\)/);
  assert.match(source, /syncReportNode\(trx, "Sub Total Modal", 2\)/);
  assert.match(source, /"Aktiva Lancar"/);
  assert.match(source, /"Kewajiban Lancar"/);
  assert.match(source, /"Prive"/);
  assert.match(
    source,
    /syncByName\(trx, "coa", "Prive", \{\s*id_coa_subtype: priveSubtype\.id,\s*normal_balance: 1,/s,
  );
  assert.match(
    source,
    /Ekuitas COA type must use credit normal balance\./,
  );
  assert.match(
    source,
    /Prive COA subtype is missing or inactive\./,
  );
});
