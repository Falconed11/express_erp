import db from "../config/knex.js";

const HPP_FORM_NAME = "HPP";

const applyProjectScope = (query, { idProyek, idPerusahaan }) =>
  (idProyek != null
    ? query.where("project.id", idProyek)
    : query.where((scopeQuery) => {
        scopeQuery
          .where("project.id_perusahaan", idPerusahaan)
          .orWhereNull("project.id_perusahaan");
      })
  ).where("project.hide", 0);

const listHppJournals = (scope) => {
  const query = db("jurnal as j")
    .select(
      "j.id as id_jurnal",
      "j.id_proyek",
      "j.tanggal",
      "j.keterangan as deskripsi",
      "debit.amount as nominal",
      "project.nama as nama_proyek",
      db.raw(`(
        SELECT GROUP_CONCAT(DISTINCT fund_coa.nama SEPARATOR ', ')
        FROM transaksi AS fund_transaction
        LEFT JOIN coa AS fund_coa ON fund_coa.id = fund_transaction.id_coa
        WHERE fund_transaction.id_jurnal = j.id
          AND fund_transaction.tipe = 0
      ) AS sumber_dana`),
      db.raw("1 as aktif"),
    )
    .join("proyek as project", "project.id", "j.id_proyek")
    .join("jurnal_form as jf", "jf.id", "j.id_jurnal_form")
    .join(
      db("transaksi as debit")
        .select("id_jurnal")
        .sum({ amount: "amount" })
        .where("tipe", 1)
        .groupBy("id_jurnal")
        .as("debit"),
      "debit.id_jurnal",
      "j.id",
    )
    .andWhere("jf.nama", HPP_FORM_NAME)
    .whereNotExists(function () {
      this.select(db.raw("1"))
        .from("produkkeluar as stock_output")
        .whereRaw("stock_output.id_jurnal = j.id");
    });

  return applyProjectScope(query, scope);
};

const listProjectExpenses = (scope) => {
  const query = db("pengeluaranproyek as pp")
    .select(
      "pp.id as id_pengeluaranproyek",
      "pp.id_proyek",
      "pp.tanggal",
      "pp.tanggal as tanggalpengeluaran",
      "pp.id_karyawan",
      "pp.id_produk as id",
      "pp.id_vendor",
      "pp.jumlah",
      "pp.harga as hargapengeluaran",
      "pp.status",
      "pp.keterangan as keteranganpp",
      "pk.id as id_produkkeluar",
      "pk.id_jurnal",
      "pk.id_produkmasuk",
      "pk.metodepengeluaran",
      "project.nama as nama_proyek",
      db.raw(`(
        SELECT GROUP_CONCAT(DISTINCT fund_coa.nama SEPARATOR ', ')
        FROM transaksi AS fund_transaction
        LEFT JOIN coa AS fund_coa ON fund_coa.id = fund_transaction.id_coa
        WHERE fund_transaction.id_jurnal = pk.id_jurnal
          AND fund_transaction.tipe = 0
      ) AS sumber_dana`),
      "p.id_kustom",
      "p.nama",
      "p.tipe",
      "p.satuan",
      "p.hargamodal",
      "m.nama as merek",
      "k.nama as namakaryawan",
      "pm.harga as hargaprodukmasuk",
      "pm.pinjaman",
      "pm.id_produkpinjaman",
      db.raw("COALESCE(stock_vendor.nama, expense_vendor.nama) as vendor"),
      "lender.nama as nama_perusahaan_pemberi",
    )
    .join("proyek as project", "project.id", "pp.id_proyek")
    .leftJoin("produkkeluar as pk", "pk.id", "pp.id_produkkeluar")
    .leftJoin("produk as p", "p.id", "pp.id_produk")
    .leftJoin("merek as m", "m.id", "p.id_merek")
    .leftJoin("karyawan as k", "k.id", "pp.id_karyawan")
    .leftJoin("produkmasuk as pm", "pm.id", "pk.id_produkmasuk")
    .leftJoin("vendor as stock_vendor", "stock_vendor.id", "pm.id_vendor")
    .leftJoin("vendor as expense_vendor", "expense_vendor.id", "pp.id_vendor")
    .leftJoin("produkpinjaman as loan", "loan.id", "pm.id_produkpinjaman")
    .leftJoin(
      "perusahaan as lender",
      "lender.id",
      "loan.id_perusahaan_pemberi",
    );

  return applyProjectScope(query, scope);
};

