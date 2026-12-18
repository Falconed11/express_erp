import pool from "../../config/db.js";

export const getCurrentAuthContext = async (userId, activeRoleName) => {
  const [rows] = await pool.execute(
    `SELECT
       u.id,
       u.username,
       u.id_karyawan,
       u.peran AS primary_role,
       ur.peran AS assigned_role,
       active_role.nama AS active_role_name,
       active_role.rank AS active_role_rank,
       active_role.keterangan AS active_role_description
     FROM \`user\` u
     LEFT JOIN user_roles ur ON ur.id_user = u.id
     LEFT JOIN peran active_role ON active_role.nama = ?
     WHERE u.id = ?
     ORDER BY ur.peran`,
    [activeRoleName, userId],
  );

  if (rows.length === 0 || !rows[0].active_role_name) return null;

  const row = rows[0];
  return {
    account: {
      id: row.id,
      username: row.username,
      idKaryawan: row.id_karyawan,
      primaryRole: row.primary_role,
    },
    assignedRoles: [
      ...new Set(
        rows
          .map(({ assigned_role }) => assigned_role)
          .filter((role) => typeof role === "string"),
      ),
    ],
    activeRole: {
      name: row.active_role_name,
      rank: row.active_role_rank,
      description: row.active_role_description,
    },
  };
};
