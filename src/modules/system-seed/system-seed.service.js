import db from "../../config/knex.js";

const SYSTEM_KEYS = {
  OPERASIONAL_KANTOR: "OPERASIONAL_KANTOR",
  HPP: "HPP",
  PENDAPATAN: "PENDAPATAN",
  PEMBELIAN: "PEMBELIAN",
  TRANSFER_SALDO: "TRANSFER_SALDO",
  PRODUK_HARGA_DEFAULT: "PRODUK_HARGA_DEFAULT",
  AKTIVITAS_SALES_TYPES: "AKTIVITAS_SALES_TYPES",
  NERACA: "NERACA",
  LAPORAN_PERUBAHAN_MODAL: "LAPORAN_PERUBAHAN_MODAL",
};

const seedDefinitions = [
  { key: SYSTEM_KEYS.OPERASIONAL_KANTOR, label: "Operasional Kantor" },
  { key: SYSTEM_KEYS.HPP, label: "HPP" },
  { key: SYSTEM_KEYS.PENDAPATAN, label: "Pendapatan" },
  { key: SYSTEM_KEYS.PEMBELIAN, label: "Pembelian" },
  { key: SYSTEM_KEYS.TRANSFER_SALDO, label: "Transfer Saldo" },
  { key: SYSTEM_KEYS.PRODUK_HARGA_DEFAULT, label: "Default Harga Produk" },
  { key: SYSTEM_KEYS.AKTIVITAS_SALES_TYPES, label: "Aktivitas Sales" },
  { key: SYSTEM_KEYS.NERACA, label: "Neraca" },
  {
    key: SYSTEM_KEYS.LAPORAN_PERUBAHAN_MODAL,
    label: "Perubahan Modal",
  },
];

const AKTIVITAS_SALES_TABLE = "jenis_aktivitas_sales";
const DEFAULT_AKTIVITAS_TYPES = ["Kunjungan", "Presentasi"];

const getAktivitasSalesType = (trx, name) =>
  trx(AKTIVITAS_SALES_TABLE)
    .whereRaw("LOWER(nama) = LOWER(?)", [name])
    .first();

/**
 * Upserts a record by table & name, ensuring all desired payload values match DB state.
 */
const syncByName = async (
  trx,
  table,
  name,
  values,
  matchValues = {},
  legacyNames = [],
) => {
  const queryCondition = { nama: name, ...matchValues };
  let row = await trx(table).where(queryCondition).first();

  if (!row) {
    for (const legacyName of legacyNames) {
      row = await trx(table)
        .where({ nama: legacyName, ...matchValues })
        .first();
      if (row) break;
    }
  }

  if (!row) {
    const [insertedId] = await trx(table).insert({ nama: name, ...values });
    row = await trx(table).where({ id: insertedId }).first();
  } else {
    // Collect fields that need updates if existing record has wrong values
    const updates = {};
    if (row.nama !== name) updates.nama = name;
    for (const [key, val] of Object.entries(values)) {
      if (val !== undefined && row[key] !== val) {
        updates[key] = val;
      }
    }

    if (Object.keys(updates).length > 0) {
      await trx(table).where({ id: row.id }).update(updates);
      row = { ...row, ...updates };
    }
  }

  return row;
};

const hasCoaReferences = async (trx, id) => {
  const references = [
    ["coa_filter_map", "id_coa"],
    ["coa_role_visibility", "id_coa"],
    ["laporan_relation", "id_coa"],
    ["metodepembayaran", "id_coa"],
    ["transaksi", "id_coa"],
  ];

  for (const [table, column] of references) {
    if (await trx(table).where({ [column]: id }).first()) return true;
  }
  return false;
};

const hasCoaSubtypeReferences = async (trx, id) => {
  const references = [
    ["coa_filter_map", "id_coa_subtype"],
    ["laporan_relation", "id_coa_subtype"],
  ];

  for (const [table, column] of references) {
    if (await trx(table).where({ [column]: id }).first()) return true;
  }
  return false;
};

const retireUnusedLegacyProductLoanAccount = async (
  trx,
  name,
  idCoaType,
) => {
  const subtype = await trx("coa_subtype")
    .where({
      nama: name,
      id_coa_type: idCoaType,
      keterangan: "System default",
    })
    .first();
  if (!subtype) return;

  const account = await trx("coa")
    .where({
      nama: name,
      id_coa_subtype: subtype.id,
      id_perusahaan: null,
      keterangan: "System default",
    })
    .first();
  if (!account || (await hasCoaReferences(trx, account.id))) return;

  await trx("coa").where({ id: account.id }).update({ aktif: false });

  const otherAccounts = await trx("coa")
    .where({ id_coa_subtype: subtype.id })
    .whereNot({ id: account.id })
    .first();
  if (!otherAccounts && !(await hasCoaSubtypeReferences(trx, subtype.id))) {
    await trx("coa_subtype")
      .where({ id: subtype.id })
      .update({ aktif: false });
  }
};

const deactivateUnusedProductLoanSubtype = async (
  trx,
  name,
  idCoaType,
) => {
  const subtype = await trx("coa_subtype")
    .where({
      nama: name,
      id_coa_type: idCoaType,
      keterangan: "System default",
    })
    .first();
  if (!subtype) return;

  const accounts = await trx("coa")
    .where({ id_coa_subtype: subtype.id, aktif: true })
    .first();
  if (accounts || (await hasCoaSubtypeReferences(trx, subtype.id))) return;

  await trx("coa_subtype")
    .where({ id: subtype.id })
    .update({ aktif: false });
};

const moveProductLoanSubtypeReferences = async (
  trx,
  legacyNames,
  oldTypeId,
  newTypeId,
  newSubtypeId,
) => {
  for (const name of legacyNames) {
    const subtype = await trx("coa_subtype")
      .where({ nama: name, id_coa_type: oldTypeId })
      .first();
    if (!subtype || subtype.id === newSubtypeId) continue;

    for (const table of ["laporan_relation", "coa_filter_map"]) {
      await trx(table)
        .where({
          id_coa_subtype: subtype.id,
          id_coa_type: oldTypeId,
        })
        .update({
          id_coa_subtype: newSubtypeId,
          id_coa_type: newTypeId,
        });
      await trx(table)
        .where({ id_coa_subtype: subtype.id })
        .update({ id_coa_subtype: newSubtypeId });
    }
  }
};

/**
 * Ensures expression exists and strictly aligns with desired values (filter_type, id_filter, etc).
 */
const syncExpression = async (trx, values) => {
  let row = await trx("jurnal_expression").where({ nama: values.nama }).first();

  if (!row && values.nama === "Metode Bayar") {
    row = await trx("jurnal_expression").where({ nama: "Kas" }).first();
  }

  const payload = {
    ...values,
    aktif: true,
    keterangan: "System default",
  };

  if (!row) {
    const [insertedId] = await trx("jurnal_expression").insert(payload);
    row = await trx("jurnal_expression").where({ id: insertedId }).first();
  } else {
    const updates = {};
    for (const [key, val] of Object.entries(payload)) {
      if (val !== undefined && row[key] !== val) {
        updates[key] = val;
      }
    }

    if (Object.keys(updates).length > 0) {
      await trx("jurnal_expression").where({ id: row.id }).update(updates);
      row = { ...row, ...updates };
    }
  }

  return row;
};

