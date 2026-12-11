import db from "../../config/knex.js";

const durationExpression =
  "TIMESTAMPDIFF(SECOND, ??, ??) / 3600";
const wageExpression =
  "CEIL(TIMESTAMPDIFF(SECOND, ??, ??) / 3600) * ??";

const applyFilters = (query, filters) => {
  const { from, to, idKaryawan, idProyek, idJenisLembur, search } = filters;
  if (from) query.where("overtime.start_at", ">=", `${from} 00:00:00`);
  if (to) {
    query.whereRaw("?? < DATE_ADD(?, INTERVAL 1 DAY)", [
      "overtime.start_at",
      `${to} 00:00:00`,
    ]);
  }
  if (idKaryawan !== null) {
    if (idKaryawan.length === 0) query.whereRaw("1 = 0");
    else query.whereIn("overtime.id_karyawan", idKaryawan);
  }
  if (idProyek) query.where("overtime.id_proyek", idProyek);
  if (idJenisLembur) query.where("overtime.id_jenis_lembur", idJenisLembur);
  if (search) {
    const pattern = `%${search}%`;
    query.where((builder) =>
      builder
        .where("employee.nama", "like", pattern)
        .orWhere("project.nama", "like", pattern)
        .orWhere("overtime.keterangan", "like", pattern)
        .orWhere("overtime_type.nama", "like", pattern),
    );
  }
  return query;
};

const baseQuery = (database) =>
  database("lembur as overtime")
    .join("karyawan as employee", "employee.id", "overtime.id_karyawan")
    .leftJoin("proyek as project", "project.id", "overtime.id_proyek")
    .join(
      "jenis_lembur as overtime_type",
      "overtime_type.id",
      "overtime.id_jenis_lembur",
    )
    .leftJoin("karyawan as creator", "creator.id", "overtime.created_by")
    .leftJoin("karyawan as updater", "updater.id", "overtime.updated_by")
    .where("overtime.aktif", true);

export const createLemburModel = (database = db) => ({
  async list(filters) {
    const query = () => applyFilters(baseQuery(database), filters);
    const [rows, countRow, summary] = await Promise.all([
      query()
        .select(
          "overtime.id",
          "overtime.id_karyawan",
          "employee.nama as nama_karyawan",
          "overtime.id_proyek",
          "project.nama as nama_proyek",
          "overtime.id_jenis_lembur",
          "overtime_type.nama as jenis_lembur",
          database.raw(
            "DATE_FORMAT(??, '%Y-%m-%dT%H:%i') as start_at",
            ["overtime.start_at"],
          ),
          database.raw(
            "DATE_FORMAT(??, '%Y-%m-%dT%H:%i') as end_at",
            ["overtime.end_at"],
          ),
          "overtime.upah_per_jam",
          database.raw(
            `${durationExpression} as total_hours`,
            ["overtime.start_at", "overtime.end_at"],
          ),
          database.raw(
            `ROUND(${wageExpression}, 2) as total_wages`,
            [
              "overtime.start_at",
              "overtime.end_at",
              "overtime.upah_per_jam",
            ],
          ),
          "overtime.keterangan",
          "overtime.created_at",
          "overtime.created_by",
          "creator.nama as created_by_name",
          "overtime.updated_at",
          "overtime.updated_by",
          "updater.nama as updated_by_name",
        )
        .orderBy("overtime.start_at", "desc")
        .orderBy("overtime.id", "desc")
        .limit(filters.limit)
        .offset(filters.offset),
      query().count({ total: "overtime.id" }).first(),
      query()
        .select(
          database.raw(
            `COALESCE(SUM(${durationExpression}), 0) as total_hours`,
            ["overtime.start_at", "overtime.end_at"],
          ),
          database.raw(
            `COALESCE(SUM(ROUND(${wageExpression}, 2)), 0) as total_wages`,
            [
              "overtime.start_at",
              "overtime.end_at",
              "overtime.upah_per_jam",
            ],
          ),
        )
        .first(),
    ]);

    return {
      items: rows,
      total: Number(countRow?.total ?? 0),
      summary: {
        total_hours: Number(summary?.total_hours ?? 0),
        total_wages: Number(summary?.total_wages ?? 0),
      },
    };
  },

  async getById(id) {
    return baseQuery(database)
      .select("overtime.*")
      .where("overtime.id", id)
      .first();
  },

  async getActiveType(id) {
    return database("jenis_lembur")
      .select("id", "upah_per_jam")
      .where({ id, aktif: true })
      .first();
  },

  async getTypeById(id) {
    return database("jenis_lembur")
      .select("id", "upah_per_jam", "aktif")
      .where({ id })
      .first();
  },

  async employeeExists(id) {
    return Boolean(await database("karyawan").select("id").where({ id }).first());
  },

  async projectExists(id) {
    return Boolean(await database("proyek").select("id").where({ id }).first());
  },

  async create(data) {
    const [id] = await database("lembur").insert(data);
    return baseQuery(database)
      .select("overtime.*")
      .where("overtime.id", id)
      .first();
  },

  async update(id, data) {
    const affectedRows = await database("lembur")
      .where({ id, aktif: true })
      .update(data);
    return affectedRows
      ? baseQuery(database)
          .select("overtime.*")
          .where("overtime.id", id)
          .first()
      : null;
  },

  async destroy(id) {
    return database("lembur").where({ id, aktif: true }).del();
  },
});

export default createLemburModel();
