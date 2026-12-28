const { pool } = require("./db.2.0.0.cjs");
require("dotenv").config();
// bcrypt setup
// https://www.npmjs.com/package/bcrypt
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const saltRounds = +process.env.SALT_ROUNDS;

const table = "user";

const SUPER_ROLE = "super";
const _MAX_RANK = 10;

const canResetPasswordWithoutCurrentPassword = (actorRole, targetRole) =>
  actorRole === SUPER_ROLE && targetRole !== SUPER_ROLE;

const hashPassword = (password) => {
  return new Promise((resolve, reject) => {
    bcrypt.hash(password, saltRounds, function (err, hash) {
      if (err) reject(err);
      resolve(hash);
    });
  });
};

const normalizeUsername = (username) => {
  if (typeof username !== "string") {
    throw new Error("Username wajib diisi");
  }

  const normalized = username.trim();
  if (!normalized) throw new Error("Username wajib diisi");
  if (Array.from(normalized).length > 32) {
    throw new Error("Username maksimal 32 karakter");
  }

  return normalized;
};

const usernameConflictError = () =>
  Object.assign(new Error("Username sudah digunakan"), {
    code: "USERNAME_TAKEN",
  });

const assertUsernameAvailable = async (username, excludedId) => {
  const sql = `Select id From ${table} Where username=?${
    excludedId == null ? "" : " and id<>?"
  } Limit 1`;
  const values =
    excludedId == null ? [username] : [username, excludedId];
  const [rows] = await pool.execute(sql, values);

  if (rows.length > 0) throw usernameConflictError();
};

const translateUsernameConflict = (error) => {
  if (error?.code === "ER_DUP_ENTRY") throw usernameConflictError();
  throw error;
};

const normalizeAssignedRoles = (extraRoles, primaryRole) => {
  if (typeof primaryRole !== "string" || !primaryRole.trim()) {
    throw new Error("Peran utama wajib dipilih");
  }

  const primary = primaryRole.trim();
  if (extraRoles !== undefined && !Array.isArray(extraRoles)) {
    throw new Error("Daftar peran tambahan tidak valid");
  }
  const normalizedExtras = (extraRoles ?? []).map((role) => {
    if (typeof role !== "string" || !role.trim() || role.trim().length > 20) {
      throw new Error("Daftar peran tambahan tidak valid");
    }
    return role.trim();
  });
  const roles = [...new Set([primary, ...normalizedExtras])];
  if (roles.includes(SUPER_ROLE) && roles.length > 1) {
    throw new Error("Akun super hanya dapat memiliki satu peran");
  }

  return roles;
};