const syncLaporanRelation = async (trx, idParent, mapping) => {
  const mappingFields = [
    "id_coa_filter",
    "id_coa_type",
    "id_coa_subtype",
    "id_coa",
  ];
  const mappingValues = Object.fromEntries(
    mappingFields.map((field) => [field, mapping[field] ?? null]),
  );
  const matchField = Object.keys(mapping).find((field) =>
    mappingFields.includes(field),
  );
  const matchValues = {
    id_parent: idParent,
    id_child: null,
    [matchField]: mapping[matchField],
  };
  let row = await trx("laporan_relation").where(matchValues).first();
  const payload = {
    ...mappingValues,
    modifier: 1,
    aktif: true,
    keterangan: "System default",
  };

  if (!row) {
    const [insertedId] = await trx("laporan_relation").insert({
      id_parent: idParent,
      id_child: null,
      ...payload,
    });
    row = await trx("laporan_relation").where({ id: insertedId }).first();
  } else {
    const updates = {};
    for (const [key, value] of Object.entries(payload)) {
      if (row[key] !== value) updates[key] = value;
    }
    if (Object.keys(updates).length > 0) {
      await trx("laporan_relation").where({ id: row.id }).update(updates);
      row = { ...row, ...updates };
    }
  }

  return row;
};

/**
 * Maps form to expression and fixes input_type / sort_order / active state if wrong.
 */
const syncFormExpression = async (
  trx,
  idJurnalForm,
  idJurnalExpression,
  inputType,
  sortOrder,
) => {
  const row = await trx("jurnal_form_expression")
    .where({ id_jurnal_form: idJurnalForm, input_type: inputType })
    .first();

  const payload = {
    id_jurnal_form: idJurnalForm,
    id_jurnal_expression: idJurnalExpression,
    input_type: inputType,
    sort_order: sortOrder,
    aktif: true,
    keterangan: "System default",
  };

  if (row) {
    const updates = {};
    if (row.id_jurnal_expression !== idJurnalExpression)
      updates.id_jurnal_expression = idJurnalExpression;
    if (row.sort_order !== sortOrder) updates.sort_order = sortOrder;
    if (!row.aktif) updates.aktif = true;

    if (Object.keys(updates).length > 0) {
      await trx("jurnal_form_expression").where({ id: row.id }).update(updates);
    }
    return { ...row, ...updates };
  }

  const [insertedId] = await trx("jurnal_form_expression").insert(payload);
  return trx("jurnal_form_expression").where({ id: insertedId }).first();
};

const syncReportNode = (trx, name, tipeLaporan) =>
  syncByName(
    trx,
    "laporan",
    name,
    {
      tipe_laporan: tipeLaporan,
      aktif: true,
      keterangan: "System default",
    },
  );

const syncReportChildRelation = async (trx, parentId, childId) => {
  let relation = await trx("laporan_relation")
    .where({ id_parent: parentId, id_child: childId })
    .first();

  const payload = {
    id_parent: parentId,
    id_child: childId,
    modifier: 1,
    aktif: true,
    keterangan: "System default",
  };

  if (!relation) {
    const [insertedId] = await trx("laporan_relation").insert(payload);
    relation = await trx("laporan_relation").where({ id: insertedId }).first();
  } else {
    const updates = {};
    for (const [field, value] of Object.entries(payload)) {
      if (relation[field] !== value) updates[field] = value;
    }
    if (Object.keys(updates).length > 0) {
      await trx("laporan_relation").where({ id: relation.id }).update(updates);
      relation = { ...relation, ...updates };
    }
  }

  return relation;
};

const syncReportTypeRelation = async (trx, parentId, coaTypeId) => {
  if (!coaTypeId) return null;

  let relation = await trx("laporan_relation")
    .where({
      id_parent: parentId,
      id_child: null,
      id_coa_type: coaTypeId,
    })
    .first();

  const payload = {
    id_parent: parentId,
    id_child: null,
    id_coa_filter: null,
    id_coa_type: coaTypeId,
    id_coa_subtype: null,
    id_coa: null,
    modifier: 1,
    aktif: true,
    keterangan: "System default",
  };

  if (!relation) {
    const [insertedId] = await trx("laporan_relation").insert(payload);
    relation = await trx("laporan_relation").where({ id: insertedId }).first();
  } else {
    const updates = {};
    for (const [field, value] of Object.entries(payload)) {
      if (relation[field] !== value) updates[field] = value;
    }
    if (Object.keys(updates).length > 0) {
      await trx("laporan_relation").where({ id: relation.id }).update(updates);
      relation = { ...relation, ...updates };
    }
  }

  return relation;
};

const syncReportCoaRelation = async (trx, parentId, coaId) => {
  if (!coaId) return null;

  let relation = await trx("laporan_relation")
    .where({
      id_parent: parentId,
      id_child: null,
      id_coa: coaId,
    })
    .first();

  const payload = {
    id_parent: parentId,
    id_child: null,
    id_coa_filter: null,
    id_coa_type: null,
    id_coa_subtype: null,
    id_coa: coaId,
    modifier: 1,
    aktif: true,
    keterangan: "System default",
  };

  if (!relation) {
    const [insertedId] = await trx("laporan_relation").insert(payload);
    relation = await trx("laporan_relation").where({ id: insertedId }).first();
  } else {
    const updates = {};
    for (const [field, value] of Object.entries(payload)) {
      if (relation[field] !== value) updates[field] = value;
    }
    if (Object.keys(updates).length > 0) {
      await trx("laporan_relation").where({ id: relation.id }).update(updates);
      relation = { ...relation, ...updates };
    }
  }

  return relation;
};

/* ==========================================================================
   SEED GENERATORS (WITH AUTO-FIXING)
   ========================================================================== */

const ensureReportTemplates = async (trx) => {
  const neraca = await syncReportNode(trx, "Neraca", 1);
  const aktiva = await syncReportNode(trx, "Aktiva", 0);
  const pasiva = await syncReportNode(trx, "Pasiva", 0);

  await syncReportChildRelation(trx, neraca.id, aktiva.id);
  await syncReportChildRelation(trx, neraca.id, pasiva.id);

  const coaTypes = await trx("coa_type")
    .select("id", "nama")
    .whereIn("nama", [
      "Aktiva Lancar",
      "Kewajiban Lancar",
      "Ekuitas",
    ])
    .where({ aktif: true });
  const typeByName = new Map(coaTypes.map((type) => [type.nama, type.id]));

  await syncReportTypeRelation(trx, aktiva.id, typeByName.get("Aktiva Lancar"));
  await syncReportTypeRelation(
    trx,
    pasiva.id,
    typeByName.get("Kewajiban Lancar"),
  );
  await syncReportTypeRelation(trx, pasiva.id, typeByName.get("Ekuitas"));

  const rugiLaba = await trx("laporan")
    .where({ nama: "Rugi Laba", aktif: true })
    .first();
  if (rugiLaba) {
    await syncReportChildRelation(trx, pasiva.id, rugiLaba.id);
  }

  const perubahanModal = await syncReportNode(trx, "Perubahan Modal", 1);
  const penambahanModal = await syncReportNode(trx, "Penambahan Modal", 0);
  const penguranganModal = await syncReportNode(trx, "Pengurangan Modal", 0);
  const subTotalModal = await syncReportNode(trx, "Sub Total Modal", 2);

  await syncReportChildRelation(trx, perubahanModal.id, penambahanModal.id);
  await syncReportChildRelation(trx, perubahanModal.id, penguranganModal.id);
  await syncReportChildRelation(trx, perubahanModal.id, subTotalModal.id);

  if (rugiLaba) {
    await syncReportChildRelation(trx, penambahanModal.id, rugiLaba.id);
  }

  const [modalCoa, priveCoa] = await Promise.all([
    trx("coa").where({ nama: "Modal", aktif: true }).first(),
    trx("coa").where({ nama: "Prive", aktif: true }).first(),
  ]);
  await syncReportCoaRelation(trx, penambahanModal.id, modalCoa?.id);
  await syncReportCoaRelation(trx, penguranganModal.id, priveCoa?.id);
};

