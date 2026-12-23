import assert from "node:assert/strict";
import test from "node:test";
import { buildCompanyPageQueries } from "./operasional-produksi.repository.js";

test("builds database-side filters, count, stable order, and pagination", () => {
  const queries = buildCompanyPageQueries(42, {
    limit: 25,
    offset: 25,
    startDate: "2026-12-01",
    endDate: "2026-12-21 23:59:59.999",
    jenis: "Non-Stok",
    idProyekFilter: 4704,
  });
  const dataQuery = queries.rows.toSQL();
  const countQuery = queries.count.toSQL();
  const summaryQuery = queries.summary.toSQL();

  assert.match(dataQuery.sql, /union all/i);
  assert.match(dataQuery.sql, /records`.`tanggal` >= \?/);
  assert.match(dataQuery.sql, /records`.`tanggal` <= \?/);
  assert.match(dataQuery.sql, /records`.`id_proyek` = \?/);
  assert.match(dataQuery.sql, /records`.`record_type` = \?/);
  assert.match(
    dataQuery.sql,
    /COALESCE\(institution\.nama, project\.instansi_kustom\) as instansi/i,
  );
  assert.match(dataQuery.sql, /`project`.`hide` = \?/i);
  assert.match(
    dataQuery.sql,
    /order by `records`.`tanggal` desc, `records`.`record_sort_id` desc/i,
  );
  assert.match(dataQuery.sql, /limit \? offset \?/i);
  assert.ok(dataQuery.bindings.includes("2026-12-01"));
  assert.ok(dataQuery.bindings.includes("2026-12-21 23:59:59.999"));
  assert.ok(dataQuery.bindings.includes(4704));
  assert.ok(dataQuery.bindings.includes("journal"));
  assert.deepEqual(dataQuery.bindings.slice(-2), [25, 25]);
  assert.match(countQuery.sql, /count\(\*\)/i);
  assert.match(countQuery.sql, /records`.`id_proyek` = \?/);
  assert.match(countQuery.sql, /limit \?/i);
  assert.equal(countQuery.bindings.at(-1), 1);
  assert.match(summaryQuery.sql, /sum\(case when/i);
  assert.match(summaryQuery.sql, /records`.`id_proyek` = \?/i);
});

test("aggregates filtered rows per project before paginating project summaries", () => {
  const queries = buildCompanyPageQueries(42, {
    limit: 25,
    offset: 25,
    startDate: "2026-12-01",
    endDate: "2026-12-21 23:59:59.999",
    jenis: "",
    idProyekFilter: 42,
    groupBy: "project",
  });
  const dataQuery = queries.rows.toSQL();
  const countQuery = queries.count.toSQL();
  const summaryQuery = queries.summary.toSQL();
  const filterIndex = dataQuery.sql.lastIndexOf(
    "where `records`.`tanggal` >= ?",
  );
  const groupByIndex = dataQuery.sql.lastIndexOf("group by");
  const limitIndex = dataQuery.sql.lastIndexOf("limit ?");

  assert.match(dataQuery.sql, /sum\(case when/i);
  assert.match(dataQuery.sql, /coalesce\(`records`.`nominal`, 0\)/i);
  assert.match(
    dataQuery.sql,
    /coalesce\(`records`.`jumlah`, 0\) \* coalesce\(`records`.`hargapengeluaran`, `records`.`hargamodal`, 0\)/i,
  );
  assert.match(dataQuery.sql, /count\(\*\) as `record_count`/i);
  assert.match(dataQuery.sql, /where `records`.`tanggal` >= \?/i);
  assert.match(dataQuery.sql, /and `records`.`id_proyek` = \?/i);
  assert.match(dataQuery.sql, /min\(`records`.`nama_proyek`\) as `nama_proyek`/i);
  assert.match(dataQuery.sql, /min\(`records`.`instansi`\) as `instansi`/i);
  assert.match(dataQuery.sql, /group by `records`.`id_proyek`/i);
  assert.ok(filterIndex > -1 && filterIndex < groupByIndex);
  assert.ok(
    dataQuery.sql.lastIndexOf("and `records`.`id_proyek` = ?") <
      groupByIndex,
  );
  assert.ok(groupByIndex > -1 && groupByIndex < limitIndex);
  assert.match(dataQuery.sql, /limit \? offset \?/i);
  assert.ok(dataQuery.bindings.includes("2026-12-01"));
  assert.ok(dataQuery.bindings.includes("2026-12-21 23:59:59.999"));
  assert.deepEqual(dataQuery.bindings.slice(-2), [25, 25]);
  assert.match(countQuery.sql, /count\(\*\)/i);
  assert.match(countQuery.sql, /records`.`id_proyek` = \?/i);
  assert.match(countQuery.sql, /group by `records`.`id_proyek`/i);
  assert.match(summaryQuery.sql, /sum\(`project_groups`.`total_harga`\)/i);
});
