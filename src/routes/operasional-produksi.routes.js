import { Router } from "express";
import repository from "../repositories/operasional-produksi.repository.js";

const router = Router();

const PAGINATION_QUERY_KEYS = [
  "limit",
  "offset",
  "startDate",
  "endDate",
  "jenis",
  "groupBy",
  "id_proyek_filter",
];

const isDateOnly = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
};

const parseCompanyPageQuery = (query) => {
  const hasPageQuery = PAGINATION_QUERY_KEYS.some(
    (key) => query[key] !== undefined,
  );
  if (!hasPageQuery) return { isPaginated: false };

  const limit = Number(query.limit);
  const offset = Number(query.offset);
  if (
    typeof query.limit !== "string" ||
    typeof query.offset !== "string" ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    !Number.isSafeInteger(offset) ||
    offset < 0
  ) {
    return {
      error: "limit (1-100) dan offset (bilangan bulat non-negatif) wajib diisi",
    };
  }

  if (
    (query.startDate !== undefined && !isDateOnly(query.startDate)) ||
    (query.endDate !== undefined && !isDateOnly(query.endDate))
  ) {
    return { error: "Format periode harus YYYY-MM-DD" };
  }
  if (query.startDate && query.endDate && query.startDate > query.endDate) {
    return { error: "Mulai periode tidak boleh setelah akhir periode" };
  }
  if (
    query.jenis !== undefined &&
    query.jenis !== "" &&
    query.jenis !== "Stok" &&
    query.jenis !== "Non-Stok"
  ) {
    return { error: "Jenis harus Stok atau Non-Stok" };
  }
  if (
    query.groupBy !== undefined &&
    query.groupBy !== "none" &&
    query.groupBy !== "project"
  ) {
    return { error: "Pengelompokan harus none atau project" };
  }
  const idProyekFilter =
    query.id_proyek_filter === undefined || query.id_proyek_filter === ""
      ? undefined
      : Number(query.id_proyek_filter);
  if (
    query.id_proyek_filter !== undefined &&
    query.id_proyek_filter !== "" &&
    (typeof query.id_proyek_filter !== "string" ||
      !Number.isSafeInteger(idProyekFilter) ||
      idProyekFilter < 1)
  ) {
    return { error: "Proyek tidak valid" };
  }

  return {
    isPaginated: true,
    filters: {
      limit,
      offset,
      startDate: query.startDate,
      endDate: query.endDate
        ? `${query.endDate} 23:59:59.999`
        : undefined,
      jenis: query.jenis || undefined,
      groupBy: query.groupBy || "none",
      idProyekFilter,
    },
  };
};

router.get("/total", async (req, res, next) => {
  try {
    if (!req.query.id_proyek)
      return res.status(400).json({ message: "id_proyek wajib diisi" });
    res.json(await repository.total(req.query.id_proyek));
  } catch (error) {
    next(error);
  }
});

router.get("/", async (req, res, next) => {
  try {
    if (req.query.id_proyek) {
      return res.json(await repository.list(req.query.id_proyek));
    }

    const companyId = req.user?.id_perusahaan;
    if (!companyId)
      return res
        .status(403)
        .json({ message: "Perusahaan pengguna tidak ditemukan" });

    const pageQuery = parseCompanyPageQuery(req.query);
    if (pageQuery.error) {
      return res.status(400).json({ message: pageQuery.error });
    }
    if (pageQuery.isPaginated) {
      return res.json(
        await repository.listForCompanyPage(companyId, pageQuery.filters),
      );
    }

    res.json(await repository.listForCompany(companyId));
  } catch (error) {
    next(error);
  }
});

export default router;