const ensureMetodeBayar = async (trx) => {
  const aktivaLancar = await syncByName(trx, "coa_type", "Aktiva Lancar", {
    normal_balance: 1,
    aktif: true,
    keterangan: "System default",
  });
  const kewajibanLancar = await syncByName(
    trx,
    "coa_type",
    "Kewajiban Lancar",
    {
      normal_balance: 0,
      aktif: true,
      keterangan: "System default",
    },
  );

  const persediaanSubtype = await syncByName(
    trx,
    "coa_subtype",
    "Persediaan",
    {
      id_coa_type: aktivaLancar.id,
      aktif: true,
      keterangan: "System default",
    },
    { id_coa_type: aktivaLancar.id },
  );
  const hutangSubtype = await syncByName(
    trx,
    "coa_subtype",
    "Hutang",
    {
      id_coa_type: kewajibanLancar.id,
      aktif: true,
      keterangan: "System default",
    },
    { id_coa_type: kewajibanLancar.id },
  );
  const _persediaanCoa = await syncByName(trx, "coa", "Persediaan", {
    id_coa_subtype: persediaanSubtype.id,
    aktif: true,
    keterangan: "System default",
  });
  const hutangCoa = await syncByName(trx, "coa", "Hutang", {
    id_coa_subtype: hutangSubtype.id,
    aktif: true,
    keterangan: "System default",
  });

  const kasSubtype = await syncByName(
    trx,
    "coa_subtype",
    "Kas",
    {
      id_coa_type: aktivaLancar.id,
      aktif: true,
      keterangan: "System default",
    },
    { id_coa_type: aktivaLancar.id },
  );
  const bankSubtype = await syncByName(
    trx,
    "coa_subtype",
    "Bank",
    {
      id_coa_type: aktivaLancar.id,
      aktif: true,
      keterangan: "System default",
    },
    { id_coa_type: aktivaLancar.id },
  );
  const laporan = await syncByName(trx, "laporan", "Metode Bayar", {
    tipe_laporan: 0,
    aktif: true,
    keterangan: "System default",
  });

  await syncLaporanRelation(trx, laporan.id, {
    id_coa_subtype: bankSubtype.id,
  });
  await syncLaporanRelation(trx, laporan.id, {
    id_coa_subtype: kasSubtype.id,
  });
  await syncLaporanRelation(trx, laporan.id, { id_coa: hutangCoa.id });
  await ensureProductLoanAccounts(trx);
};

const ensureProductLoanAccounts = async (trx) => {
  const aktivaLancar = await syncByName(trx, "coa_type", "Aktiva Lancar", {
    normal_balance: 1,
    aktif: true,
    keterangan: "System default",
  });
  const kewajibanLancar = await syncByName(
    trx,
    "coa_type",
    "Kewajiban Lancar",
    {
      normal_balance: 0,
      aktif: true,
      keterangan: "System default",
    },
  );
  const pendapatanType = await syncByName(trx, "coa_type", "Pendapatan", {
    normal_balance: 0,
    aktif: true,
    keterangan: "System default",
  });
  const biayaOperasionalType = await syncByName(
    trx,
    "coa_type",
    "Biaya Operasional",
    {
      normal_balance: 0,
      aktif: true,
      keterangan: "System default",
    },
  );
  const pendapatanBiayaLainLainType = await syncByName(
    trx,
    "coa_type",
    "Pendapatan Biaya Lain-lain",
    {
      normal_balance: pendapatanType.normal_balance,
      aktif: true,
      keterangan: "System default",
    },
    {},
    ["Pendapatan Biaya Lain-la"],
  );
  const accounts = [
    { name: "Piutang Antarperusahaan", parent: aktivaLancar.id },
    { name: "Hutang Antarperusahaan", parent: kewajibanLancar.id },
    {
      name: "Keuntungan Selisih Pengembalian Pinjaman",
      subtype: "Pendapatan Lain-lain",
      parent: pendapatanBiayaLainLainType.id,
      oldType: pendapatanType.id,
      legacyNames: [
        "Untung Selisih Pinjaman",
        "Keuntungan Selisih Penge",
      ],
      legacySubtypeNames: [
        "Keuntungan Selisih Pengembalian Pinjaman",
        "Untung Selisih Pinjaman",
        "Keuntungan Selisih Penge",
      ],
    },
    {
      name: "Kerugian Selisih Pengembalian Pinjaman",
      subtype: "Biaya Lain-lain",
      parent: pendapatanBiayaLainLainType.id,
      oldType: biayaOperasionalType.id,
      legacyNames: [
        "Rugi Selisih Pinjaman",
        "Kerugian Selisih Pengemb",
      ],
      legacySubtypeNames: [
        "Kerugian Selisih Pengembalian Pinjaman",
        "Rugi Selisih Pinjaman",
        "Kerugian Selisih Pengemb",
      ],
    },
  ];

  for (const account of accounts) {
    const subtype = await syncByName(
      trx,
      "coa_subtype",
      account.subtype ?? account.name,
      {
        id_coa_type: account.parent,
        aktif: true,
        keterangan: "System default",
      },
      {},
      account.legacySubtypeNames,
    );
    account.subtypeId = subtype.id;
    await syncByName(
      trx,
      "coa",
      account.name,
      {
        id_coa_subtype: subtype.id,
        aktif: true,
        keterangan: "System default",
      },
      {},
      account.legacyNames,
    );
  }

  for (const account of accounts.filter((item) => item.legacySubtypeNames)) {
    await moveProductLoanSubtypeReferences(
      trx,
      account.legacySubtypeNames,
      account.oldType,
      account.parent,
      account.subtypeId,
    );
  }

  await retireUnusedLegacyProductLoanAccount(
    trx,
    "Keuntungan Selisih Penge",
    pendapatanType.id,
    pendapatanBiayaLainLainType.id,
  );
  await retireUnusedLegacyProductLoanAccount(
    trx,
    "Kerugian Selisih Pengemb",
    biayaOperasionalType.id,
    pendapatanBiayaLainLainType.id,
  );

  for (const name of [
    "Untung Selisih Pinjaman",
    "Keuntungan Selisih Penge",
    "Keuntungan Selisih Pengembalian Pinjaman",
  ]) {
    await deactivateUnusedProductLoanSubtype(trx, name, pendapatanType.id);
  }
  for (const name of [
    "Rugi Selisih Pinjaman",
    "Kerugian Selisih Pengemb",
    "Kerugian Selisih Pengembalian Pinjaman",
  ]) {
    await deactivateUnusedProductLoanSubtype(trx, name, biayaOperasionalType.id);
  }
};

const ensureOperationalOffice = async (trx) => {
  const aktivaLancar = await syncByName(trx, "coa_type", "Aktiva Lancar", {
    normal_balance: 1,
    aktif: true,
    keterangan: "System default",
  });

  await syncByName(
    trx,
    "coa_subtype",
    "Kas",
    { id_coa_type: aktivaLancar.id, aktif: true, keterangan: "System default" },
    { id_coa_type: aktivaLancar.id },
  );

  const biayaOperasional = await syncByName(
    trx,
    "coa_type",
    "Biaya Operasional",
    {
      normal_balance: 0,
      aktif: true,
      keterangan: "System default",
    },
  );

  const operasionalSubtype = await syncByName(
    trx,
    "coa_subtype",
    "Operasional Kantor",
    {
      id_coa_type: biayaOperasional.id,
      aktif: true,
      keterangan: "System default",
    },
    { id_coa_type: biayaOperasional.id },
  );

  const form = await syncByName(trx, "jurnal_form", "Operasional Kantor", {
    system_key: SYSTEM_KEYS.OPERASIONAL_KANTOR,
    extra_fields: JSON.stringify([]),
    keterangan: "System default",
    aktif: true,
  });

  const metodeBayar = await trx("laporan")
    .where({ nama: "Metode Bayar", aktif: true })
    .first();
  const metodeBayarExpression = await syncExpression(trx, {
    nama: "Metode Bayar",
    filter_type: "laporan",
    id_filter: metodeBayar.id,
  });

  const debitExpression = await syncExpression(trx, {
    nama: "Operasional Kantor",
    filter_type: "subtype",
    id_filter: operasionalSubtype.id,
  });

  await syncFormExpression(trx, form.id, metodeBayarExpression.id, "kredit", 1);
  await syncFormExpression(trx, form.id, debitExpression.id, "debit", 2);
};

