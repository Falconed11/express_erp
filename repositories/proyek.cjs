const { pool } = require("./db.2.0.0.cjs");
const { create: customerCreate } = require("./customer.cjs");
const { withTransaction } = require("./../helpers/transaction.cjs");
const {
  buildProjectOrderClause,
  parseStrictDateSort,
} = require("./proyek-order.cjs");
const {
  getProjectEquipmentTaxPercent,
} = require("./rekapitulasiproyek-pajak.cjs");
const {
  assertOfferEditable,
} = require("../src/modules/project-approval/project-approval-invalidation.cjs");
const {
  assertProjectDetailEditor,
  isProjectDetailUpdate,
  shouldAssertStatusResetApproval,
} = require("./project-edit-access.cjs");
const {
  deleteClosedLoansForProject,
} = require("../src/modules/produk-stock/produk-stock.repository.cjs");
const table = "proyek";
const SEARCHABLE_PROJECT_COLUMNS = [
  "p.nama",
  "p.klien",
  "i.nama",
  "pr.nama",
  "CAST(p.id AS CHAR)",
];
const sqlIdPenawaran = `(select CASE WHEN EXISTS (SELECT 1 FROM ${table} where DATE_FORMAT(tanggal_penawaran, '%m %Y')=DATE_FORMAT(?, '%m %Y')) THEN (select id_penawaran + 1 from ${table} where DATE_FORMAT(tanggal_penawaran, '%m %Y')=DATE_FORMAT(?, '%m %Y') order by id_penawaran desc limit 1) ELSE 1 END AS result)`;

const normalizeCustomInstitutionName = (value) => {
  if (value == null) return null;
  if (typeof value !== "string" || value.length > 255) {
    const error = new Error("Nama kustom instansi maksimal 255 karakter.");
    error.statusCode = 400;
    throw error;
  }
  return value.trim() || null;
};

const parseShowSelesaiLunas = (value) => {
  if (value == null) return null;
  const normalized = String(value).trim().toLowerCase();
  if (normalized === "true" || normalized === "1") return true;
  if (normalized === "false" || normalized === "0") return false;
  throw new Error("Filter Tampilkan Selesai Lunas tidak valid.");
};

