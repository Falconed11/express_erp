import db from "../config/knex.js";

const HPP_FORM_NAME = "HPP";

const applyProjectScope = (query, { idProyek, idPerusahaan }) =>
  idProyek != null
    ? query.where("project.id", idProyek)
    : query.where("project.id_perusahaan", idPerusahaan);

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
    .sum({ total: "debit.amount" })
    .first();

  return { total: Number(journalTotal?.total || 0) };
};

export default { list, listForCompany, total };