const ensureHpp = async (trx) => {
  await syncByName(trx, "coa_type", "Aktiva Lancar", {
    normal_balance: 1,
    aktif: true,
    keterangan: "System default",
  });

  const hppType = await syncByName(trx, "coa_type", "HPP", {
    normal_balance: 1,
    aktif: true,
    keterangan: "System default",
  });

  const hppSubtype = await syncByName(
    trx,
    "coa_subtype",
    "HPP",
    { id_coa_type: hppType.id, aktif: true, keterangan: "System default" },
    { id_coa_type: hppType.id },
  );

  const hppCoa = await syncByName(trx, "coa", "HPP", {
    id_coa_subtype: hppSubtype.id,
    aktif: true,
    keterangan: "System default",
  });

  const form = await syncByName(trx, "jurnal_form", "HPP", {
    system_key: SYSTEM_KEYS.HPP,
    extra_fields: JSON.stringify([]),
    keterangan: "System default",
    aktif: true,
  });

  const metodeBayar = await trx("laporan")
    .where({ nama: "Metode Bayar", aktif: true })
    .first();
  const metodeBayarExpression = await syncExpression(trx, {
    nama: "Metode Bayar",
    filter_type: "laporan",
    id_filter: metodeBayar.id,
  });

  const hppExpression = await syncExpression(trx, {
    nama: "HPP",
    filter_type: "coa",
    id_filter: hppCoa.id,
  });

  await syncFormExpression(trx, form.id, metodeBayarExpression.id, "kredit", 1);
  await syncFormExpression(trx, form.id, hppExpression.id, "debit", 2);
};

const ensurePendapatan = async (trx) => {
  const aktivaLancar = await syncByName(trx, "coa_type", "Aktiva Lancar", {
    normal_balance: 1,
    aktif: true,
    keterangan: "System default",
  });

  const pendapatanType = await syncByName(trx, "coa_type", "Pendapatan", {
    normal_balance: 0,
    aktif: true,
    keterangan: "System default",
  });

  const bankSubtype = await syncByName(
    trx,
    "coa_subtype",
    "Bank",
    { id_coa_type: aktivaLancar.id, aktif: true, keterangan: "System default" },
    { id_coa_type: aktivaLancar.id },
  );

  const pendapatanSubtype = await syncByName(
    trx,
    "coa_subtype",
    "Pendapatan",
    {
      id_coa_type: pendapatanType.id,
      aktif: true,
      keterangan: "System default",
    },
    { id_coa_type: pendapatanType.id },
  );

  const pendapatanCoa = await syncByName(trx, "coa", "Pendapatan", {
    id_coa_subtype: pendapatanSubtype.id,
    aktif: true,
    keterangan: "System default",
  });

  const form = await syncByName(trx, "jurnal_form", "Pendapatan", {
    system_key: SYSTEM_KEYS.PENDAPATAN,
    extra_fields: JSON.stringify([]),
    keterangan: "System default",
    aktif: true,
  });

  const debitExpression = await syncExpression(trx, {
    nama: "Aktiva Lancar",
    filter_type: "type",
    id_filter: aktivaLancar.id,
  });

  const kreditExpression = await syncExpression(trx, {
    nama: "Pendapatan",
    filter_type: "coa",
    id_filter: pendapatanCoa.id,
  });

  await syncFormExpression(trx, form.id, debitExpression.id, "debit", 1);
  await syncFormExpression(trx, form.id, kreditExpression.id, "kredit", 2);

  return { bankSubtypeId: bankSubtype.id, pendapatanCoaId: pendapatanCoa.id };
};

/* ==========================================================================
   CHECK & VERIFICATION
   ========================================================================== */

const fetchFormExpressions = async (trx, formId) => {
  if (!formId) return [];
  return trx("jurnal_form_expression as jfe")
    .join("jurnal_expression as je", "jfe.id_jurnal_expression", "je.id")
    .where({ "jfe.id_jurnal_form": formId, "jfe.aktif": true })
    .select(
      "jfe.input_type",
      "je.id as expression_id",
      "je.nama",
      "je.filter_type",
      "je.id_filter",
      "je.aktif",
    );
};

const ensurePembelian = async (trx) => {
  const aktivaLancar = await trx("coa_type")
    .where({ nama: "Aktiva Lancar", aktif: true })
    .first();
  const persediaanSubtype = aktivaLancar
    ? await trx("coa_subtype")
        .where({
          nama: "Persediaan",
          id_coa_type: aktivaLancar.id,
          aktif: true,
        })
        .first()
    : null;
  const persediaanCoa = persediaanSubtype
    ? await trx("coa")
        .where({
          nama: "Persediaan",
          id_coa_subtype: persediaanSubtype.id,
          aktif: true,
        })
        .first()
    : null;
  const metodeBayar = await trx("laporan")
    .where({ nama: "Metode Bayar", aktif: true })
    .first();

  if (!persediaanCoa || !metodeBayar) {
    throw new Error(
      "Persediaan COA and Metode Bayar report are required before Pembelian seed.",
    );
  }

  const form = await syncByName(trx, "jurnal_form", "Pembelian", {
    system_key: SYSTEM_KEYS.PEMBELIAN,
    extra_fields: JSON.stringify([]),
    keterangan: "System default",
    aktif: true,
  });
  const persediaanExpression = await syncExpression(trx, {
    nama: "Persediaan",
    filter_type: "coa",
    id_filter: persediaanCoa.id,
  });
  const metodeBayarExpression = await syncExpression(trx, {
    nama: "Metode Bayar",
    filter_type: "laporan",
    id_filter: metodeBayar.id,
  });

  await syncFormExpression(trx, form.id, persediaanExpression.id, "debit", 1);
  await syncFormExpression(trx, form.id, metodeBayarExpression.id, "kredit", 2);
};

const ensureTransferSaldo = async (trx) => {
  const aktivaLancar = await syncByName(trx, "coa_type", "Aktiva Lancar", {
    normal_balance: 1,
    aktif: true,
    keterangan: "System default",
  });
  const ekuitas = await syncByName(trx, "coa_type", "Ekuitas", {
    normal_balance: 0,
    aktif: true,
    keterangan: "System default",
  });

  const kasSubtype = await syncByName(
    trx,
    "coa_subtype",
    "Kas",
    {
      id_coa_type: aktivaLancar.id,
      aktif: true,
      keterangan: "System default",
    },
    { id_coa_type: aktivaLancar.id },
  );
  const bankSubtype = await syncByName(
    trx,
    "coa_subtype",
    "Bank",
    {
      id_coa_type: aktivaLancar.id,
      aktif: true,
      keterangan: "System default",
    },
    { id_coa_type: aktivaLancar.id },
  );
  const modalSubtype = await syncByName(
    trx,
    "coa_subtype",
    "Modal",
    {
      id_coa_type: ekuitas.id,
      aktif: true,
      keterangan: "System default",
    },
    { id_coa_type: ekuitas.id },
  );
  const priveSubtype = await syncByName(
    trx,
    "coa_subtype",
    "Prive",
    {
      id_coa_type: ekuitas.id,
      aktif: true,
      keterangan: "System default",
    },
    { id_coa_type: ekuitas.id },
  );
  await syncByName(trx, "coa", "Modal", {
    id_coa_subtype: modalSubtype.id,
    aktif: true,
    keterangan: "System default",
  });
  await syncByName(trx, "coa", "Prive", {
    id_coa_subtype: priveSubtype.id,
    normal_balance: 1,
    aktif: true,
    keterangan: "System default",
  });

  const transferAccounts = await syncByName(
    trx,
    "laporan",
    "Akun Transfer Saldo",
    {
      tipe_laporan: 0,
      aktif: true,
      keterangan: "System default",
    },
  );
  for (const subtype of [kasSubtype, bankSubtype, modalSubtype]) {
    await syncLaporanRelation(trx, transferAccounts.id, {
      id_coa_subtype: subtype.id,
    });
  }

  const form = await syncByName(trx, "jurnal_form", "Transfer Saldo", {
    system_key: SYSTEM_KEYS.TRANSFER_SALDO,
    extra_fields: JSON.stringify([]),
    keterangan: "System default",
    aktif: true,
  });
  const debitAccountExpression = await syncExpression(trx, {
    nama: "Akun Debit Transfer Saldo",
    filter_type: "laporan",
    id_filter: transferAccounts.id,
  });
  const creditAccountExpression = await syncExpression(trx, {
    nama: "Akun Kredit Transfer Saldo",
    filter_type: "laporan",
    id_filter: transferAccounts.id,
  });

  await syncFormExpression(
    trx,
    form.id,
    debitAccountExpression.id,
    "debit",
    1,
  );
  await syncFormExpression(
    trx,
    form.id,
    creditAccountExpression.id,
    "kredit",
    2,
  );
};