export const buildCompanyPageQueries = (idPerusahaan, filters) => {
  const journalRows = listHppJournals({ idPerusahaan })
    .leftJoin("instansi as institution", "institution.id", "project.id_instansi")
    .clearSelect()
    .select(
      db.raw("'journal' as record_type"),
      db.raw("j.id as record_sort_id"),
      "j.id as id_jurnal",
      db.raw("NULL as id_pengeluaranproyek"),
      "j.id_proyek",
      "j.tanggal",
      db.raw("NULL as tanggalpengeluaran"),
      db.raw("NULL as id_karyawan"),
      db.raw("NULL as id"),
      db.raw("NULL as id_vendor"),
      db.raw("NULL as jumlah"),
      db.raw("NULL as hargapengeluaran"),
      db.raw("NULL as status"),
      "j.keterangan as keteranganpp",
      db.raw("NULL as id_produkkeluar"),
      db.raw("NULL as id_produkmasuk"),
      db.raw("NULL as metodepengeluaran"),
      "project.nama as nama_proyek",
      db.raw(
        "COALESCE(institution.nama, project.instansi_kustom) as instansi",
      ),
      db.raw(`(
        SELECT GROUP_CONCAT(DISTINCT fund_coa.nama SEPARATOR ', ')
        FROM transaksi AS fund_transaction
        LEFT JOIN coa AS fund_coa ON fund_coa.id = fund_transaction.id_coa
        WHERE fund_transaction.id_jurnal = j.id
          AND fund_transaction.tipe = 0
      ) AS sumber_dana`),
      db.raw("NULL as id_kustom"),
      db.raw("NULL as nama"),
      db.raw("NULL as tipe"),
      db.raw("NULL as satuan"),
      db.raw("NULL as hargamodal"),
      db.raw("NULL as merek"),
      db.raw("NULL as namakaryawan"),
      db.raw("NULL as vendor"),
      db.raw("NULL as nama_perusahaan_pemberi"),
      "debit.amount as nominal",
      "j.keterangan as deskripsi",
    );

  const expenseRows = listProjectExpenses({ idPerusahaan })
    .leftJoin("instansi as institution", "institution.id", "project.id_instansi")
    .clearSelect()
    .select(
      db.raw("'expense' as record_type"),
      db.raw("pp.id as record_sort_id"),
      "pk.id_jurnal",
      "pp.id as id_pengeluaranproyek",
      "pp.id_proyek",
      "pp.tanggal",
      "pp.tanggal as tanggalpengeluaran",
      "pp.id_karyawan",
      "pp.id_produk as id",
      "pp.id_vendor",
      "pp.jumlah",
      "pp.harga as hargapengeluaran",
      "pp.status",
      "pp.keterangan as keteranganpp",
      "pk.id as id_produkkeluar",
      "pk.id_produkmasuk",
      "pk.metodepengeluaran",
      "project.nama as nama_proyek",
      db.raw(
        "COALESCE(institution.nama, project.instansi_kustom) as instansi",
      ),
      db.raw(`(
        SELECT GROUP_CONCAT(DISTINCT fund_coa.nama SEPARATOR ', ')
        FROM transaksi AS fund_transaction
        LEFT JOIN coa AS fund_coa ON fund_coa.id = fund_transaction.id_coa
        WHERE fund_transaction.id_jurnal = pk.id_jurnal
          AND fund_transaction.tipe = 0
      ) AS sumber_dana`),
      "p.id_kustom",
      "p.nama",
      "p.tipe",
      "p.satuan",
      "p.hargamodal",
      "m.nama as merek",
      "k.nama as namakaryawan",
      db.raw("COALESCE(stock_vendor.nama, expense_vendor.nama) as vendor"),
      "lender.nama as nama_perusahaan_pemberi",
      db.raw("NULL as nominal"),
      "pp.keterangan as deskripsi",
    );

  const records = db.queryBuilder().unionAll([journalRows, expenseRows], true);
  const applyFilters = (query) => {
    if (filters.startDate) {
      query.where("records.tanggal", ">=", filters.startDate);
    }
    if (filters.endDate) {
      query.where("records.tanggal", "<=", filters.endDate);
    }
    if (filters.idProyekFilter) {
      query.where("records.id_proyek", filters.idProyekFilter);
    }
    if (filters.jenis === "Stok") {
      query.where("records.record_type", "expense");
    } else if (filters.jenis === "Non-Stok") {
      query.where("records.record_type", "journal");
    }
    return query;
  };
  const fromRecords = () => db.from(records.clone().as("records"));

  if (filters.groupBy === "project") {
    const projectGroups = () =>
      applyFilters(fromRecords())
        .select("records.id_proyek")
        .min({ nama_proyek: "records.nama_proyek" })
        .min({ instansi: "records.instansi" })
        .count({ record_count: "*" })
        .sum({
          total_harga: db.raw(
            "CASE WHEN ?? = ? THEN COALESCE(??, 0) ELSE COALESCE(??, 0) * COALESCE(??, ??, 0) END",
            [
              "records.record_type",
              "journal",
              "records.nominal",
              "records.jumlah",
              "records.hargapengeluaran",
              "records.hargamodal",
            ],
          ),
        })
        .groupBy("records.id_proyek");

    return {
      count: db
        .from(projectGroups().as("project_groups"))
        .count({ total: "*" })
        .first(),
      summary: db
        .from(projectGroups().as("project_groups"))
        .sum({ total_harga: "project_groups.total_harga" })
        .first(),
      rows: db
        .from(projectGroups().as("project_groups"))
        .select(
          "project_groups.id_proyek",
          "project_groups.nama_proyek",
          "project_groups.instansi",
          "project_groups.record_count",
          "project_groups.total_harga",
        )
        .orderBy("project_groups.nama_proyek", "asc")
        .orderBy("project_groups.id_proyek", "asc")
        .limit(filters.limit)
        .offset(filters.offset),
    };
  }

  return {
    count: applyFilters(fromRecords()).count({ total: "*" }).first(),
    summary: applyFilters(fromRecords())
      .sum({
        total_harga: db.raw(
          "CASE WHEN ?? = ? THEN COALESCE(??, 0) ELSE COALESCE(??, 0) * COALESCE(??, ??, 0) END",
          [
            "records.record_type",
            "journal",
            "records.nominal",
            "records.jumlah",
            "records.hargapengeluaran",
            "records.hargamodal",
          ],
        ),
      })
      .first(),
    rows: applyFilters(fromRecords())
      .select(
        "records.record_type",
        "records.id_jurnal",
        "records.id_pengeluaranproyek",
        "records.id_proyek",
        "records.tanggal",
        "records.tanggalpengeluaran",
        "records.id_karyawan",
        "records.id",
        "records.id_vendor",
        "records.jumlah",
        "records.hargapengeluaran",
        "records.status",
        "records.keteranganpp",
        "records.id_produkkeluar",
        "records.id_produkmasuk",
        "records.metodepengeluaran",
        "records.nama_proyek",
        "records.sumber_dana",
        "records.instansi",
        "records.id_kustom",
        "records.nama",
        "records.tipe",
        "records.satuan",
        "records.hargamodal",
        "records.merek",
        "records.namakaryawan",
        "records.vendor",
        "records.nama_perusahaan_pemberi",
        "records.nominal",
        "records.deskripsi",
      )
      .orderBy("records.tanggal", "desc")
      .orderBy("records.record_sort_id", "desc")
      .orderBy("records.record_type", "asc")
      .limit(filters.limit)
      .offset(filters.offset),
  };
};

