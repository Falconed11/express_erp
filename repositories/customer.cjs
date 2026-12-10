const { pool } = require("./db.2.0.0.cjs");

const table = "instansi";

const normalizeAktif = (value) => {
  if ([true, 1, "1"].includes(value)) return 1;
  if ([false, 0, "0"].includes(value)) return 0;
  throw new Error("Filter aktif tidak valid.");
};

const normalizeVerified = (value) => {
  if ([true, 1, "1"].includes(value)) return 1;
  if ([false, 0, "0"].includes(value)) return 0;
  throw new Error("Status verifikasi tidak valid.");
};

const canManageVerified = (peran) => ["owner", "super"].includes(peran);
const canViewInactive = (peran) =>
  canManageVerified(peran) || peran === "sales";
const canSetVerifiedOnCreate = (peran, verified) =>
  verified === undefined || canManageVerified(peran);
const verifiedForCreator = (peran, verified) =>
  canManageVerified(peran) && verified !== undefined
    ? normalizeVerified(verified)
    : 0;

const isCreatedBy = (instansi, employeeId) =>
  instansi?.created_by != null &&
  employeeId != null &&
  String(instansi.created_by) === String(employeeId);

const canSalesEditUnverified = (instansi, employeeId) =>
  isCreatedBy(instansi, employeeId) &&
  instansi?.verified != null &&
  Number(instansi.verified) === 0;

const list = async ({ id, limit, aktif, includeInactive }) => {
  const activeFilter = [true, 1, "1"].includes(includeInactive)
    ? null
    : aktif === undefined
      ? id
        ? null
        : 1
      : normalizeAktif(aktif);
  const pembayaran = `select id_instansi id, sum(nominal) pembayaran from pembayaranproyek pp left join proyek p on pp.id_proyek=p.id group by id_instansi`;
  const produksi = `select id_instansi id, sum(jumlah*harga) produksi, count(*) jumlah_proyek from pengeluaranproyek pp left join proyek p on pp.id_proyek=p.id group by id`;
  const jumlah_proyek = `select id_instansi id, count(*) jumlah_proyek from proyek group by id_instansi`;
  const sql = `select ji.nama jenisinstansi, gi.nama golonganinstansi, i.id_jenisinstansi, i.id_golonganinstansi, i.swasta, i.kota, i.id, i.nama, i.alamat, i.aktif, i.verified, coalesce((pm.pembayaran-p.produksi),0) provit, coalesce(jp.jumlah_proyek,0) jumlah_proyek, i.created_by, i.lastuser, i.lastupdate, i.updated_by, i.updated_at, k.nama namakaryawan, k.nama AS updated_by_name from ${table} i
  left join (${pembayaran}) pm on i.id=pm.id
  left join (${produksi}) p on i.id=p.id
  left join (${jumlah_proyek}) jp on i.id = jp.id
  left join karyawan k on k.id=i.updated_by
  left join jenisinstansi ji on ji.id=i.id_jenisinstansi
  left join golonganinstansi gi on gi.id=i.id_golonganinstansi
  where 1=1 ${id ? "and i.id=?" : ""} ${activeFilter === null ? "" : "and i.aktif=?"}
  order by i.nama ${limit ? "limit ?" : ""}`;
  const values = [];
  if (id) values.push(id);
  if (activeFilter !== null) values.push(activeFilter);
  if (limit) values.push(limit);
  const [rows] = await pool.execute(sql, values);
  return rows;
};

const transfer = async ({ id, newId }) => {
  if (!id) throw new Error("Id lama wajib diisi!");
  if (!newId) throw new Error("Id baru wajib diisi!");
  const field = "id_instansi";
  try {
    const sql = `update proyek set ${field}= ? where ${field} = ?`;
    const values = [newId, id];
    const [res] = await pool.execute(sql, values);
    return res;
  } catch (err) {
    console.error("Query error: ", err);
    throw err;
  }
};

const create = async ({
  nama,
  swasta,
  id_jenisinstansi = null,
  id_golonganinstansi = null,
  kota,
  alamat = "",
  created_by = null,
  verified = 0,
  updated_by,
  lastuser = null,
  conn = pool,
}) => {
  if (!nama || !kota || !swasta)
    throw new Error("Nama, Kota, dan Swasta/Negri wajib diisi!");
  const auditUser = updated_by ?? lastuser;
  const creatorId = created_by;
  const verifiedValue = normalizeVerified(verified);
  const sql = `insert into ${table} (nama, swasta, id_jenisinstansi, id_golonganinstansi, kota, alamat, lastuser, updated_by, created_by, verified) values (?,?,?,?,?,?,?,?,?,?)`;
  const values = [
    nama,
    swasta,
    id_jenisinstansi,
    id_golonganinstansi,
    kota,
    alamat,
    auditUser,
    auditUser,
    creatorId,
    verifiedValue,
  ];
  const [result] = await conn.execute(sql, values);
  return result.insertId;
};

const update = async ({ id, salesOwnerId, ...rest }) => {
  const allowedFields = [
    "nama",
    "swasta",
    "id_jenisinstansi",
    "id_golonganinstansi",
    "kota",
    "alamat",
    "lastuser",
    "updated_by",
    "aktif",
    "verified",
  ];
  const fields = [];
  const values = [];
  for (const [key, value] of Object.entries(rest)) {
    if (allowedFields.includes(key) && value !== undefined) {
      if (key === "updated_by" || key === "lastuser") {
        fields.push("updated_by=?", "lastuser=?");
        values.push(value, value);
      } else {
        fields.push(`${key}=?`);
        values.push(
          key === "aktif"
            ? normalizeAktif(value)
            : key === "verified"
              ? normalizeVerified(value)
              : value,
        );
      }
    }
  }
  if (fields.length === 0)
    return { affectedRows: 0, message: "No fields to update" };
  values.push(id);
  const salesGuard =
    salesOwnerId == null ? "" : " AND created_by = ? AND verified = 0";
  if (salesOwnerId != null) values.push(salesOwnerId);
  const sql = `UPDATE ${table} SET ${fields.join(", ")} WHERE id = ?${salesGuard}`;
  const [updateResult] = await pool.execute(sql, values);
  return updateResult;
};

const destroy = async ({ id, updated_by, lastuser }) => {
  return update({ id, aktif: 0, updated_by: updated_by ?? lastuser });
};

const deactivateAll = async ({ updated_by, lastuser } = {}) => {
  const auditUser = updated_by ?? lastuser ?? null;
  const [result] = await pool.execute(
    `UPDATE ${table} SET aktif=0, updated_by=?, lastuser=? WHERE aktif=1`,
    [auditUser, auditUser],
  );
  return result;
};

module.exports = {
  list,
  create,
  update,
  destroy,
  transfer,
  deactivateAll,
  isCreatedBy,
  canSalesEditUnverified,
  canManageVerified,
  canViewInactive,
  canSetVerifiedOnCreate,
  verifiedForCreator,
};