const ensureProdukHargaDefault = async (trx) => {
  const row = await trx("produk_harga_default")
    .where("scope", "global")
    .orWhere("scope_key", "global")
    .first();
  if (!row) {
    await trx("produk_harga_default").insert({
      scope: "global",
      scope_key: "global",
      id_vendor: null,
      id_kategori: null,
      persen_hargajual: 0,
      persen_hargabatas: 0,
      aktif: true,
    });
    return;
  }

  const updates = {};
  if (row.scope !== "global") updates.scope = "global";
  if (row.scope_key !== "global") updates.scope_key = "global";
  if (row.id_vendor != null) updates.id_vendor = null;
  if (row.id_kategori != null) updates.id_kategori = null;
  if (!row.aktif) updates.aktif = true;
  if (Object.keys(updates).length) {
    await trx("produk_harga_default").where({ id: row.id }).update(updates);
  }
};

const checkMetodeBayarStructure = async (trx) => {
  const details = [];
  const verified = [];
  const [aktivaLancar, kewajibanLancar, laporan] = await Promise.all([
    trx("coa_type").where({ nama: "Aktiva Lancar", aktif: true }).first(),
    trx("coa_type").where({ nama: "Kewajiban Lancar", aktif: true }).first(),
    trx("laporan").where({ nama: "Metode Bayar", aktif: true }).first(),
  ]);

  const [persediaanSubtype, hutangSubtype, kasSubtype, bankSubtype] =
    await Promise.all([
      aktivaLancar
        ? trx("coa_subtype")
            .where({
              nama: "Persediaan",
              id_coa_type: aktivaLancar.id,
              aktif: true,
            })
            .first()
        : null,
      kewajibanLancar
        ? trx("coa_subtype")
            .where({
              nama: "Hutang",
              id_coa_type: kewajibanLancar.id,
              aktif: true,
            })
            .first()
        : null,
      aktivaLancar
        ? trx("coa_subtype")
            .where({ nama: "Kas", id_coa_type: aktivaLancar.id, aktif: true })
            .first()
        : null,
      aktivaLancar
        ? trx("coa_subtype")
            .where({ nama: "Bank", id_coa_type: aktivaLancar.id, aktif: true })
            .first()
        : null,
    ]);
  const [persediaanCoa, hutangCoa, relations] = await Promise.all([
    persediaanSubtype
      ? trx("coa")
          .where({
            nama: "Persediaan",
            id_coa_subtype: persediaanSubtype.id,
            aktif: true,
          })
          .first()
      : null,
    hutangSubtype
      ? trx("coa")
          .where({
            nama: "Hutang",
            id_coa_subtype: hutangSubtype.id,
            aktif: true,
          })
          .first()
      : null,
    laporan
      ? trx("laporan_relation").where({
          id_parent: laporan.id,
          id_child: null,
          aktif: true,
        })
      : [],
  ]);

  if (!aktivaLancar) details.push("Aktiva Lancar COA type is missing.");
  if (!persediaanSubtype) details.push("Persediaan COA subtype is missing.");
  else verified.push("COA subtype: Persediaan");
  if (!persediaanCoa) details.push("Persediaan COA is missing.");
  else verified.push("COA: Persediaan");

  if (!kewajibanLancar) details.push("Kewajiban Lancar COA type is missing.");
  else verified.push("COA type: Kewajiban Lancar");
  if (kewajibanLancar && kewajibanLancar.normal_balance !== 0) {
    details.push("Kewajiban Lancar COA type has the wrong normal balance.");
  }
  if (!hutangSubtype) details.push("Hutang COA subtype is missing.");
  else verified.push("COA subtype: Hutang");
  if (!hutangCoa) details.push("Hutang COA is missing.");
  else verified.push("COA: Hutang");

  if (!kasSubtype) details.push("Kas COA subtype is missing.");
  if (!bankSubtype) details.push("Bank COA subtype is missing.");
  if (!laporan) details.push("Metode Bayar report section is missing.");
  else if (Number(laporan.tipe_laporan) !== 0) {
    details.push("Metode Bayar must be a report section, not a report root.");
  } else verified.push("Report section: Metode Bayar");

  const hasSystemMapping = (field, id) =>
    id != null &&
    relations.some(
      (relation) =>
        relation[field] === id &&
        String(relation.keterangan || "").trim() === "System default",
    );

  if (!hasSystemMapping("id_coa_subtype", bankSubtype?.id)) {
    details.push("Metode Bayar report is missing the Bank subtype mapping.");
  } else verified.push("Report mapping: Bank");
  if (!hasSystemMapping("id_coa_subtype", kasSubtype?.id)) {
    details.push("Metode Bayar report is missing the Kas subtype mapping.");
  } else verified.push("Report mapping: Kas");
  if (!hasSystemMapping("id_coa", hutangCoa?.id)) {
    details.push("Metode Bayar report is missing the Hutang COA mapping.");
  } else verified.push("Report mapping: Hutang");

  const productLoanAccounts = [
    { name: "Piutang Antarperusahaan", type: "Aktiva Lancar" },
    { name: "Hutang Antarperusahaan", type: "Kewajiban Lancar" },
    {
      name: "Keuntungan Selisih Pengembalian Pinjaman",
      subtype: "Pendapatan Lain-lain",
      type: "Pendapatan Biaya Lain-lain",
    },
    {
      name: "Kerugian Selisih Pengembalian Pinjaman",
      subtype: "Biaya Lain-lain",
      type: "Pendapatan Biaya Lain-lain",
    },
  ];
  for (const account of productLoanAccounts) {
    const row = await trx("coa as account")
      .join("coa_subtype as subtype", "subtype.id", "account.id_coa_subtype")
      .join("coa_type as type", "type.id", "subtype.id_coa_type")
      .where({
        "account.nama": account.name,
        "account.aktif": true,
        "subtype.nama": account.subtype ?? account.name,
        "subtype.aktif": true,
        "type.nama": account.type,
        "type.aktif": true,
      })
      .first("account.id");
    if (!row)
      details.push(`System COA is missing or misconfigured: ${account.name}.`);
    else verified.push(`COA: ${account.name}`);
  }

  return { details, verified };
};

