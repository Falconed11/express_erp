const MANAGER_ROLES = new Set(["admin", "super", "owner"]);
const MAX_RATE = 9999999999999.99;

const httpError = (message, statusCode = 400) =>
  Object.assign(new Error(message), { statusCode });

const parsePositiveId = (value, label) => {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw httpError(`${label} tidak valid.`);
  }
  return id;
};

const parseOptionalId = (value, label) => {
  if (value === null || value === undefined || value === "") return null;
  return parsePositiveId(value, label);
};

const parseOptionalIdList = (value, label) => {
  if (value === null || value === undefined || value === "") return null;
  if (value === "__none__") return [];
  return [
    ...new Set(
      String(value)
        .split(",")
        .map((id) => parsePositiveId(id.trim(), label)),
    ),
  ];
};

const parseRate = (value) => {
  if (value === null || value === undefined || String(value).trim() === "") {
    throw httpError("Upah per jam wajib diisi.");
  }
  const rate = Number(value);
  if (!Number.isFinite(rate) || rate < 0 || rate > MAX_RATE) {
    throw httpError("Upah per jam harus berupa angka yang valid.");
  }
  return Math.round(rate * 100) / 100;
};

const parseLocalDateTime = (value, label) => {
  if (typeof value !== "string") {
    throw httpError(`${label} wajib diisi dengan tanggal dan waktu yang valid.`);
  }
  const match = value.match(
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/,
  );
  if (!match) {
    throw httpError(`${label} wajib berformat tanggal dan waktu yang valid.`);
  }
  const [, yearText, monthText, dayText, hourText, minuteText, secondText] =
    match;
  const components = [
    Number(yearText),
    Number(monthText) - 1,
    Number(dayText),
    Number(hourText),
    Number(minuteText),
    Number(secondText ?? 0),
  ];
  const date = new Date(Date.UTC(...components));
  if (
    components[0] < 1000 ||
    date.getUTCFullYear() !== components[0] ||
    date.getUTCMonth() !== components[1] ||
    date.getUTCDate() !== components[2] ||
    components[3] > 23 ||
    components[4] > 59 ||
    components[5] > 59
  ) {
    throw httpError(`${label} tidak valid.`);
  }
  return `${yearText}-${monthText}-${dayText} ${hourText}:${minuteText}:${secondText ?? "00"}`;
};

const parseDate = (value, label) => {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    Number(value.slice(0, 4)) < 1000
  ) {
    throw httpError(`${label} harus berupa tanggal YYYY-MM-DD yang valid.`);
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw httpError(`${label} harus berupa tanggal YYYY-MM-DD yang valid.`);
  }
  return value;
};

const parsePageValue = (value, fallback, min, max, label) => {
  const parsed = Number(value ?? fallback);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw httpError(`${label} tidak valid.`);
  }
  return parsed;
};

