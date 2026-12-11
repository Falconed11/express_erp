const MAX_RATE = 9999999999999.99;

const invalidInput = (message) =>
  Object.assign(new Error(message), { statusCode: 400 });

const parseRate = (value) => {
  if (value === null || value === undefined || String(value).trim() === "") {
    throw invalidInput("Upah per jam wajib diisi.");
  }
  const rate = Number(value);
  if (!Number.isFinite(rate) || rate < 0 || rate > MAX_RATE) {
    throw invalidInput("Upah per jam harus berupa angka yang valid.");
  }
  return Math.round(rate * 100) / 100;
};

const normalizeType = (payload, requireAll = false) => {
  const values = {};
  if (payload.nama !== undefined || requireAll) {
    const nama = String(payload.nama ?? "").trim();
    if (!nama || nama.length > 100) {
      throw invalidInput("Nama jenis lembur wajib diisi (maksimal 100 karakter).");
    }
    values.nama = nama;
  }
  if (payload.upah_per_jam !== undefined || requireAll) {
    values.upah_per_jam = parseRate(payload.upah_per_jam);
  }
  if (payload.keterangan !== undefined) {
    const keterangan = String(payload.keterangan ?? "").trim();
    if (keterangan.length > 200) {
      throw invalidInput("Keterangan maksimal 200 karakter.");
    }
    values.keterangan = keterangan;
  }
  if (payload.aktif !== undefined) values.aktif = Boolean(Number(payload.aktif));
  return values;
};

export const createJenisLemburService = (model) => ({
  getAll(filters) {
    return model.getAll(filters);
  },

  getById(id) {
    return model.getById(id);
  },

  async create(payload) {
    return model.create({
      ...normalizeType(payload, true),
      created_by: payload.created_by ?? null,
      updated_by: payload.updated_by ?? null,
    });
  },

  async patch(id, payload) {
    return model.patch(id, {
      ...normalizeType(payload),
      ...(payload.updated_by !== undefined
        ? { updated_by: payload.updated_by }
        : {}),
    });
  },

  async destroy(id) {
    if (await model.isInUse(id)) {
      throw Object.assign(
        new Error("Jenis lembur sudah digunakan dan tidak dapat dihapus."),
        { statusCode: 409 },
      );
    }
    const result = await model.destroy(id);
    if (result.affectedRows === 0) {
      throw Object.assign(new Error("Jenis lembur tidak ditemukan."), {
        statusCode: 404,
      });
    }
    return result;
  },
});