const checkAktivitasSalesTypes = async (trx, definition) => {
  const details = [];
  const verified = [];

  for (const requiredType of DEFAULT_AKTIVITAS_TYPES) {
    const row = await getAktivitasSalesType(trx, requiredType);
    if (!row) {
      details.push(`Activity type is missing: ${requiredType}.`);
    } else if (Number(row.aktif) !== 1) {
      details.push(`Activity type is inactive: ${requiredType}.`);
    } else {
      verified.push(`Aktivitas: ${row.nama}`);
    }
  }

  return {
    key: definition.key,
    label: definition.label,
    status: details.length === 0 ? "correct" : "wrong",
    details,
    verified,
  };
};

const ensureAktivitasSalesTypes = async (trx) => {
  for (const activityType of DEFAULT_AKTIVITAS_TYPES) {
    const row = await getAktivitasSalesType(trx, activityType);
    if (!row) {
      await trx(AKTIVITAS_SALES_TABLE).insert({
        nama: activityType,
        aktif: true,
        keterangan: "System default",
      });
    } else if (Number(row.aktif) !== 1) {
      await trx(AKTIVITAS_SALES_TABLE)
        .where({ id: row.id })
        .update({ aktif: true });
    }
  }
};

const checkReportTemplate = async (trx, definition) => {
  const details = [];
  const verified = [];
  const isNeraca = definition.key === SYSTEM_KEYS.NERACA;
  const rootName = isNeraca ? "Neraca" : "Perubahan Modal";
  const nodes = isNeraca
    ? [
        ["Aktiva", 0],
        ["Pasiva", 0],
      ]
    : [
        ["Penambahan Modal", 0],
        ["Pengurangan Modal", 0],
        ["Sub Total Modal", 2],
      ];
  const edges = isNeraca
    ? [
        ["Neraca", "Aktiva"],
        ["Neraca", "Pasiva"],
      ]
    : [
        ["Perubahan Modal", "Penambahan Modal"],
        ["Perubahan Modal", "Pengurangan Modal"],
        ["Perubahan Modal", "Sub Total Modal"],
        ["Penambahan Modal", "Rugi Laba"],
      ];

  const root = await trx("laporan").where({ nama: rootName, aktif: true }).first();
  if (!root) details.push(`${rootName} report root is missing or inactive.`);
  else {
    verified.push(`Report root: ${rootName}`);
    if (Number(root.tipe_laporan) !== 1)
      details.push(`${rootName} must use the Laporan report type.`);
  }

  for (const [name, tipeLaporan] of nodes) {
    const node = await trx("laporan").where({ nama: name, aktif: true }).first();
    if (!node) details.push(`${name} report node is missing or inactive.`);
    else {
      verified.push(`Report node: ${name}`);
      if (Number(node.tipe_laporan) !== tipeLaporan)
        details.push(`${name} has the wrong report type.`);
    }
  }

  for (const [parentName, childName] of edges) {
    const parent = await trx("laporan")
      .where({ nama: parentName, aktif: true })
      .first();
    const child = await trx("laporan")
      .where({ nama: childName, aktif: true })
      .first();
    if (!parent || !child) continue;
    const relation = await trx("laporan_relation")
      .where({ id_parent: parent.id, id_child: child.id, aktif: true })
      .first();
    if (!relation) details.push(`${parentName} -> ${childName} relation is missing.`);
    else verified.push(`Relation: ${parentName} -> ${childName}`);
  }

  if (isNeraca) {
    const aktiva = await trx("laporan")
      .where({ nama: "Aktiva", aktif: true })
      .first();
    const pasiva = await trx("laporan")
      .where({ nama: "Pasiva", aktif: true })
      .first();
    const aktivaLancar = await trx("coa_type")
      .where({ nama: "Aktiva Lancar", aktif: true })
      .first();
    const kewajibanLancar = await trx("coa_type")
      .where({ nama: "Kewajiban Lancar", aktif: true })
      .first();
    const ekuitas = await trx("coa_type")
      .where({ nama: "Ekuitas", aktif: true })
      .first();

    for (const [node, type] of [
      [aktiva, aktivaLancar],
      [pasiva, kewajibanLancar],
      [pasiva, ekuitas],
    ]) {
      if (!node || !type) continue;
      const relation = await trx("laporan_relation")
        .where({
          id_parent: node.id,
          id_child: null,
          id_coa_type: type.id,
          aktif: true,
        })
        .first();
      if (!relation)
        details.push(`${node.nama} -> ${type.nama} COA type relation is missing.`);
      else verified.push(`COA type relation: ${node.nama} -> ${type.nama}`);
    }

    if (pasiva) {
      const rugiLaba = await trx("laporan")
        .where({ nama: "Rugi Laba", aktif: true })
        .first();
      if (rugiLaba) {
        const relation = await trx("laporan_relation")
          .where({
            id_parent: pasiva.id,
            id_child: rugiLaba.id,
            aktif: true,
          })
          .first();
        if (!relation)
          details.push("Pasiva -> Rugi Laba relation is missing.");
      }
    }
  } else {
    const penambahan = await trx("laporan")
      .where({ nama: "Penambahan Modal", aktif: true })
      .first();
    const pengurangan = await trx("laporan")
      .where({ nama: "Pengurangan Modal", aktif: true })
      .first();
    const [modalCoa, ekuitasType, priveSubtype, priveCoa] = await Promise.all([
      trx("coa").where({ nama: "Modal", aktif: true }).first(),
      trx("coa_type").where({ nama: "Ekuitas", aktif: true }).first(),
      trx("coa_subtype as cs")
        .leftJoin("coa_type as ct", "ct.id", "cs.id_coa_type")
        .select("cs.*")
        .where("cs.nama", "Prive")
        .where("cs.aktif", true)
        .where("ct.nama", "Ekuitas")
        .where("ct.aktif", true)
        .first(),
      trx("coa as c")
        .leftJoin("coa_subtype as cs", "cs.id", "c.id_coa_subtype")
        .leftJoin("coa_type as ct", "ct.id", "cs.id_coa_type")
        .select("c.*")
        .where("c.nama", "Prive")
        .where("c.aktif", true)
        .where("cs.nama", "Prive")
        .where("cs.aktif", true)
        .where("ct.nama", "Ekuitas")
        .where("ct.aktif", true)
        .first(),
    ]);
    if (!modalCoa) details.push("Modal COA is missing.");
    if (!ekuitasType) details.push("Ekuitas COA type is missing or inactive.");
    else if (Number(ekuitasType.normal_balance) !== 0)
      details.push("Ekuitas COA type must use credit normal balance.");
    else verified.push("COA type: Ekuitas (Credit)");
    if (!priveSubtype) details.push("Prive COA subtype is missing or inactive.");
    else verified.push("COA subtype: Prive under Ekuitas");
    if (!priveCoa) details.push("Prive COA is missing or inactive.");
    else if (Number(priveCoa.normal_balance) !== 1)
      details.push("Prive COA must use debit normal balance override.");
    else verified.push("COA: Prive (Debit override)");

    for (const [node, coa] of [
      [penambahan, modalCoa],
      [pengurangan, priveCoa],
    ]) {
      if (!node || !coa) continue;
      const relation = await trx("laporan_relation")
        .where({
          id_parent: node.id,
          id_child: null,
          id_coa: coa.id,
          aktif: true,
        })
        .first();
      if (!relation)
        details.push(`${node.nama} -> ${coa.nama} COA relation is missing.`);
      else verified.push(`COA relation: ${node.nama} -> ${coa.nama}`);
    }
  }

  return {
    key: definition.key,
    label: definition.label,
    status: details.length === 0 ? "correct" : "wrong",
    details,
    verified,
  };
};

