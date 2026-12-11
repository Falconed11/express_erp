const sortableDateFields = new Set(["tanggal", "tanggal_penawaran"]);

const parseStrictDateSort = (value) => {
  if (value == null || value === "") return false;

  const normalized = String(value).toLowerCase();
  if (normalized === "1" || normalized === "true") return true;
  if (normalized === "0" || normalized === "false") return false;
  throw new Error("Parameter strict_date_sort tidak valid.");
};

const buildProjectOrderClause = (sort, strictDateSort = false) => {
  if (sort && !sortableDateFields.has(sort)) {
    throw new Error("Kolom urut tidak valid.");
  }
  if (strictDateSort && !sort) {
    throw new Error("Kolom urut wajib diisi untuk strict_date_sort.");
  }

  const dateOrder = sort
    ? [
        `p.${sort} desc`,
        `p.${sort === "tanggal" ? "tanggal_penawaran" : "tanggal"} desc`,
        "i.nama",
        "p.id",
      ].join(", ")
    : "";

  if (strictDateSort) return `ORDER BY ${dateOrder}`;

  const projectPriority =
    "CASE WHEN p.versi <=0 and jumlahbarangkeluar>0 THEN 1 ELSE 2 END";
  return `ORDER BY ${projectPriority}${dateOrder ? `, ${dateOrder}` : ""}`;
};

module.exports = { buildProjectOrderClause, parseStrictDateSort };