const getAuditId = (user) => {
  const id = Number(user?.id_karyawan);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

const assertManager = (user) => {
  if (!MANAGER_ROLES.has(user?.peran)) {
    throw httpError("Anda tidak memiliki akses untuk mengelola lembur.", 403);
  }
};

export const validateLemburInput = (payload) => {
  const idKaryawan = parsePositiveId(payload.id_karyawan, "Karyawan");
  const idProyek = parseOptionalId(payload.id_proyek, "Proyek");
  const idJenisLembur = parsePositiveId(
    payload.id_jenis_lembur,
    "Jenis lembur",
  );
  const startAt = parseLocalDateTime(payload.start_at, "Waktu mulai");
  const endAt = parseLocalDateTime(payload.end_at, "Waktu selesai");
  if (startAt >= endAt) {
    throw httpError("Waktu selesai harus setelah waktu mulai.");
  }
  const keterangan = String(payload.keterangan ?? "").trim();
  if (keterangan.length > 500) {
    throw httpError("Deskripsi lembur maksimal 500 karakter.");
  }
  return {
    id_karyawan: idKaryawan,
    id_proyek: idProyek,
    id_jenis_lembur: idJenisLembur,
    start_at: startAt,
    end_at: endAt,
    upah_per_jam: parseRate(payload.upah_per_jam),
    keterangan,
  };
};

export const createLemburService = (model) => ({
  async list({ user, from, to, id_karyawan, id_proyek, id_jenis_lembur, search, limit, offset }) {
    assertManager(user);
    const startDate = from ? parseDate(from, "Tanggal awal") : null;
    const endDate = to ? parseDate(to, "Tanggal akhir") : null;
    if (startDate && endDate && startDate > endDate) {
      throw httpError("Tanggal awal tidak boleh melewati tanggal akhir.");
    }
    const query = {
      from: startDate,
      to: endDate,
      idKaryawan: parseOptionalIdList(id_karyawan, "Karyawan"),
      idProyek: parseOptionalId(id_proyek, "Proyek"),
      idJenisLembur: parseOptionalId(id_jenis_lembur, "Jenis lembur"),
      search: String(search ?? "").trim(),
      limit: parsePageValue(limit, 25, 1, 100, "Batas data"),
      offset: parsePageValue(offset, 0, 0, 10000000, "Posisi data"),
    };
    if (query.search.length > 100) {
      throw httpError("Pencarian maksimal 100 karakter.");
    }
    return model.list(query);
  },

  async create(payload, user) {
    assertManager(user);
    const idJenisLembur = parsePositiveId(
      payload.id_jenis_lembur,
      "Jenis lembur",
    );
    const type = await model.getActiveType(idJenisLembur);
    if (!type) throw httpError("Jenis lembur tidak ditemukan atau tidak aktif.");
    const data = validateLemburInput({
      ...payload,
      upah_per_jam:
        payload.upah_per_jam === undefined ||
        payload.upah_per_jam === null ||
        payload.upah_per_jam === ""
          ? type.upah_per_jam
          : payload.upah_per_jam,
    });
    if (!(await model.employeeExists(data.id_karyawan))) {
      throw httpError("Karyawan tidak ditemukan.");
    }
    if (data.id_proyek && !(await model.projectExists(data.id_proyek))) {
      throw httpError("Proyek tidak ditemukan.");
    }
    const auditId = getAuditId(user);
    return model.create({
      ...data,
      created_by: auditId,
      updated_by: auditId,
    });
  },

  async update(idValue, payload, user) {
    assertManager(user);
    const id = parsePositiveId(idValue, "Lembur");
    const existing = await model.getById(id);
    if (!existing) throw httpError("Data lembur tidak ditemukan.", 404);
    const idJenisLembur = parsePositiveId(
      payload.id_jenis_lembur,
      "Jenis lembur",
    );
    const type = await model.getTypeById(idJenisLembur);
    if (!type) throw httpError("Jenis lembur tidak ditemukan.");
    if (
      !type.aktif &&
      Number(existing.id_jenis_lembur) !== idJenisLembur
    ) {
      throw httpError("Jenis lembur tidak ditemukan atau tidak aktif.");
    }
    const data = validateLemburInput({
      ...payload,
      upah_per_jam:
        payload.upah_per_jam === undefined ||
        payload.upah_per_jam === null ||
        payload.upah_per_jam === ""
          ? Number(existing.id_jenis_lembur) === idJenisLembur
            ? existing.upah_per_jam
            : type.upah_per_jam
          : payload.upah_per_jam,
    });
    if (!(await model.employeeExists(data.id_karyawan))) {
      throw httpError("Karyawan tidak ditemukan.");
    }
    if (data.id_proyek && !(await model.projectExists(data.id_proyek))) {
      throw httpError("Proyek tidak ditemukan.");
    }
    const row = await model.update(id, {
      ...data,
      updated_by: getAuditId(user),
    });
    if (!row) throw httpError("Data lembur tidak ditemukan.", 404);
    return row;
  },

  async remove(idValue, user) {
    assertManager(user);
    const id = parsePositiveId(idValue, "Lembur");
    const deleted = await model.destroy(id);
    if (!deleted) throw httpError("Data lembur tidak ditemukan.", 404);
    return { id };
  },
});