const checkSeed = async (trx, definition) => {
  if (
    definition.key === SYSTEM_KEYS.NERACA ||
    definition.key === SYSTEM_KEYS.LAPORAN_PERUBAHAN_MODAL
  ) {
    return checkReportTemplate(trx, definition);
  }

  if (definition.key === SYSTEM_KEYS.AKTIVITAS_SALES_TYPES) {
    return checkAktivitasSalesTypes(trx, definition);
  }

  if (definition.key === SYSTEM_KEYS.PRODUK_HARGA_DEFAULT) {
    const row = await trx("produk_harga_default")
      .where({ scope_key: "global", scope: "global", aktif: true })
      .first();
    const details = [];
    const verified = [];
    if (!row) {
      details.push("Global product price default is missing or inactive.");
    } else {
      verified.push("Global product price default");
      for (const field of ["persen_hargajual", "persen_hargabatas"]) {
        const percent = Number(row[field]);
        if (!Number.isFinite(percent) || percent < 0 || percent > 255) {
          details.push(`${field} must be between 0 and 255.`);
        } else {
          verified.push(`${field}: ${percent}%`);
        }
      }
      if (row.id_vendor != null || row.id_kategori != null) {
        details.push(
          "Global product price default must not have vendor or category scope.",
        );
      }
    }
    return {
      key: definition.key,
      label: definition.label,
      status: details.length === 0 ? "correct" : "wrong",
      details,
      verified,
    };
  }

  const form = await trx("jurnal_form")
    .where({ system_key: definition.key, aktif: true })
    .first();
  const details = [];
  const verified = [];

  if (!form) details.push("System journal form is missing or inactive.");
  else verified.push(`Form: ${form.nama}`);

  const expressions = await fetchFormExpressions(trx, form?.id);

  if (definition.key === SYSTEM_KEYS.OPERASIONAL_KANTOR) {
    const [type, biayaType] = await Promise.all([
      trx("coa_type").where({ nama: "Aktiva Lancar", aktif: true }).first(),
      trx("coa_type").where({ nama: "Biaya Operasional", aktif: true }).first(),
    ]);

    const kasSubtype = type
      ? await trx("coa_subtype")
          .where({ nama: "Kas", id_coa_type: type.id, aktif: true })
          .first()
      : null;

    const subtype = await trx("coa_subtype")
      .where({ nama: "Operasional Kantor", aktif: true })
      .first();

    if (!type) details.push("Aktiva Lancar COA type is missing.");
    else verified.push("COA type: Aktiva Lancar");

    if (type && type.normal_balance !== 1)
      details.push("Aktiva Lancar COA type has the wrong normal balance.");
    if (!kasSubtype) details.push("Kas COA subtype is missing.");
    else verified.push("COA subtype: Kas");

    if (!biayaType) details.push("Biaya Operasional COA type is missing.");
    else verified.push("COA type: Biaya Operasional");

    if (biayaType && biayaType.normal_balance !== 0)
      details.push("Biaya Operasional COA type has the wrong normal balance.");
    if (!subtype) details.push("Operasional Kantor COA subtype is missing.");
    else verified.push("COA subtype: Operasional Kantor");

    if (subtype && biayaType && subtype.id_coa_type !== biayaType.id)
      details.push("Operasional Kantor subtype has the wrong parent type.");

    const metodeBayarChecks = await checkMetodeBayarStructure(trx);
    details.push(...metodeBayarChecks.details);
    verified.push(...metodeBayarChecks.verified);
    const metodeBayar = await trx("laporan")
      .where({ nama: "Metode Bayar", aktif: true })
      .first();
    const kredit = expressions.find((e) => e.input_type === "kredit");
    const debit = expressions.find((e) => e.input_type === "debit");

    if (
      !kredit ||
      !kredit.aktif ||
      kredit.nama !== "Metode Bayar" ||
      kredit.filter_type !== "laporan" ||
      kredit.id_filter !== metodeBayar?.id
    ) {
      details.push("Kredit expression is incorrect.");
    } else verified.push("Expression (kredit): Metode Bayar");

    if (
      !debit ||
      !debit.aktif ||
      debit.nama !== "Operasional Kantor" ||
      debit.filter_type !== "subtype" ||
      debit.id_filter !== subtype?.id
    ) {
      details.push("Debit expression is incorrect.");
    } else verified.push("Expression (debit): Operasional Kantor");
  } else if (definition.key === SYSTEM_KEYS.HPP) {
    const type = await trx("coa_type")
      .where({ nama: "HPP", aktif: true })
      .first();
    const subtype = type
      ? await trx("coa_subtype")
          .where({ nama: "HPP", id_coa_type: type.id, aktif: true })
          .first()
      : null;
    const coa = subtype
      ? await trx("coa")
          .where({ nama: "HPP", id_coa_subtype: subtype.id, aktif: true })
          .first()
      : null;
    const _aktivaLancar = await trx("coa_type")
      .where({ nama: "Aktiva Lancar", aktif: true })
      .first();
    const metodeBayar = await trx("laporan")
      .where({ nama: "Metode Bayar", aktif: true })
      .first();

    if (!type) details.push("HPP COA type is missing.");
    if (type && type.normal_balance !== 1)
      details.push("HPP COA type has the wrong normal balance.");
    if (!subtype) details.push("HPP COA subtype is missing.");
    if (subtype && type && subtype.id_coa_type !== type.id)
      details.push("HPP subtype has the wrong parent type.");
    if (!coa) details.push("HPP COA is missing.");
    else verified.push("COA: HPP");

    if (type) verified.push("COA type: HPP");
    if (subtype) verified.push("COA subtype: HPP");

    const kredit = expressions.find((e) => e.input_type === "kredit");
    const debit = expressions.find((e) => e.input_type === "debit");

    if (
      !kredit ||
      !kredit.aktif ||
      kredit.nama !== "Metode Bayar" ||
      kredit.filter_type !== "laporan" ||
      kredit.id_filter !== metodeBayar?.id
    ) {
      details.push("Kredit expression is incorrect.");
    } else verified.push("Expression (kredit): Metode Bayar");

    if (
      !debit ||
      !debit.aktif ||
      debit.nama !== "HPP" ||
      debit.filter_type !== "coa" ||
      debit.id_filter !== coa?.id
    ) {
      details.push("Debit expression is incorrect.");
    } else verified.push("Expression (debit): HPP");
  } else if (definition.key === SYSTEM_KEYS.PEMBELIAN) {
    const aktivaLancar = await trx("coa_type")
      .where({ nama: "Aktiva Lancar", aktif: true })
      .first();
    const persediaanSubtype = aktivaLancar
      ? await trx("coa_subtype")
          .where({
            nama: "Persediaan",
            id_coa_type: aktivaLancar.id,
            aktif: true,
          })
          .first()
      : null;
    const persediaanCoa = persediaanSubtype
      ? await trx("coa")
          .where({
            nama: "Persediaan",
            id_coa_subtype: persediaanSubtype.id,
            aktif: true,
          })
          .first()
      : null;
    const metodeBayar = await trx("laporan")
      .where({ nama: "Metode Bayar", aktif: true })
      .first();

    if (form && form.nama !== "Pembelian") {
      details.push("Pembelian system form has the wrong name.");
    }
    if (!persediaanSubtype) details.push("Persediaan COA subtype is missing.");
    if (!persediaanCoa) details.push("Persediaan COA is missing.");
    else verified.push("COA: Persediaan");
    if (!metodeBayar) details.push("Metode Bayar report is missing.");

    const debit = expressions.find((e) => e.input_type === "debit");
    const kredit = expressions.find((e) => e.input_type === "kredit");

    if (
      !debit ||
      !debit.aktif ||
      debit.nama !== "Persediaan" ||
      debit.filter_type !== "coa" ||
      debit.id_filter !== persediaanCoa?.id
    ) {
      details.push("Debit expression is incorrect.");
    } else verified.push("Expression (debit): Persediaan");

    if (
      !kredit ||
      !kredit.aktif ||
      kredit.nama !== "Metode Bayar" ||
      kredit.filter_type !== "laporan" ||
      kredit.id_filter !== metodeBayar?.id
    ) {
      details.push("Kredit expression is incorrect.");
    } else verified.push("Expression (kredit): Metode Bayar");
  } else if (definition.key === SYSTEM_KEYS.TRANSFER_SALDO) {
    const aktivaLancar = await trx("coa_type")
      .where({ nama: "Aktiva Lancar", aktif: true })
      .first();
    const ekuitas = await trx("coa_type")
      .where({ nama: "Ekuitas", aktif: true })
      .first();
    const kasSubtype = aktivaLancar
      ? await trx("coa_subtype")
          .where({
            nama: "Kas",
            id_coa_type: aktivaLancar.id,
            aktif: true,
          })
          .first()
      : null;
    const bankSubtype = aktivaLancar
      ? await trx("coa_subtype")
          .where({
            nama: "Bank",
            id_coa_type: aktivaLancar.id,
            aktif: true,
          })
          .first()
      : null;
    const modalSubtype = ekuitas
      ? await trx("coa_subtype")
          .where({ nama: "Modal", id_coa_type: ekuitas.id, aktif: true })
          .first()
      : null;
    const modalCoa = modalSubtype
      ? await trx("coa")
          .where({
            nama: "Modal",
            id_coa_subtype: modalSubtype.id,
            aktif: true,
          })
          .first()
      : null;
    const transferAccounts = await trx("laporan")
      .where({ nama: "Akun Transfer Saldo", aktif: true })
      .first();

    if (form && form.nama !== "Transfer Saldo")
      details.push("Transfer Saldo system form has the wrong name.");
    if (!aktivaLancar) details.push("Aktiva Lancar COA type is missing.");
    else verified.push("COA type: Aktiva Lancar");
    if (aktivaLancar && aktivaLancar.normal_balance !== 1)
      details.push("Aktiva Lancar COA type has the wrong normal balance.");
    if (!kasSubtype) details.push("Kas COA subtype is missing.");
    else verified.push("COA subtype: Kas");
    if (!bankSubtype) details.push("Bank COA subtype is missing.");
    else verified.push("COA subtype: Bank");
    if (!ekuitas) details.push("Ekuitas COA type is missing.");
    else verified.push("COA type: Ekuitas");
    if (ekuitas && ekuitas.normal_balance !== 0)
      details.push("Ekuitas COA type has the wrong normal balance.");
    if (!modalSubtype) details.push("Modal COA subtype is missing.");
    else verified.push("COA subtype: Modal");
    if (!modalCoa) details.push("Modal COA is missing.");
    else verified.push("COA: Modal");
    if (!transferAccounts) {
      details.push("Akun Transfer Saldo report is missing.");
    } else {
      verified.push("Report: Akun Transfer Saldo");
      if (Number(transferAccounts.tipe_laporan) !== 0)
        details.push("Akun Transfer Saldo must not be a financial report.");
    }

    for (const [label, subtype] of [
      ["Kas", kasSubtype],
      ["Bank", bankSubtype],
      ["Modal", modalSubtype],
    ]) {
      const relation = transferAccounts && subtype
        ? await trx("laporan_relation")
            .where({
              id_parent: transferAccounts.id,
              id_child: null,
              id_coa_subtype: subtype.id,
              aktif: true,
            })
            .first()
        : null;
      if (!relation)
        details.push(`${label} subtype is missing from Akun Transfer Saldo.`);
    }

    const debit = expressions.find((e) => e.input_type === "debit");
    const kredit = expressions.find((e) => e.input_type === "kredit");
    for (const [inputType, expression, expectedName] of [
      ["Debit", debit, "Akun Debit Transfer Saldo"],
      ["Kredit", kredit, "Akun Kredit Transfer Saldo"],
    ]) {
      if (
        !expression ||
        !expression.aktif ||
        expression.nama !== expectedName ||
        expression.filter_type !== "laporan" ||
        expression.id_filter !== transferAccounts?.id
      ) {
        details.push(`${inputType} expression is incorrect.`);
      } else {
        verified.push(`Expression (${inputType.toLowerCase()}): ${expectedName}`);
      }
    }
    if (debit && kredit && debit.expression_id === kredit.expression_id) {
      details.push("Debit and credit expressions must be distinct.");
    }
  } else if (definition.key === SYSTEM_KEYS.PENDAPATAN) {
    const type = await trx("coa_type")
      .where({ nama: "Aktiva Lancar", aktif: true })
      .first();
    const bankSubtype = type
      ? await trx("coa_subtype")
          .where({ nama: "Bank", id_coa_type: type.id, aktif: true })
          .first()
      : null;
    const pendapatanType = await trx("coa_type")
      .where({ nama: "Pendapatan", aktif: true })
      .first();
    const pendapatanSubtype = pendapatanType
      ? await trx("coa_subtype")
          .where({
            nama: "Pendapatan",
            id_coa_type: pendapatanType.id,
            aktif: true,
          })
          .first()
      : null;
    const coa = pendapatanSubtype
      ? await trx("coa")
          .where({
            nama: "Pendapatan",
            id_coa_subtype: pendapatanSubtype.id,
            aktif: true,
          })
          .first()
      : null;

    if (!type) details.push("Aktiva Lancar COA type is missing.");
    else verified.push("COA type: Aktiva Lancar");
    if (type && type.normal_balance !== 1)
      details.push("Aktiva Lancar COA type has the wrong normal balance.");
    if (!bankSubtype) details.push("Bank COA subtype is missing.");
    else verified.push("COA subtype: Bank");
    if (!pendapatanType) details.push("Pendapatan COA type is missing.");
    else verified.push("COA type: Pendapatan");
    if (!pendapatanSubtype) details.push("Pendapatan COA subtype is missing.");
    else verified.push("COA subtype: Pendapatan");
    if (!coa) details.push("Pendapatan COA is missing.");
    else verified.push("COA: Pendapatan");
    if (pendapatanType && pendapatanType.normal_balance !== 0)
      details.push("Pendapatan COA type has the wrong normal balance.");
    if (
      pendapatanSubtype &&
      pendapatanType &&
      pendapatanSubtype.id_coa_type !== pendapatanType.id
    )
      details.push("Pendapatan subtype has the wrong parent type.");

    const debit = expressions.find((e) => e.input_type === "debit");
    const kredit = expressions.find((e) => e.input_type === "kredit");

    if (
      !debit ||
      !debit.aktif ||
      debit.nama !== "Aktiva Lancar" ||
      debit.filter_type !== "type" ||
      debit.id_filter !== type?.id
    ) {
      details.push("Debit expression is incorrect.");
    } else verified.push("Expression (debit): Aktiva Lancar");

    if (
      !kredit ||
      !kredit.aktif ||
      kredit.nama !== "Pendapatan" ||
      kredit.filter_type !== "coa" ||
      kredit.id_filter !== coa?.id
    ) {
      details.push("Kredit expression is incorrect.");
    } else verified.push("Expression (kredit): Pendapatan");
  }

  return {
    key: definition.key,
    label: definition.label,
    status: details.length === 0 ? "correct" : "wrong",
    details,
    verified,
  };
};

/* ==========================================================================
   SERVICE EXPORT
   ========================================================================== */

const Service = {
  async check() {
    return db.transaction(async (trx) => ({
      seeds: await Promise.all(
        seedDefinitions.map((def) => checkSeed(trx, def)),
      ),
    }));
  },

  async apply() {
    return db.transaction(async (trx) => {
      await ensureMetodeBayar(trx);
      await ensureOperationalOffice(trx);
      await ensureHpp(trx);
      await ensurePendapatan(trx);
      await ensurePembelian(trx);
      await ensureTransferSaldo(trx);
      await ensureReportTemplates(trx);
      await ensureProdukHargaDefault(trx);
      await ensureAktivitasSalesTypes(trx);
      return {
        seeds: await Promise.all(
          seedDefinitions.map((def) => checkSeed(trx, def)),
        ),
      };
    });
  },
};

export default Service;
