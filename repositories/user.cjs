const { pool } = require("./db.2.0.0.cjs");
require("dotenv").config();
// bcrypt setup
// https://www.npmjs.com/package/bcrypt
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const saltRounds = +process.env.SALT_ROUNDS;

const table = "user";

const SUPER_ROLE = "super";
const HIGH_ROLES = ["super", "owner"];
const _MAX_RANK = 10;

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
    "SELECT id FROM perusahaan WHERE id = ?",
    [id_perusahaan],
  );
  if (companies.length === 0) throw new Error("Perusahaan tidak ditemukan");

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
  return rows;
};

const create = async ({ username, password, peran, id_karyawan = null }) => {
  username = normalizeUsername(username);
  await assertUsernameAvailable(username);
  const hash = await hashPassword(password);
  const sql = `insert into ${table} (username, password, peran, id_karyawan) values (?,?,?,?)`;
  const values = [username, hash, peran, id_karyawan];

  try {
    const [result] = await pool.execute(sql, values);
    return result;
  } catch (error) {
    translateUsernameConflict(error);
  }
};

const update = async ({
  id,
  username,
  password,
  peran,
  passwordlama,
  srcusername: _srcusername,
  srcperan,
  id_karyawan = null,
}) => {
  username = normalizeUsername(username);
  await assertUsernameAvailable(username, id);

  const [rows] = await pool.execute(
    `Select password From ${table} Where id=?`,
    [id],
  );
  if (rows.length === 0) {
    throw new Error("Username tidak ditemukan");
  }

  const oldHash = rows[0].password;
  const oldPasswordMatches = await bcrypt.compare(passwordlama, oldHash);
  if (!oldPasswordMatches && !HIGH_ROLES.includes(srcperan)) {
    throw new Error("Password lama tidak sesuai");
  }

  if (password) {
    const newHash = await hashPassword(password);
    const sql = `update ${table} set username=?, password=?, peran=?, id_karyawan=? where id=?`;
    const values = [username, newHash, peran, id_karyawan, id];
    try {
      const [result] = await pool.execute(sql, values);
      return result;
    } catch (error) {
      translateUsernameConflict(error);
    }
  }

  const sql = `update ${table} set username=?, peran=?, id_karyawan=? where id=?`;
  const values = [username, peran, id_karyawan, id];
  try {
    const [result] = await pool.execute(sql, values);
    return result;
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

const destroy = async ({ id }) => {
  if (id == -1) throw new Error("Tidak bisa menghapus user super");
  const res = await pool.execute(`Select peran From ${table} Where id=?`, [id]);
  if (res.length === 0) throw new Error("User tidak ditemukan");
  const selected = res[0];
  if (selected.peran === "super")
    throw new Error("Tidak bisa menghapus user super");
  const sql = `delete from ${table} where id = ?`;
  const values = [id];
  const [result] = await pool.execute(sql, values);
  return result;
};

module.exports = { list, create, update, destroy, login, changeUsername };
