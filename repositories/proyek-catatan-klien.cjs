const { pool } = require("./db.2.0.0.cjs");
const { assertOfferEditable } = require("../src/modules/project-approval/project-approval-invalidation.cjs");
const { assertProjectDetailEditor } = require("./project-edit-access.cjs");

const table = "proyek_catatan_klien";

const normalizeProjectId = (value) => {
  const projectId = Number(value);
  if (!Number.isInteger(projectId) || projectId <= 0) {
    const error = new Error("ID proyek tidak valid.");
    error.statusCode = 400;
    throw error;
  }
  return projectId;
};

const normalizeNote = (value) => {
  if (typeof value !== "string" || !value.trim()) {
    const error = new Error("Catatan klien wajib diisi.");
    error.statusCode = 400;
    throw error;
  }
  return value.trim();
};

const withTransaction = async (callback) => {
  const connection = await pool.getConnection();
  let transactionStarted = false;
  try {
    await connection.beginTransaction();
    transactionStarted = true;
    const result = await callback(connection);
    await connection.commit();
    transactionStarted = false;
    return result;
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

const lockProjectForEdit = async (connection, projectId, user) => {
  const [projects] = await connection.execute(
    "SELECT id, id_karyawan FROM proyek WHERE id = ? FOR UPDATE",
    [projectId],
  );
  const project = projects[0];
  if (!project) {
    const error = new Error("Proyek tidak ditemukan.");
    error.statusCode = 404;
    throw error;
  }
  assertProjectDetailEditor(project, user);
  await assertOfferEditable(connection, projectId);
};

const list = async ({ id_proyek }) => {
  const projectId = normalizeProjectId(id_proyek);
  const [rows] = await pool.execute(
    `SELECT id, id_proyek, keterangan, urutan, created_at, updated_at
     FROM ${table}
     WHERE id_proyek = ?
     ORDER BY urutan, id`,
    [projectId],
  );
  return rows;
};

const create = async ({ id_proyek, keterangan, user }) => {
  const projectId = normalizeProjectId(id_proyek);
  const note = normalizeNote(keterangan);
  return withTransaction(async (connection) => {
    await lockProjectForEdit(connection, projectId, user);
    const [orderRows] = await connection.execute(
      `SELECT COALESCE(MAX(urutan), -1) + 1 AS next_order
       FROM ${table}
       WHERE id_proyek = ?`,
      [projectId],
    );
    const order = orderRows[0].next_order;
    const userId = user?.id_karyawan ?? null;
    const [result] = await connection.execute(
      `INSERT INTO ${table}
       (id_proyek, keterangan, urutan, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?)`,
      [projectId, note, order, userId, userId],
    );
    return { id: result.insertId, id_proyek: projectId, keterangan: note, urutan: order };
  });
};

const update = async ({ id, id_proyek, keterangan, user }) => {
  const noteId = Number(id);
  if (!Number.isInteger(noteId) || noteId <= 0) {
    const error = new Error("ID catatan tidak valid.");
    error.statusCode = 400;
    throw error;
  }
  const projectId = normalizeProjectId(id_proyek);
  const note = normalizeNote(keterangan);
  return withTransaction(async (connection) => {
    await lockProjectForEdit(connection, projectId, user);
    const [result] = await connection.execute(
      `UPDATE ${table}
       SET keterangan = ?, updated_by = ?
       WHERE id = ? AND id_proyek = ?`,
      [note, user?.id_karyawan ?? null, noteId, projectId],
    );
    if (!result.affectedRows) {
      const [notes] = await connection.execute(
        `SELECT id FROM ${table} WHERE id = ? AND id_proyek = ?`,
        [noteId, projectId],
      );
      if (!notes.length) {
        const error = new Error("Catatan klien tidak ditemukan.");
        error.statusCode = 404;
        throw error;
      }
    }
    return { id: noteId, id_proyek: projectId, keterangan: note };
  });
};

const destroy = async ({ id, id_proyek, user }) => {
  const noteId = Number(id);
  if (!Number.isInteger(noteId) || noteId <= 0) {
    const error = new Error("ID catatan tidak valid.");
    error.statusCode = 400;
    throw error;
  }
  const projectId = normalizeProjectId(id_proyek);
  return withTransaction(async (connection) => {
    await lockProjectForEdit(connection, projectId, user);
    const [result] = await connection.execute(
      `DELETE FROM ${table} WHERE id = ? AND id_proyek = ?`,
      [noteId, projectId],
    );
    if (!result.affectedRows) {
      const error = new Error("Catatan klien tidak ditemukan.");
      error.statusCode = 404;
      throw error;
    }
    return { id: noteId, id_proyek: projectId };
  });
};

module.exports = { list, create, update, destroy };