const listByScope = async (scope) => {
  if (scope.idProyek == null && scope.idPerusahaan == null) {
    throw new Error("Project or company scope is required");
  }

  const [journalRows, expenseRows] = await Promise.all([
    listHppJournals(scope),
    listProjectExpenses(scope),
  ]);
  return [
    ...journalRows.map((row) => ({ ...row, record_type: "journal" })),
    ...expenseRows.map((row) => ({ ...row, record_type: "expense" })),
  ].sort(
    (first, second) =>
      new Date(second.tanggal) - new Date(first.tanggal) ||
      (second.id_jurnal || second.id || 0) - (first.id_jurnal || first.id || 0),
  );
};

const list = (idProyek) => listByScope({ idProyek });
const listForCompany = (idPerusahaan) => listByScope({ idPerusahaan });
const listForCompanyPage = async (idPerusahaan, filters) => {
  const queries = buildCompanyPageQueries(idPerusahaan, filters);
  const [rows, count, summary] = await Promise.all([
    queries.rows,
    queries.count,
    queries.summary,
  ]);
  return {
    data: rows,
    total: Number(count?.total || 0),
    summary: { totalHarga: Number(summary?.total_harga || 0) },
  };
};

const total = async (idProyek) => {
  const journalTotal = await db("jurnal as j")
    .join("jurnal_form as jf", "jf.id", "j.id_jurnal_form")
    .join("transaksi as debit", function () {
      this.on("debit.id_jurnal", "j.id").andOn(
        "debit.tipe",
        "=",
        db.raw("?", [1]),
      );
    })
    .where("j.id_proyek", idProyek)
    .andWhere("jf.nama", HPP_FORM_NAME)
    .whereNotExists(function () {
      this.select(db.raw("1"))
        .from("produkkeluar as stock_output")
        .whereRaw("stock_output.id_jurnal = j.id");
    })
    .sum({ total: "debit.amount" })
    .first();

  const expenseTotal = await db("pengeluaranproyek as pp")
    .leftJoin("produk as p", "p.id", "pp.id_produk")
    .where("pp.id_proyek", idProyek)
    .sum({
      total: db.raw(
        "COALESCE(pp.jumlah, 0) * COALESCE(pp.harga, p.hargamodal, 0)",
      ),
    })
    .first();

  return {
    total:
      Number(journalTotal?.total || 0) +
      Number(expenseTotal?.total || 0),
  };
};

export default { list, listForCompany, listForCompanyPage, total };