const withTransaction = async (callback) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await callback(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

const assertAssignedRolesExist = async (
  connection,
  roles,
  actor,
) => {
  const placeholders = roles.map(() => "?").join(", ");
  const [rows] = await connection.execute(
    `SELECT nama, rank FROM peran WHERE nama IN (${placeholders})`,
    roles,
  );
  if (rows.length !== roles.length) {
    throw new Error("Satu atau beberapa peran tidak ditemukan");
  }
  assertRoleRanksAllowed(rows, actor);
};

const replaceAssignedRoles = async (connection, userId, roles) => {
  await connection.execute("DELETE FROM user_roles WHERE id_user = ?", [
    userId,
  ]);
  await connection.execute(
    `INSERT INTO user_roles (id_user, peran) VALUES ${roles
      .map(() => "(?, ?)")
      .join(", ")}`,
    roles.flatMap((role) => [userId, role]),
  );
};

const assertRoleRanksAllowed = (roles, actor) => {
  const actorRank = Number(actor?.rank);
  if (!actor?.id || !Number.isFinite(actorRank)) {
    throw new Error("Autentikasi pengguna tidak valid");
  }
  if (
    roles.some(
      (role) =>
        !Number.isFinite(Number(role.rank)) || Number(role.rank) <= actorRank,
    )
  ) {
    throw new Error("Anda tidak memiliki izin untuk menetapkan peran ini");
  }
};

const login = async ({ username, password, id_perusahaan }) => {
  if (!id_perusahaan) throw new Error("Perusahaan wajib dipilih");
  const sql = `Select u.*, p.rank, p.keterangan keteranganperan, k.nama From ${table} u 
  left join peran p on p.nama=u.peran
  left join karyawan k on k.id=u.id_karyawan
  where username=?`;
  const values = [username];

  const [rows] = await pool.execute(sql, values);
  if (rows.length === 0) {
    console.log("Username not found");
    throw new Error("Username tidak ditemukan");
  }

  const {
    password: hash,
    lastupdate: _lastupdate,
    lastuser: _lastuser,
    manualinput: _manualinput,
    inputcode: _inputcode,
    keterangan: _keterangan,
    ...user
  } = rows[0];
  const result = await bcrypt.compare(password, hash);
  if (!result) {
    console.log("Incorrect password");
    throw new Error("Password salah");
  }

  const [companies] = await pool.execute(
    `SELECT id FROM perusahaan
     WHERE id = ?
       AND (is_main = 1 OR NOT EXISTS (
         SELECT 1 FROM perusahaan WHERE is_main = 1
       ))`,
    [id_perusahaan],
  );
  if (companies.length === 0) {
    throw new Error("Perusahaan bukan perusahaan utama atau tidak ditemukan");
  }

  const [assignedRoles] = await pool.execute(
    "SELECT peran FROM user_roles WHERE id_user = ? ORDER BY peran",
    [user.id],
  );
  if (assignedRoles.length === 0) {
    throw new Error("Akun ini belum memiliki peran yang ditetapkan");
  }

  user.assigned_roles = assignedRoles.map((role) => role.peran);
  user.requires_role_selection = user.assigned_roles.length > 1;
  user.id_perusahaan = Number(id_perusahaan);
  user.can_switch_role = user.peran === SUPER_ROLE;

  const token = jwt.sign(user, process.env.JWT_SECRET, { expiresIn: "8h" });
  console.log("Logged in successfully");

  return {
    user: { ...user, expiresIn: 8 * 60 * 60 * 1000 },
    token,
  };
};

const list = async ({ id = 0, peran = "", rank = "" }) => {
  console.log({ id, peran, rank });
  const sql = `Select u.id, u.username, u.peran, u.id_karyawan, k.nama, p.rank, p.keterangan keteranganperan From ${table} u 
  left join karyawan k on k.id=u.id_karyawan 
  left join peran p on p.nama=u.peran 
  where 1=1${
    peran == SUPER_ROLE
      ? ""
      : // : ` and (u.id=?${rank && rank <= MAX_RANK ? " or rank>?" : ""}) `
        ` and (u.id=?${rank ? " or rank>?" : ""}) `
  }
  order by rank, username, id`;
  const values = [...(id ? [id] : []), ...(rank ? [rank] : [])];
  console.log({ sql, values });

  const [rows] = await pool.execute(sql, values);
  console.log(rows);
  if (rows.length === 0) return rows;

  const placeholders = rows.map(() => "?").join(", ");
  const [assignedRoles] = await pool.execute(
    `SELECT id_user, peran FROM user_roles WHERE id_user IN (${placeholders}) ORDER BY peran`,
    rows.map((row) => row.id),
  );
  const rolesByUser = new Map();
  for (const role of assignedRoles) {
    const roles = rolesByUser.get(role.id_user) ?? [];
    roles.push(role.peran);
    rolesByUser.set(role.id_user, roles);
  }

  return rows.map((row) => ({
    ...row,
    perans: rolesByUser.get(row.id) ?? [row.peran],
  }));
};

const create = async ({
  username,
  password,
  peran,
  peran_tambahan,
  perans,
  actor,
  id_karyawan = null,
}) => {
  username = normalizeUsername(username);
  peran = typeof peran === "string" ? peran.trim() : peran;
  const extraRoles = peran_tambahan ?? perans;
  const assignedRoles = normalizeAssignedRoles(extraRoles, peran);
  await assertUsernameAvailable(username);
  const hash = await hashPassword(password);

  try {
    return await withTransaction(async (connection) => {
      await assertAssignedRolesExist(connection, assignedRoles, actor);
      const [result] = await connection.execute(
        `insert into ${table} (username, password, peran, id_karyawan) values (?,?,?,?)`,
        [username, hash, peran, id_karyawan],
      );
      await replaceAssignedRoles(connection, result.insertId, assignedRoles);
      return result;
    });
  } catch (error) {
    translateUsernameConflict(error);
  }
};

const update = async ({
  id,
  username,
  password,
  peran,
  peran_tambahan,
  perans,
  actor,
  passwordlama,
  srcusername: _srcusername,
  id_karyawan = null,
}) => {
  username = normalizeUsername(username);
  peran = typeof peran === "string" ? peran.trim() : peran;
  const extraRoles = peran_tambahan ?? perans;
  const assignedRoles = normalizeAssignedRoles(extraRoles, peran);
  await assertUsernameAvailable(username, id);

  const [rows] = await pool.execute(
    `Select password, peran From ${table} Where id=?`,
    [id],
  );
  if (rows.length === 0) {
    throw new Error("Username tidak ditemukan");
  }

  if (password) {
    const oldPasswordMatches =
      typeof passwordlama === "string" &&
      passwordlama.length > 0 &&
      (await bcrypt.compare(passwordlama, rows[0].password));
    const canResetWithoutCurrentPassword =
      canResetPasswordWithoutCurrentPassword(actor?.peran, rows[0].peran);

    if (!oldPasswordMatches && !canResetWithoutCurrentPassword) {
      throw new Error("Password lama tidak sesuai");
    }
  }

  const newHash = password ? await hashPassword(password) : null;
  try {
    return await withTransaction(async (connection) => {
      await assertAssignedRolesExist(connection, assignedRoles, actor);
      const [result] = newHash
        ? await connection.execute(
            `update ${table} set username=?, password=?, peran=?, id_karyawan=? where id=?`,
            [username, newHash, peran, id_karyawan, id],
          )
        : await connection.execute(
            `update ${table} set username=?, peran=?, id_karyawan=? where id=?`,
            [username, peran, id_karyawan, id],
          );
      await replaceAssignedRoles(connection, id, assignedRoles);
      return result;
    });
  } catch (error) {
    translateUsernameConflict(error);
  }
};

const changeUsername = async ({ id, username, currentPassword }) => {
  username = normalizeUsername(username);
  if (typeof currentPassword !== "string" || !currentPassword) {
    throw new Error("Password saat ini wajib diisi");
  }

  const [rows] = await pool.execute(
    `Select password From ${table} Where id=?`,
    [id],
  );
  if (rows.length === 0) throw new Error("Pengguna tidak ditemukan");

  const passwordMatches = await bcrypt.compare(
    currentPassword,
    rows[0].password,
  );
  if (!passwordMatches) throw new Error("Password saat ini tidak sesuai");

  await assertUsernameAvailable(username, id);

  try {
    await pool.execute(`Update ${table} Set username=? Where id=?`, [
      username,
      id,
    ]);
  } catch (error) {
    translateUsernameConflict(error);
  }

  return { username };
};

const destroy = async ({ id, actor }) => {
  if (id == -1) throw new Error("Tidak bisa menghapus user super");
  const [rows] = await pool.execute(
    `SELECT
       u.peran AS primary_role,
       primary_role.rank AS primary_rank,
       COALESCE(ur.peran, u.peran) AS nama,
       p.rank
     FROM ${table} u
     LEFT JOIN user_roles ur ON ur.id_user = u.id
     LEFT JOIN peran primary_role ON primary_role.nama = u.peran
     LEFT JOIN peran p ON p.nama = COALESCE(ur.peran, u.peran)
     WHERE u.id = ?`,
    [id],
  );
  if (rows.length === 0) throw new Error("User tidak ditemukan");
  const targetRoles = [
    ...rows.map(({ nama, rank }) => ({ nama, rank })),
    { nama: rows[0].primary_role, rank: rows[0].primary_rank },
  ];
  if (targetRoles.some((role) => role.nama === SUPER_ROLE)) {
    throw new Error("Tidak bisa menghapus user super");
  }
  assertRoleRanksAllowed(targetRoles, actor);

  const sql = `delete from ${table} where id = ?`;
  const values = [id];
  const [result] = await pool.execute(sql, values);
  return result;
};

module.exports = {
  list,
  create,
  update,
  destroy,
  login,
  changeUsername,
  normalizeAssignedRoles,
  assertAssignedRolesExist,
  assertRoleRanksAllowed,
  canResetPasswordWithoutCurrentPassword,
};
