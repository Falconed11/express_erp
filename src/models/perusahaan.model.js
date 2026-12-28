import pool from "../config/db.js";

export const getSelectableCompanyOptions = async () => {
  const [rows] = await pool.execute(
    `SELECT id, nama FROM perusahaan
     WHERE is_main = 1 OR NOT EXISTS (
       SELECT 1 FROM perusahaan WHERE is_main = 1
     )
     ORDER BY nama, id`,
  );
  return rows;
};

export const setMain = async (companyId, isMain) => {
  const [result] = await pool.execute(
    "UPDATE perusahaan SET is_main = ? WHERE id = ?",
    [isMain ? 1 : 0, companyId],
  );

  if (result.affectedRows === 0) {
    const [rows] = await pool.execute(
      "SELECT id FROM perusahaan WHERE id = ? LIMIT 1",
      [companyId],
    );
    if (rows.length === 0) {
      const error = new Error("Perusahaan tidak ditemukan");
      error.statusCode = 404;
      throw error;
    }
  }

  return { id: companyId, is_main: Boolean(isMain) };
};
