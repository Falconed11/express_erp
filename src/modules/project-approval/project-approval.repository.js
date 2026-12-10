import db from "../../config/db.js";
import {
  getRequiredApprovalLevelWithDiscounts,
  isAllowedApprovalLevelSelection,
  isApprovalSufficient,
  summarizeDiscountedPriceRows,
} from "./project-approval.rules.js";

const getPriceRows = async (executor, idProyek, versi, lock = false) => {
  const [rows] = await executor.execute(
    `SELECT kp.harga, kp.hargakustom, p.hargajual, p.hargabatas, kp.instalasi
     FROM keranjangproyek kp
     LEFT JOIN produk p ON p.id = kp.id_produk
     WHERE kp.id_proyek = ? AND kp.versi = ?${lock ? " FOR UPDATE" : ""}`,
    [idProyek, versi],
  );
  return rows;
};

const getRecapDiscounts = async (executor, idProyek, versi, lock = false) => {
  const [rows] = await executor.execute(
    `SELECT diskon, diskoninstalasi
     FROM rekapitulasiproyek
     WHERE id_proyek = ? AND versi = ?
     LIMIT 1${lock ? " FOR UPDATE" : ""}`,
    [idProyek, versi],
  );
  const recap = rows[0];
  return [
    { instalasi: 0, discount: Number(recap?.diskon) || 0 },
    { instalasi: 1, discount: Number(recap?.diskoninstalasi) || 0 },
  ].filter(({ discount }) => discount > 0);
};

const lockCompositeRows = async (executor, idProyek, versi) => {
  await executor.execute(
    `SELECT id
     FROM keranjangproyek_composite
     WHERE id_proyek = ? AND versi = ?
     FOR UPDATE`,
    [idProyek, versi],
  );
  await executor.execute(
    `SELECT component.id
     FROM keranjangproyek_composite_item component
     JOIN keranjangproyek_composite composite
       ON composite.id = component.id_composite
     WHERE composite.id_proyek = ? AND composite.versi = ?
     FOR UPDATE`,
    [idProyek, versi],
  );
};

const getDiscountedPriceRows = async (executor, idProyek, versi) => {
  const [rows] = await executor.execute(
    `SELECT price_rows.instalasi, price_rows.item_quantity,
            price_rows.composite_quantity, price_rows.harga,
            price_rows.hargakustom, price_rows.hargajual,
            price_rows.hargabatas, price_rows.hargamodal
     FROM (
       SELECT kp.instalasi, kp.jumlah AS item_quantity,
              1 AS composite_quantity, kp.harga, kp.hargakustom,
              p.hargajual, p.hargabatas, kp.hargamodal
       FROM keranjangproyek kp
       LEFT JOIN keranjangproyek_composite_item component
         ON component.id_keranjangproyek = kp.id
       LEFT JOIN produk p ON p.id = kp.id_produk
       WHERE kp.id_proyek = ? AND kp.versi = ?
         AND component.id IS NULL

       UNION ALL

       SELECT composite.instalasi, kp.jumlah AS item_quantity,
              composite.jumlah AS composite_quantity, kp.harga,
              kp.hargakustom, p.hargajual, p.hargabatas, kp.hargamodal
       FROM keranjangproyek_composite composite
       JOIN keranjangproyek_composite_item component
         ON component.id_composite = composite.id
       JOIN keranjangproyek kp
         ON kp.id = component.id_keranjangproyek
         AND kp.id_proyek = composite.id_proyek
         AND kp.versi = composite.versi
         AND kp.instalasi = composite.instalasi
       LEFT JOIN produk p ON p.id = kp.id_produk
       WHERE composite.id_proyek = ? AND composite.versi = ?
     ) price_rows`,
    [idProyek, versi, idProyek, versi],
  );
  return rows;
};

const getRequiredApprovalLevelForOffer = async (
  executor,
  idProyek,
  versi,
  lock = false,
) => {
  const [priceRows, discountedSections] = await Promise.all([
    getPriceRows(executor, idProyek, versi, lock),
    getRecapDiscounts(executor, idProyek, versi, lock),
  ]);
  if (discountedSections.length === 0) {
    return getRequiredApprovalLevelWithDiscounts(priceRows);
  }

  if (lock) await lockCompositeRows(executor, idProyek, versi);
  const discountedPriceRows = await getDiscountedPriceRows(
    executor,
    idProyek,
    versi,
  );
  const discountedTotals = summarizeDiscountedPriceRows(discountedPriceRows);
  return getRequiredApprovalLevelWithDiscounts(
    priceRows,
    discountedSections,
    discountedTotals,
  );
};

