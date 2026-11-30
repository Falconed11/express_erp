import { generateStandardCRUDModel } from "../default/default.model.js";
import db from "../../config/db.js";
import transactionHelper from "../../../helpers/transaction.cjs";
import priceDefaults from "../../../repositories/produk-price-default.repository.cjs";
import priceDefaultUtil from "../../../repositories/produk-price-default.util.cjs";

const { resolveProductPrices } = priceDefaultUtil;
const { withTransaction } = transactionHelper;

const TABLE_NAME = "produk";
const buildPageFilter = ({
  id,
  kategori,
  merek,
  aktif,
  isReadyStock,
  nama,
  searchMode = "mirip",
  tipe,
  id_kustom,
  customPrice,
} = {}) => {
  const conditions = ["p.tanggal >= ?"];
  const values = ["2025-01-01"];

  if (id) {
    conditions.push("p.id = ?");
    values.push(id);
  }
  if (kategori) {
    conditions.push("p.id_kategori = ?");
    values.push(kategori);
  }
  if (merek) {
    conditions.push("p.id_merek = ?");
    values.push(merek);
  }
  if (String(tipe ?? "").trim()) {
    conditions.push("LOWER(TRIM(COALESCE(p.tipe, ''))) = LOWER(TRIM(?))");
    values.push(String(tipe).trim());
  }
  if (aktif === "0" || aktif === "1") {
    conditions.push("p.aktif = ?");
    values.push(aktif);
  }
  if (isReadyStock === "true" || isReadyStock === "1") {
    conditions.push("p.stok > 0");
  }

  if (customPrice === "jual") conditions.push("p.hargajual_custom = 1");
  if (customPrice === "batas") conditions.push("p.hargabatas_custom = 1");
  if (customPrice === "either")
    conditions.push("(p.hargajual_custom = 1 OR p.hargabatas_custom = 1)");
  if (customPrice === "none")
    conditions.push("(p.hargajual_custom = 0 AND p.hargabatas_custom = 0)");

  const customId = String(id_kustom ?? "").trim();
  if (customId) {
    conditions.push("LOWER(COALESCE(p.id_kustom, '')) LIKE ?");
    values.push(`%${customId.toLowerCase()}%`);
  }

  const searchTerms = String(nama ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (searchTerms.length > 0) {
    const searchColumns = [
      "p.nama",
      "m.nama",
      "mv.nama",
      "p.tipe",
      "p.keterangan",
      "p.id_kustom",
    ];
    const termConditions = searchTerms.map(
      () =>
        `(${searchColumns
          .map((column) => `LOWER(COALESCE(${column}, '')) LIKE ?`)
          .join(" OR ")})`,
    );
    conditions.push(
      `(${termConditions.join(searchMode === "persis" ? " AND " : " OR ")})`,
    );
    values.push(
      ...searchTerms.flatMap((term) => searchColumns.map(() => `%${term}%`)),
    );
  }

  return { where: `WHERE ${conditions.join(" AND ")}`, values };
};

const getPageMetadata = (filters, total) => {
  const pageSize = Math.min(
    100,
    Math.max(1, Number.parseInt(filters.pageSize, 10) || 25),
  );
  const totalPages = Math.ceil(total / pageSize);
  const requestedPage = Math.max(1, Number.parseInt(filters.page, 10) || 1);
  const page = Math.min(requestedPage, Math.max(totalPages, 1));

  return { page, pageSize, totalPages, offset: (page - 1) * pageSize };
};

const extraAllowedFields = [
  "id_kategori",
  "id_kustom",
  "id_merek",
  "tipe",
  "id_vendor",
  "stok",
  "satuan",
  "hargamodal",
  "hargajual",
  "hargajual_custom",
  "hargabatas",
  "hargabatas_custom",
  "main_vendor",
  "tanggal",
  "jatuhtempo",
  "terbayar",
  "lunas",
  "keterangan",
  "manualinput",
];

const baseModel = generateStandardCRUDModel({
  tableName: TABLE_NAME,
  extraAllowedFieldsForCreate: extraAllowedFields,
  extraAllowedFieldsForUpdate: [...extraAllowedFields, "aktif"],
});

const Model = {
  ...baseModel,
  async patch(id, data, connection = db) {
    const applyUpdate = async (trx) => {
      const [existingRows] = await trx.execute(
        "SELECT * FROM produk WHERE id = ? LIMIT 1",
        [id],
      );
      const existing = existingRows[0];
      if (!existing) throw new Error("Data not found");
      const isStatusOnlyUpdate = Object.keys(data).every((key) =>
        ["aktif", "updated_by", "changed_by"].includes(key),
      );
      if (isStatusOnlyUpdate) return baseModel.patch(id, data, trx);

      const defaults = await priceDefaults.getDefaults(trx);
      const prices = resolveProductPrices(
        { ...existing, ...data },
        defaults,
        existing,
      );
      return baseModel.patch(id, { ...data, ...prices }, trx);
    };
    return connection === db
      ? withTransaction(db, applyUpdate)
      : applyUpdate(connection);
  },
  async getStockCount() {
    const [rows] = await db.execute(
      "SELECT COUNT(*) AS count FROM produk WHERE stok > 0",
    );
    return Number(rows[0]?.count ?? 0);
  },
  async getStockEntriesForExport() {
    const [rows] = await db.execute(`
      SELECT
        kp.nama AS kategori,
        p.nama AS produk,
        m.nama AS merek,
        p.tipe,
        v.nama AS vendor,
        pm.jumlah - COALESCE(pm.keluar, 0) AS jumlah_keluar,
        p.satuan,
        pm.harga AS harga_modal,
        (pm.jumlah - COALESCE(pm.keluar, 0)) * pm.harga AS total_modal
      FROM produkmasuk pm
      INNER JOIN produk p ON p.id = pm.id_produk
      LEFT JOIN kategoriproduk kp ON kp.id = p.id_kategori
      LEFT JOIN merek m ON m.id = p.id_merek
      LEFT JOIN vendor v ON v.id = pm.id_vendor
      WHERE pm.jumlah > COALESCE(pm.keluar, 0)
      ORDER BY kp.nama, p.nama, pm.tanggal DESC, pm.id
    `);
    return rows;
  },
  async getPageCandidates(filters = {}) {
    const { where, values } = buildPageFilter(filters);
    const [countRows] = await db.execute(
      `SELECT COUNT(*) AS total
       FROM ${TABLE_NAME} p
       LEFT JOIN merek m ON m.id = p.id_merek
       LEFT JOIN vendor mv ON mv.id = p.main_vendor
       ${where}`,
      values,
    );
    const total = Number(countRows[0]?.total ?? 0);
    const metadata = getPageMetadata(filters, total);
    const [candidates] = await db.execute(
      `SELECT
         p.id,
         p.nama,
         p.id_kustom,
         p.tipe,
         p.tanggal,
         kp.nama AS kategoriproduk,
         m.nama AS nmerek
       FROM ${TABLE_NAME} p
       LEFT JOIN merek m ON m.id = p.id_merek
       LEFT JOIN vendor mv ON mv.id = p.main_vendor
       LEFT JOIN kategoriproduk kp ON kp.id = p.id_kategori
       ${where}
       ORDER BY p.tanggal DESC, kategoriproduk, p.nama, m.nama, p.id`,
      values,
    );

    return { candidates, total, ...metadata };
  },
  async getPageItems(ids, id_perusahaan = null) {
    if (!ids.length) return [];
    const placeholders = ids.map(() => "?").join(", ");
    const [items] = await db.execute(
      `SELECT
         p.*,
         COALESCE(psp.stok, 0) AS stok_perusahaan,
         COALESCE((
           SELECT SUM(loan.jumlah - COALESCE(returns.jumlah_dikembalikan, 0))
           FROM produkpinjaman loan
           LEFT JOIN (
             SELECT id_produkpinjaman, SUM(jumlah) AS jumlah_dikembalikan
             FROM produkpinjamanpengembalian
             GROUP BY id_produkpinjaman
           ) returns ON returns.id_produkpinjaman = loan.id
           WHERE loan.id_produk = p.id
             AND loan.id_perusahaan_pemberi = ?
         ), 0) AS stok_dipinjam,
         kp.nama AS kategoriproduk,
         m.nama AS nmerek,
         v.nama AS nvendor,
         mv.nama AS nmain_vendor,
         (SELECT COUNT(DISTINCT kpy.id_proyek)
            FROM keranjangproyek kpy WHERE kpy.id_produk = p.id) AS nkeranjangproyek,
         (SELECT COUNT(*) FROM produkmasuk pm WHERE pm.id_produk = p.id) AS nprodukmasuk,
         (SELECT COUNT(*) FROM pengeluaranproyek pp WHERE pp.id_produk = p.id) AS npengeluaranproyek
       FROM ${TABLE_NAME} p
       LEFT JOIN merek m ON m.id = p.id_merek
       LEFT JOIN vendor v ON v.id = p.id_vendor
       LEFT JOIN vendor mv ON mv.id = p.main_vendor
       LEFT JOIN kategoriproduk kp ON kp.id = p.id_kategori
       LEFT JOIN produkstokperusahaan psp
         ON psp.id_produk = p.id AND psp.id_perusahaan = ?
       WHERE p.id IN (${placeholders})`,
      [id_perusahaan, id_perusahaan, ...ids],
    );
    return items;
  },
  async getPage(filters = {}) {
    const {
      id_perusahaan,
    } = filters;
    const { where, values } = buildPageFilter(filters);
    const [countRows] = await db.execute(
      `SELECT COUNT(*) AS total
       FROM ${TABLE_NAME} p
       LEFT JOIN merek m ON m.id = p.id_merek
       LEFT JOIN vendor mv ON mv.id = p.main_vendor
       ${where}`,
      values,
    );
    const total = Number(countRows[0]?.total ?? 0);
    const { page, pageSize, totalPages, offset } = getPageMetadata(
      filters,
      total,
    );

    const [items] = await db.execute(
      `SELECT
         p.*,
         COALESCE(psp.stok, 0) AS stok_perusahaan,
         COALESCE((
           SELECT SUM(loan.jumlah - COALESCE(returns.jumlah_dikembalikan, 0))
           FROM produkpinjaman loan
           LEFT JOIN (
             SELECT id_produkpinjaman, SUM(jumlah) AS jumlah_dikembalikan
             FROM produkpinjamanpengembalian
             GROUP BY id_produkpinjaman
           ) returns ON returns.id_produkpinjaman = loan.id
           WHERE loan.id_produk = p.id
             AND loan.id_perusahaan_pemberi = ?
         ), 0) AS stok_dipinjam,
         kp.nama AS kategoriproduk,
         m.nama AS nmerek,
         v.nama AS nvendor,
         mv.nama AS nmain_vendor,
         (SELECT COUNT(DISTINCT kpy.id_proyek)
            FROM keranjangproyek kpy WHERE kpy.id_produk = p.id) AS nkeranjangproyek,
         (SELECT COUNT(*) FROM produkmasuk pm WHERE pm.id_produk = p.id) AS nprodukmasuk,
         (SELECT COUNT(*) FROM pengeluaranproyek pp WHERE pp.id_produk = p.id) AS npengeluaranproyek
       FROM ${TABLE_NAME} p
       LEFT JOIN merek m ON m.id = p.id_merek
       LEFT JOIN vendor v ON v.id = p.id_vendor
       LEFT JOIN vendor mv ON mv.id = p.main_vendor
       LEFT JOIN kategoriproduk kp ON kp.id = p.id_kategori
       LEFT JOIN produkstokperusahaan psp
         ON psp.id_produk = p.id AND psp.id_perusahaan = ?
       ${where}
       ORDER BY p.tanggal DESC, kategoriproduk, p.nama, m.nama, p.id
       LIMIT ? OFFSET ?`,
      [
        id_perusahaan ?? null,
        id_perusahaan ?? null,
        ...values,
        pageSize,
        offset,
      ],
    );

    return {
      items,
      total,
      page,
      pageSize,
      totalPages,
    };
  },
  async cleanStock() {
    const connection = await db.getConnection();
    let transactionStarted = false;
    try {
      await connection.beginTransaction();
      transactionStarted = true;

      const [stockInResult] = await connection.execute(
        "UPDATE produkmasuk SET jumlah = COALESCE(keluar, 0) WHERE jumlah > COALESCE(keluar, 0)",
      );
      const [stockResetResult] = await connection.execute(
        "UPDATE produk SET stok = 0 WHERE stok > 0",
      );
      const [productResult] = await connection.execute(
        "UPDATE produk SET aktif = 0 WHERE aktif = 1",
      );

      await connection.commit();
      transactionStarted = false;
      return {
        stockEntriesUpdated: stockInResult.affectedRows,
        productsStockReset: stockResetResult.affectedRows,
        productsDeactivated: productResult.affectedRows,
      };
    } catch (error) {
      if (transactionStarted) {
        try {
          await connection.rollback();
        } catch (rollbackError) {
          error.rollbackError = rollbackError;
        }
      }
      throw error;
    } finally {
      connection.release();
    }
  },
};

export default Model;
export { buildPageFilter };