const list = async ({
  id,
  id_instansi,
  start,
  end,
  sort,
  strict_date_sort,
  date_mode,
  id_perusahaan,
  id_karyawan,
  id_statusproyek,
  id_produk = null,
  id_jenisproyek,
  nama,
  klien,
  search,
  countProgressNoOffer,
  show_selesai_lunas,
  hide,
  limit,
  offset,
}) => {
  const isPagination = limit != null && offset != null;
  const strictDateSort = parseStrictDateSort(strict_date_sort);
  const shouldExcludeSelesaiLunas =
    parseShowSelesaiLunas(show_selesai_lunas) === false;
  const searchTerms = String(search ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const statusFilterValues = String(id_statusproyek ?? "")
    .split(",")
    .filter(Boolean);
  const isNoStatusFilter = id_statusproyek === "__none__";
  const statusFilter = isNoStatusFilter
    ? "and 1=0"
    : statusFilterValues.length > 1
      ? `and id_statusproyek in (${statusFilterValues.map(() => "?").join(",")})`
      : id_statusproyek
        ? "and id_statusproyek=?"
        : "";
  const validColumns = ["tanggal", "tanggal_penawaran"];
  if (sort && !validColumns.includes(sort)) {
    throw new Error("Kolom tidak valid");
  }
  if (date_mode != null && !["offer", "status"].includes(date_mode)) {
    throw new Error("Mode tanggal tidak valid");
  }
  const dateColumn =
    date_mode === "status"
      ? `(CASE
          WHEN sp.id = -1 OR LOWER(sp.nama) = 'reject' THEN p.tanggal_reject
          WHEN sp.progress = 100 THEN p.tanggal
          ELSE p.tanggal_penawaran
        END)`
      : `p.${sort}`;
  const sql = `Select p.*, COUNT(*) OVER () AS totalrows, jp.nama jenisproyek, sp.nama statusproyek, sp.progress, k.nama namakaryawan, pr.nama namaperusahaan, concat('/logo/', pr.logo) logoperusahaan, pr.deskripsi deskripsiperusahaan, pr.alamat alamatperusahaan, pr.kontak kontakperusahaan, i.nama instansi, i.swasta, i.kota, sum(pp.nominal) totalpembayaranproyek, mp.jumlahbarangkeluar, mp.pengeluaranproyek, kp.totalmodal, kp.totalpenawaran,
  coalesce((
    select sum(debit.amount)
    from jurnal hpp_jurnal
    join jurnal_form hpp_form on hpp_form.id=hpp_jurnal.id_jurnal_form
    join transaksi debit on debit.id_jurnal=hpp_jurnal.id and debit.tipe=1
    where hpp_jurnal.id_proyek=p.id
      and hpp_form.nama='HPP'
      and not exists (
        select 1 from produkkeluar stock_output
        where stock_output.id_jurnal=hpp_jurnal.id
      )
  ),0) + coalesce((
    select sum(expense.jumlah*coalesce(expense.harga, expense_product.hargamodal,0))
    from pengeluaranproyek expense
    left join produk expense_product on expense_product.id=expense.id_produk
    where expense.id_proyek=p.id
  ),0) as operasional_produksi_total,
  coalesce((
    select count(*)
    from jurnal hpp_jurnal
    join jurnal_form hpp_form on hpp_form.id=hpp_jurnal.id_jurnal_form
    where hpp_jurnal.id_proyek=p.id
      and hpp_form.nama='HPP'
      and not exists (
        select 1 from produkkeluar stock_output
        where stock_output.id_jurnal=hpp_jurnal.id
      )
  ),0) + coalesce((
    select count(*)
    from pengeluaranproyek expense
    where expense.id_proyek=p.id
  ),0) as operasional_produksi_count
  ${id_produk ? ", count(cp.id_produk) nproduk" : ""}
  From ${table} p 
  left join statusproyek sp on p.id_statusproyek = sp.id 
  left join karyawan k on p.id_karyawan = k.id 
  left join perusahaan pr on p.id_perusahaan = pr.id 
  left join instansi i on p.id_instansi=i.id 
  left join pembayaranproyek pp on pp.id_proyek=p.id
  left join jenisproyek jp on p.id_jenisproyek=jp.id
  ${id_produk ? "left join keranjangproyek cp on cp.id_proyek = p.id" : ""}
  left join (SELECT id_proyek, sum(jumlah) jumlahbarangkeluar, sum(jumlah*harga) pengeluaranproyek FROM pengeluaranproyek group BY id_proyek) mp on p.id=mp.id_proyek 
  left join (select id_proyek, sum(kp.jumlah*kp.harga) totalpenawaran, sum(kp.jumlah*p.hargamodal) totalmodal from keranjangproyek kp 
  left join produk p on kp.id_produk=p.id group by id_proyek) kp on kp.id_proyek=p.id 
  where 1=1 ${id ? `and p.id=?` : ""} ${
    id_instansi ? "and id_instansi=?" : ""
  } ${start ? `and ${dateColumn}>=?` : ""} ${end ? `and ${dateColumn}<=?` : ""} ${
    id_karyawan ? `and id_karyawan=?` : ""
  } ${id_jenisproyek ? "and id_jenisproyek=?" : ""}
  ${
    countProgressNoOffer
      ? ` and versi<=0 and (
          exists (select 1 from pengeluaranproyek operational_expense where operational_expense.id_proyek=p.id)
          or exists (
            select 1
            from jurnal operational_journal
            join jurnal_form operational_form on operational_form.id=operational_journal.id_jurnal_form
            where operational_journal.id_proyek=p.id
              and lower(trim(operational_form.nama))='hpp'
              and not exists (
                select 1
                from produkkeluar stock_output
                where stock_output.id_jurnal=operational_journal.id
              )
          )
        ) `
      : ""
  }
  ${statusFilter ? ` ${statusFilter} ` : ""}
  ${id_produk ? "and cp.id_produk=?" : ""}
  ${nama ? "and p.nama like ?" : ""}
  ${klien ? "and p.klien like ?" : ""}
  ${searchTerms.length > 0 ? `and (${searchTerms.flatMap(() => SEARCHABLE_PROJECT_COLUMNS.map((column) => `LOWER(COALESCE(${column}, '')) LIKE ?`)).join(" OR ")})` : ""}
  ${hide != null ? "and p.hide=?" : ""}
  ${id_perusahaan ? "and (p.id_perusahaan=? or p.id_perusahaan is null)" : ""}
  group by p.id
  ${
    shouldExcludeSelesaiLunas
      ? `having not (
          lower(trim(coalesce(sp.nama, ''))) = 'selesai'
          and coalesce(sum(pp.nominal), 0) >= coalesce(kp.totalpenawaran, p.nilai, 0)
        )`
      : ""
  }
  ${buildProjectOrderClause(sort, strictDateSort)}
    ${isPagination ? "LIMIT ?, ?" : ""}
    `;
  const values = [
    ...(id ? [id] : []),
    ...(id_instansi ? [id_instansi] : []),
    ...(start ? [start] : []),
    ...(end ? [end] : []),
    ...(id_karyawan ? [id_karyawan] : []),
    ...(id_jenisproyek ? [id_jenisproyek] : []),
    ...(isNoStatusFilter ? [] : statusFilterValues),
    ...(id_produk ? [id_produk] : []),
    ...(nama ? [`%${nama}%`] : []),
    ...(klien ? [`%${klien}%`] : []),
    ...searchTerms.flatMap((term) =>
      SEARCHABLE_PROJECT_COLUMNS.map(() => `%${term}%`),
    ),
    ...(hide != null ? [hide] : []),
    ...(id_perusahaan ? [id_perusahaan] : []),
    ...(isPagination ? [offset, limit] : []),
  ];
  try {
    const [rows] = await pool.execute(sql, values);
    return rows;
  } catch (err) {
    console.error("Error : ", err.message);
    throw err;
  }
};
const create = async ({
  id_perusahaan = null,
  id_instansi = null,
  nama = "",
  klien = "",
  id_karyawan = "",
  karyawan = null,
  id_statusproyek,
  id_jenisproyek = null,
  _tanggal = null,
  tanggal_penawaran = null,
  keterangan = "",
  id_po = "",
  instansi,
  swasta,
  id_jenisinstansi = null,
  id_golonganinstansi = null,
  kota,
  alamat,
  created_by,
  verified = 0,
  updated_by,
  lastuser,
}) => {
  try {
    const result = await withTransaction(pool, async (conn) => {
      if (instansi && !id_instansi) {
        const customerInsertId = await customerCreate({
          nama: instansi,
          swasta,
          id_jenisinstansi,
          id_golonganinstansi,
          kota,
          alamat,
          created_by,
          verified,
          updated_by,
          lastuser,
          conn,
        });
        id_instansi = customerInsertId;
      }
      const sql = `insert into ${table} (id_statusproyek, id_penawaran, id_instansi, id_perusahaan, id_po, nama, klien, id_karyawan, id_jenisproyek, tanggal_penawaran, keterangan) select ?, ${sqlIdPenawaran}, ?, ?, ?, ?, ?, ?, ${
        karyawan ? `(select id from karyawan where nama = ?)` : "?"
      }, ?, ?`;
      const values = [
        id_statusproyek,
        tanggal_penawaran,
        tanggal_penawaran,
        id_instansi,
        id_perusahaan,
        id_po,
        nama,
        klien,
        karyawan ?? id_karyawan,
        id_jenisproyek,
        tanggal_penawaran,
        keterangan ?? "",
      ];
      // console.log(values);
      const [insertResult] = await conn.execute(sql, values);
      const proyekInsertId = insertResult.insertId;
      const equipmentTaxPercent = await getProjectEquipmentTaxPercent(
        conn,
        proyekInsertId,
      );
      await conn.execute(
        `INSERT INTO rekapitulasiproyek
         (id_proyek, versi, pajakpersen)
         VALUES (?, 1, ?)`,
        [proyekInsertId, equipmentTaxPercent],
      );
      return {
        customerInsertId: id_instansi,
        proyekInsertId,
      };
    });
    return result;
  } catch (err) {
    console.error(err);
    throw err;
  }
};
/**
 * Gets user data.
 * @returns {Promise<{ seq: number, idCustom: string }>} Promise that resolves with user info.
 */
const getNextProyekId = async (tanggal, conn) => {
  const date = new Date(tanggal);
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const periode = year + month;
  const [rows] = await conn.execute(
    `SELECT last_seq FROM proyek_sequences WHERE periode = ? FOR UPDATE`,
    [periode],
  );
  let nextSeq;
  if (rows.length) {
    nextSeq = rows[0].last_seq + 1;
    await conn.query(
      `UPDATE proyek_sequences SET last_seq = ? WHERE periode = ?`,
      [nextSeq, periode],
    );
  } else {
    nextSeq = 1;
    await conn.query(
      `INSERT INTO proyek_sequences (periode, last_seq) VALUES (?, ?)`,
      [periode, nextSeq],
    );
  }
  return {
    seq: nextSeq,
    idCustom: [year, month, String(nextSeq).padStart(2, "0")].join("."),
  };
};
const update = async ({
  id,
  id_instansi,
  instansi,
  swasta,
  id_jenisinstansi,
  id_golonganinstansi,
  kota,
  alamat,
  lastuser,
  verified = 0,
  id_statusproyek,
  tanggal,
  user,
  created_by,
  updated_by,
  ...rest
}) => {
  if (!id) return new Error("Id harus diisi!");
  // Get proyek data
  const [data] = await list({ id });
  if (!data) throw new Error(`Data id: ${id} not found`);
  const allowedFields = [
    "id_instansi",
    "instansi_kustom",
    "id_perusahaan",
    "nama",
    "klien",
    "id_karyawan",
    "id_jenisproyek",
    "tanggal_penawaran",
    "tanggalsuratjalan",
    "alamatsuratjalan",
    "id_po",
    "keterangan",
    "versi",
    "sembunyikankop",
  ];
  const fields = [];
  const values = [];
  const isCustomInstitutionUpdate = Object.prototype.hasOwnProperty.call(
    rest,
    "instansi_kustom",
  ) && rest.instansi_kustom !== undefined;
  const customInstitutionName = isCustomInstitutionUpdate
    ? normalizeCustomInstitutionName(rest.instansi_kustom)
    : undefined;
  for (const [key, value] of Object.entries(rest)) {
    if (allowedFields.includes(key) && value !== undefined) {
      fields.push(`${key == "tanggal" ? "tanggal_penawaran" : key}=?`);
      values.push(key === "instansi_kustom" ? customInstitutionName : value);
    }
  }
  try {
    const result = await withTransaction(pool, async (conn) => {
      const isDetailUpdate = isProjectDetailUpdate({
        fields,
        id_instansi,
        instansi,
      });
      if (isDetailUpdate) {
        const [projects] = await conn.execute(
          `SELECT id_karyawan FROM ${table} WHERE id = ? FOR UPDATE`,
          [id],
        );
        assertProjectDetailEditor(projects[0], user);
      }
      if (shouldAssertStatusResetApproval({ id_statusproyek, isDetailUpdate })) {
        await assertOfferEditable(conn, id);
      }
      if (isCustomInstitutionUpdate) {
        await assertOfferEditable(conn, id);
      }
      if (instansi && !id_instansi) {
        const customerInsertId = await customerCreate({
          nama: instansi,
          swasta,
          id_jenisinstansi,
          id_golonganinstansi,
          kota,
          alamat,
          created_by,
          verified,
          updated_by,
          lastuser,
          conn,
        });
        id_instansi = customerInsertId;
      }
      if (id_instansi !== undefined) {
        fields.push("id_instansi=?");
        values.push(id_instansi || null);
      }
      if (id_statusproyek) {
        if (id_statusproyek == -1) {
          fields.push("tanggal_reject=?");
          values.push(new Date());
        }
        if (id_statusproyek == 2) {
          const getYearMonth = (date) => {
            if (!date) return null;
            date = new Date(date);
            return `${date.getFullYear()}${date.getMonth()}`;
          };
          // Cek if id_second already filled or current tanggal is different with new one
          if (
            !data.id_second ||
            getYearMonth(data.tanggal) != getYearMonth(tanggal)
          ) {
            const { idCustom, seq: _seq } = await getNextProyekId(
              tanggal,
              conn,
            );
            fields.push("id_second=?");
            values.push(idCustom);
          }
        }
        fields.push("id_statusproyek=?");
        values.push(id_statusproyek);
      }
      if (tanggal) {
        fields.push("tanggal=?");
        values.push(tanggal);
      }
      if (lastuser) {
        fields.push("lastuser=?");
        values.push(lastuser);
      }
      if (fields.length === 0)
        return { affectedRows: 0, message: "No fields to update" };
      values.push(id);
      const sql = `UPDATE ${table} SET ${fields.join(", ")} WHERE id = ?`;
      const [updateResult] = await conn.execute(sql, values);
      return {
        customerInsertId: id_instansi,
        updateResult,
      };
    });
    return result;
  } catch (err) {
    console.error("Error: ", err.message);
    throw err;
  }
};
const updateVersion = async ({
  id,
  versi = 0,
  tanggal = null,
  id_statusproyek,
}) => {
  const qIdCustom =
    "(select coalesce(id_kustom,((select id_kustom from proyek where id_kustom>0 and DATE_FORMAT(tanggal, '%m %Y')=DATE_FORMAT(?, '%m %Y') order by id_kustom desc limit 1)+1),1) from proyek where id=?)";
  const sql = `update ${table} set versi=?, id_kustom=${qIdCustom}, tanggal=?${
    id_statusproyek ? ", id_statusproyek=?" : ""
  } where id=?`;
  const values = [
    versi,
    tanggal,
    id,
    tanggal,
    ...(id_statusproyek ? [id_statusproyek] : []),
    id,
  ];
  const [rows] = await pool.execute(sql, values);
  return rows;
};
const destroy = async ({ id }) => {
  const connection = await pool.getConnection();

  try {
    // Start the transaction
    await connection.beginTransaction();
    connection.__inTransaction = true;

    let sql, values, _result;

    await assertOfferEditable(connection, id);
    await deleteClosedLoansForProject({
      conn: connection,
      id_proyek: id,
    });

    sql = `delete from keranjangproyek where id_proyek = ?`;
    values = [id];
    [_result] = await connection.execute(sql, values);

    sql = `delete from subproyek where id_proyek = ?`;
    values = [id];
    [_result] = await connection.execute(sql, values);

    sql = `delete from proyek_keteranganpenawaran where id_proyek = ?`;
    values = [id];
    [_result] = await connection.execute(sql, values);

    sql = `delete from rekapitulasiproyek where id_proyek = ?`;
    values = [id];
    [_result] = await connection.execute(sql, values);

    sql = `delete from ${table} where id = ?`;
    values = [id];
    [_result] = await connection.execute(sql, values);

    // If no errors, commit the transaction
    await connection.commit();
    console.log("Transaction committed successfully.");

    return { message: "Sukses" };
  } catch (error) {
    // If any error occurs, rollback the transaction
    await connection.rollback();
    console.error("Transaction rolled back due to error:", error);
    throw error;
  } finally {
    connection.__inTransaction = false;
    // Release the connection back to the pool
    connection.release();
  }
};
const exportPenawaran = async ({ id, start, end }) => {
  const sql = `select p.id id_proyek, p.nama namaproyek, p.id_Perusahaan idperusahaan, p.klien, p.tanggal tanggalproyek, pr.nama namaproduk, pr.hargamodal, pr.hargajual, pr.tanggal tanggalproduk, pr.tipe, pr.stok, pr.satuan, i.nama namainstansi, i.swasta, i.kota, i.alamat alamatinstansi, m.nama namamerek, v.nama namavendor, v.alamat alamatvendor, kp.versi, kp.jumlah, kp.harga, kp.hargakustom, kp.instalasi, k.nama namakaryawan, kpr.nama namakategoriproduk, rp.versi versirekapitulasiproyek, rp.diskon, rp.pajak, rp.audio, rp.cctv, rp.multimedia from keranjangproyek kp left join proyek p on kp.id_proyek=p.id left join produk pr on kp.id_produk = pr.id left join merek m on pr.id_merek=m.id left join vendor v on pr.id_vendor=v.id left join instansi i on p.id_instansi=i.id left join karyawan k on p.id_karyawan=k.id left join kategoriproduk kpr on pr.id_kategori=kpr.id left join rekapitulasiproyek rp on p.id=rp.id_proyek where 1=1 ${
    id ? "and id_proyek = ?" : ""
  } ${start ? "and p.tanggal>=?" : ""} ${end ? "and p.tanggal<=?" : ""}`;
  const values = [];
  if (id) values.push(id);
  if (start) values.push(start);
  if (end) values.push(end);
  const [rows] = await pool.execute(sql, values);
  return rows;
};
module.exports = {
  list,
  create,
  update,
  updateVersion,
  destroy,
  exportPenawaran,
};
