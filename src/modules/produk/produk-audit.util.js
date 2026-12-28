export const PRODUCT_AUDIT_FIELDS = [
  "id_kategori",
  "id_kustom",
  "nama",
  "id_merek",
  "tipe",
  "stok",
  "satuan",
  "hargamodal",
  "hargajual",
  "hargabatas",
  "main_vendor",
  "tanggal",
  "keterangan",
  "aktif",
];

import {
  AUDIT_OPERATIONS,
  buildAuditEntry,
  normalizeAuditValue,
} from "../../utils/audit.util.js";

export { normalizeAuditValue };

export const buildProductAuditEntries = ({
  id_produk,
  action,
  before = {},
  after = {},
  changed_by,
  changed_at,
}) => {
  return buildAuditEntry({
    operationName:
      action === "delete"
        ? AUDIT_OPERATIONS.PRODUCT_DELETE
        : AUDIT_OPERATIONS.PRODUCT_UPDATE,
    entityId: id_produk,
    tableName: "produk",
    action,
    before,
    after,
    fields: PRODUCT_AUDIT_FIELDS,
    changedBy: changed_by,
    changedAt: changed_at,
  });
};