const getSavedApproval = async (executor, idProyek, versi, lock = false) => {
  const [rows] = await executor.execute(
    `SELECT approved_level, approved_by, approved_role, approved_at
     FROM proyek_penawaran_approval
     WHERE id_proyek = ? AND versi = ? AND aktif = 1
     LIMIT 1${lock ? " FOR UPDATE" : ""}`,
    [idProyek, versi],
  );
  return rows[0] ?? null;
};

const createStatus = async (executor, idProyek, versi) => {
  const requiredLevel = await getRequiredApprovalLevelForOffer(
    executor,
    idProyek,
    versi,
  );
  const savedApproval = await getSavedApproval(executor, idProyek, versi);
  const approvedLevel = savedApproval?.approved_level ?? null;
  return {
    id_proyek: idProyek,
    versi,
    requiredLevel,
    approvedLevel,
    approvedBy: savedApproval?.approved_by ?? null,
    approvedRole: savedApproval?.approved_role ?? null,
    approvedAt: savedApproval?.approved_at ?? null,
    hasApproval: Boolean(approvedLevel),
    isApproved: isApprovalSufficient(requiredLevel, approvedLevel),
  };
};

export const getProjectApprovalStatus = async (idProyek, versi) =>
  createStatus(db, idProyek, versi);

export const getProjectApprovalStatuses = async (idProyek) => {
  const [versions] = await db.execute(
    `SELECT versi FROM keranjangproyek WHERE id_proyek = ?
     UNION
     SELECT versi FROM rekapitulasiproyek WHERE id_proyek = ?
     ORDER BY versi`,
    [idProyek, idProyek],
  );
  return Promise.all(
    versions.map(({ versi }) => createStatus(db, idProyek, Number(versi))),
  );
};

export const approveProjectOffer = async (
  idProyek,
  versi,
  user,
  canApprove,
  requestedLevel,
) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const requiredLevel = await getRequiredApprovalLevelForOffer(
      conn,
      idProyek,
      versi,
      true,
    );
    if (!requiredLevel) {
      const status = await createStatus(conn, idProyek, versi);
      await conn.commit();
      return status;
    }
    const approvalLevel = requestedLevel ?? requiredLevel;
    if (
      !isAllowedApprovalLevelSelection(
        requiredLevel,
        approvalLevel,
        user.peran,
      ) ||
      !canApprove(approvalLevel, user.peran)
    ) {
      const error = new Error(
        approvalLevel === "owner"
          ? "Persetujuan owner atau super diperlukan untuk harga di bawah harga batas atau modal."
          : "Persetujuan head-sales atau lebih tinggi diperlukan untuk harga di bawah harga jual.",
      );
      error.statusCode = 403;
      throw error;
    }
    if (!user.id_karyawan) {
      const error = new Error(
        "Data karyawan untuk pemberi persetujuan tidak tersedia.",
      );
      error.statusCode = 403;
      throw error;
    }

    await conn.execute(
      `INSERT INTO proyek_penawaran_approval
        (id_proyek, versi, approved_level, approved_by, approved_role, approved_at,
         aktif, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP, 1, ?, ?)
       ON DUPLICATE KEY UPDATE
         approved_level = VALUES(approved_level),
         approved_by = VALUES(approved_by),
         approved_role = VALUES(approved_role),
         approved_at = CURRENT_TIMESTAMP,
         aktif = 1,
         updated_at = CURRENT_TIMESTAMP,
         updated_by = VALUES(updated_by)`,
      [
        idProyek,
        versi,
        approvalLevel,
        user.id_karyawan,
        user.peran,
        user.id_karyawan,
        user.id_karyawan,
      ],
    );
    const status = await createStatus(conn, idProyek, versi);
    await conn.commit();
    return status;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
};

export const cancelProjectOfferApproval = async (
  idProyek,
  versi,
  user,
  canCancel,
) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const savedApproval = await getSavedApproval(conn, idProyek, versi, true);
    if (savedApproval?.approved_level) {
      const approval = {
        approvedBy: savedApproval.approved_by,
        approvedLevel: savedApproval.approved_level,
      };
      if (!canCancel(approval, user)) {
        const error = new Error(
          "Anda tidak memiliki izin untuk membatalkan persetujuan penawaran ini.",
        );
        error.statusCode = 403;
        throw error;
      }
      await conn.execute(
        `UPDATE proyek_penawaran_approval
         SET approved_level = NULL,
             approved_by = NULL,
             approved_role = NULL,
             approved_at = NULL,
             updated_at = CURRENT_TIMESTAMP,
             updated_by = ?
         WHERE id_proyek = ? AND versi = ? AND aktif = 1`,
        [user?.id_karyawan ?? null, idProyek, versi],
      );
    }
    const status = await createStatus(conn, idProyek, versi);
    await conn.commit();
    return status;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
};
