const assert = require("node:assert/strict");
const test = require("node:test");
const {
  expandReplacementComponents,
  copyForVersion,
  normalizeReplacementSelections,
  replace,
  setSuratJalanSelection,
} = require("./keranjangproyek-composite.cjs");

const selections = [
  { type: "composite", id: 7 },
  { type: "item", id: 13 },
];

const createTransactionPool = ({
  compositeRows = [
    {
      id: 7,
      id_proyek: 42,
      versi: 3,
      instalasi: 0,
      id_subproyek: 4,
      jumlah: 2,
      sort_order: 0,
    },
  ],
  projectEmployee = 2,
  failOnComponentInsert = false,
} = {}) => {
  const statements = [];
  let committed = false;
  let rolledBack = false;
  const connection = {
    async beginTransaction() {},
    async commit() {
      committed = true;
    },
    async rollback() {
      rolledBack = true;
    },
    release() {},
    async execute(sql, values = []) {
      const query = sql.replace(/\s+/g, " ").trim();
      statements.push({ query, values });
      if (query.startsWith("SELECT proyek.id_karyawan")) {
        return [[{ id_karyawan: projectEmployee, progress: 20 }]];
      }
      if (query.startsWith("SELECT id FROM proyek_penawaran_approval")) {
        return [[]];
      }
      if (query.startsWith("SELECT id FROM subproyek")) {
        return [[{ id: 4 }]];
      }
      if (
        query.startsWith("SELECT id, id_proyek, versi, instalasi, id_subproyek, jumlah") &&
        query.includes("FROM keranjangproyek_composite")
      ) {
        return [compositeRows];
      }
      if (
        query.startsWith("SELECT id, id_proyek, versi, instalasi, id_subproyek, jumlah") &&
        query.includes("FROM keranjangproyek WHERE")
      ) {
        return [[
          {
            id: 13,
            id_proyek: 42,
            versi: 3,
            instalasi: 0,
            id_subproyek: 4,
            jumlah: 5,
            sort_order: 1,
          },
        ]];
      }
      if (query.startsWith("SELECT id_keranjangproyek FROM keranjangproyek_composite_item")) {
        return [[]];
      }
      if (query.startsWith("SELECT ci.id_composite")) {
        return [[
          {
            id_composite: 7,
            id_keranjangproyek: 11,
            id_proyek: 42,
            versi: 3,
            instalasi: 0,
            jumlah: 3,
            id_subproyek: 2,
          },
          {
            id_composite: 7,
            id_keranjangproyek: 12,
            id_proyek: 42,
            versi: 3,
            instalasi: 0,
            jumlah: 2,
            id_subproyek: 2,
          },
        ]];
      }
      if (query.startsWith("SELECT entity_type, entity_id, sort_order FROM")) {
        return [[
          { entity_type: "composite", entity_id: 7, sort_order: 0 },
          { entity_type: "item", entity_id: 13, sort_order: 1 },
        ]];
      }
      if (query.startsWith("SELECT id, diskon, diskoninstalasi")) {
        return [[]];
      }
      if (query.startsWith("INSERT INTO keranjangproyek_composite ")) {
        return [{ insertId: 99 }];
      }
      if (
        failOnComponentInsert &&
        query.startsWith("INSERT INTO keranjangproyek_composite_item")
      ) {
        throw new Error("Simulated component-link failure.");
      }
      return [{ affectedRows: 1 }];
    },
  };
  return {
    statements,
    get committed() {
      return committed;
    },
    get rolledBack() {
      return rolledBack;
    },
    async getConnection() {
      return connection;
    },
  };
};

const createSelectionPool = ({
  table = "keranjangproyek",
  projectEmployee = 2,
  projectProgress = 20,
  row = {
    id: 13,
    id_proyek: 42,
    versi: 3,
    instalasi: 1,
  },
} = {}) => {
  const statements = [];
  let committed = false;
  let rolledBack = false;
  const connection = {
    async beginTransaction() {},
    async commit() {
      committed = true;
    },
    async rollback() {
      rolledBack = true;
    },
    release() {},
    async execute(sql, values = []) {
      const query = sql.replace(/\s+/g, " ").trim();
      statements.push({ query, values });
      if (query.startsWith("SELECT proyek.id_karyawan")) {
        return [[
          { id_karyawan: projectEmployee, progress: projectProgress },
        ]];
      }
      if (
        query.startsWith("SELECT id, id_proyek, versi, instalasi") &&
        query.includes(`FROM ${table}`)
      ) {
        return [[row]];
      }
      if (query.startsWith(`UPDATE ${table} SET include_in_surat_jalan`)) {
        return [{ affectedRows: 1 }];
      }
      return [[]];
    },
  };
  return {
    statements,
    get committed() {
      return committed;
    },
    get rolledBack() {
      return rolledBack;
    },
    async getConnection() {
      return connection;
    },
  };
};

test("replacement selection validation requires unique rows and a group", () => {
  assert.deepEqual(normalizeReplacementSelections(selections), selections);
  assert.throws(
    () =>
      normalizeReplacementSelections([
        { type: "composite", id: 7 },
        { type: "composite", id: 7 },
      ]),
    /tidak boleh berulang/,
  );
  assert.throws(
    () => normalizeReplacementSelections([
      { type: "item", id: 11 },
      { type: "item", id: 12 },
    ]),
    /gabungan yang akan digantikan/,
  );
});

test("Surat Jalan selection updates a version-scoped installation item", async () => {
  const transactionPool = createSelectionPool();
  const result = await setSuratJalanSelection(
    {
      id_proyek: 42,
      versi: 3,
      type: "item",
      id: 13,
      include_in_surat_jalan: true,
      user: { id_karyawan: 2, rank: 30 },
    },
    transactionPool,
  );

  assert.deepEqual(result, { affectedRows: 1 });
  assert.equal(transactionPool.committed, true);
  assert.equal(transactionPool.rolledBack, false);
  assert.ok(
    transactionPool.statements.some(
      ({ query, values }) =>
        query.startsWith("UPDATE keranjangproyek SET include_in_surat_jalan") &&
        values[0] === true &&
        values[1] === 13,
    ),
  );
  assert.equal(
    transactionPool.statements.some(({ query }) =>
      query.includes("proyek_penawaran_approval"),
    ),
    false,
  );
});

test("Surat Jalan selection updates a composite group as one item", async () => {
  const transactionPool = createSelectionPool({
    table: "keranjangproyek_composite",
  });
  await setSuratJalanSelection(
    {
      id_proyek: 42,
      versi: 3,
      type: "composite",
      id: 13,
      include_in_surat_jalan: true,
      user: { id_karyawan: 2, rank: 30 },
    },
    transactionPool,
  );

  assert.equal(transactionPool.committed, true);
  assert.ok(
    transactionPool.statements.some(({ query }) =>
      query.startsWith(
        "UPDATE keranjangproyek_composite SET include_in_surat_jalan",
      ),
    ),
  );
});

test("Surat Jalan selection rejects rows outside the requested version", async () => {
  const transactionPool = createSelectionPool({
    row: {
      id: 13,
      id_proyek: 42,
      versi: 2,
      instalasi: 1,
    },
  });

  await assert.rejects(
    setSuratJalanSelection(
      {
        id_proyek: 42,
        versi: 3,
        type: "item",
        id: 13,
        include_in_surat_jalan: true,
        user: { id_karyawan: 2, rank: 30 },
      },
      transactionPool,
    ),
    /Transaction rolled back/,
  );
  assert.equal(transactionPool.committed, false);
  assert.equal(transactionPool.rolledBack, true);
  assert.equal(
    transactionPool.statements.some(({ query }) =>
      query.startsWith("UPDATE keranjangproyek SET include_in_surat_jalan"),
    ),
    false,
  );
});

test("Surat Jalan selection rejects equipment rows", async () => {
  const transactionPool = createSelectionPool({
    row: {
      id: 13,
      id_proyek: 42,
      versi: 3,
      instalasi: 0,
    },
  });

  await assert.rejects(
    setSuratJalanSelection(
      {
        id_proyek: 42,
        versi: 3,
        type: "item",
        id: 13,
        include_in_surat_jalan: true,
        user: { id_karyawan: 2, rank: 30 },
      },
      transactionPool,
    ),
    /Transaction rolled back/,
  );
  assert.equal(transactionPool.committed, false);
  assert.equal(transactionPool.rolledBack, true);
});

test("Surat Jalan selection rejects unauthorized users", async () => {
  const transactionPool = createSelectionPool({ projectEmployee: 3 });

  await assert.rejects(
    setSuratJalanSelection(
      {
        id_proyek: 42,
        versi: 3,
        type: "item",
        id: 13,
        include_in_surat_jalan: true,
        user: { id_karyawan: 2, rank: 30 },
      },
      transactionPool,
    ),
    /Transaction rolled back/,
  );
  assert.equal(transactionPool.committed, false);
  assert.equal(transactionPool.rolledBack, true);
});

test("Surat Jalan selection remains editable after offer editing closes", async () => {
  const transactionPool = createSelectionPool({
    projectEmployee: 2,
    projectProgress: 100,
  });

  await setSuratJalanSelection(
    {
      id_proyek: 42,
      versi: 3,
      type: "item",
      id: 13,
      include_in_surat_jalan: true,
      user: { id_karyawan: 2, rank: 30 },
    },
    transactionPool,
  );

  assert.equal(transactionPool.committed, true);
});

test("composite Surat Jalan selection is copied into the next version", async () => {
  const statements = [];
  const connection = {
    async execute(sql, values = []) {
      const query = sql.replace(/\s+/g, " ").trim();
      statements.push({ query, values });
      if (query.startsWith("SELECT id, instalasi, id_subproyek")) {
        return [[
          {
            id: 7,
            instalasi: 1,
            id_subproyek: null,
            nama: "Instalasi",
            jumlah: 1,
            satuan: "set",
            urutan: 0,
            include_in_surat_jalan: 1,
          },
        ]];
      }
      if (query.startsWith("INSERT INTO keranjangproyek_composite ")) {
        return [{ insertId: 99 }];
      }
      if (query.startsWith("SELECT id_keranjangproyek, urutan")) {
        return [[{ id_keranjangproyek: 13, urutan: 0 }]];
      }
      return [{ affectedRows: 1 }];
    },
  };

  await copyForVersion(connection, {
    id_proyek: 42,
    sourceVersion: 3,
    targetVersion: 4,
    basketIdMap: new Map([[13, 31]]),
  });

  const insert = statements.find((statement) =>
    statement.query.startsWith("INSERT INTO keranjangproyek_composite "),
  );
  assert.match(insert.query, /include_in_surat_jalan/);
  assert.equal(insert.values[8], true);
});

test("replacement expansion preserves per-set and standalone quantities", () => {
  const expanded = expandReplacementComponents(
    selections,
    [{ id: 7, jumlah: 2 }],
    [{ id: 13, jumlah: 5, id_subproyek: 4 }],
    [
      { id_composite: 7, id_keranjangproyek: 11, jumlah: 3, id_subproyek: 2 },
      { id_composite: 7, id_keranjangproyek: 12, jumlah: 2, id_subproyek: 2 },
    ],
  );

  assert.deepEqual(
    expanded.map(({ id_keranjangproyek, jumlah }) => ({
      id_keranjangproyek,
      jumlah,
    })),
    [
      { id_keranjangproyek: 11, jumlah: 3 },
      { id_keranjangproyek: 12, jumlah: 2 },
      { id_keranjangproyek: 13, jumlah: 5 },
    ],
  );
});

test("replacing multiple composites keeps each component quantity per set", () => {
  const expanded = expandReplacementComponents(
    [
      { type: "composite", id: 7 },
      { type: "composite", id: 8 },
    ],
    [
      { id: 7, jumlah: 2 },
      { id: 8, jumlah: 4 },
    ],
    [],
    [
      { id_composite: 7, id_keranjangproyek: 11, jumlah: 3, id_subproyek: 2 },
      { id_composite: 8, id_keranjangproyek: 12, jumlah: 5, id_subproyek: 3 },
    ],
  );

  assert.deepEqual(
    expanded.map(({ id_keranjangproyek, jumlah }) => ({
      id_keranjangproyek,
      jumlah,
    })),
    [
      { id_keranjangproyek: 11, jumlah: 3 },
      { id_keranjangproyek: 12, jumlah: 5 },
    ],
  );
});

test("replacement expansion preserves per-set fractional quantities", () => {
  const expanded = expandReplacementComponents(
    [{ type: "composite", id: 8 }, { type: "item", id: 13 }],
    [{ id: 8, jumlah: 0.5 }],
    [{ id: 13, jumlah: 5, id_subproyek: 4 }],
    [
      { id_composite: 8, id_keranjangproyek: 11, jumlah: 3, id_subproyek: 2 },
    ],
  );

  assert.equal(expanded[0].jumlah, 3);
  assert.equal(expanded[1].jumlah, 5);
});

test("Surat Jalan selection migration is idempotent and reversible", async () => {
  const { up, down } = await import(
    "../migrations/20261216090000_add_surat_jalan_selection_to_proyek_items.js"
  );
  const columns = new Set();
  const defaults = new Map();
  let alterCalls = 0;
  const knex = {
    schema: {
      async hasColumn(tableName, columnName) {
        return columns.has(`${tableName}.${columnName}`);
      },
      async alterTable(tableName, callback) {
        alterCalls += 1;
        callback({
          boolean(columnName) {
            const definition = {
              notNullable() {
                return definition;
              },
              defaultTo(value) {
                defaults.set(`${tableName}.${columnName}`, value);
                columns.add(`${tableName}.${columnName}`);
                return definition;
              },
            };
            return definition;
          },
          dropColumn(columnName) {
            columns.delete(`${tableName}.${columnName}`);
          },
        });
      },
    },
  };

  await up(knex);
  assert.equal(columns.size, 2);
  assert.deepEqual([...defaults.values()], [false, false]);
  await up(knex);
  assert.equal(alterCalls, 2);

  await down(knex);
  assert.equal(columns.size, 0);
});

test("quantity migration rollback refuses fractional data", async () => {
  const { up: applyQuantityMigration, down: rollbackQuantityMigration } = await import(
    "../migrations/20261106150000_allow_decimal_keranjangproyek_quantity.js"
  );
  let migration;
  const upKnex = {
    schema: {
      async alterTable(tableName, callback) {
        assert.equal(tableName, "keranjangproyek");
        callback({
          decimal(column, precision, scale) {
            migration = { column, precision, scale };
            return {
              notNullable() {
                return { alter() {} };
              },
            };
          },
        });
      },
    },
  };
  await applyQuantityMigration(upKnex);
  assert.deepEqual(migration, {
    column: "jumlah",
    precision: 15,
    scale: 3,
  });

  const builder = {
    select() {
      return this;
    },
    whereRaw(condition) {
      assert.match(condition, /FLOOR\(jumlah\)/);
      assert.match(condition, /2147483647/);
      return this;
    },
    async first() {
      return { id: 14 };
    },
  };
  const knex = () => builder;
  knex.schema = {
    alterTable() {
      assert.fail("Integer rollback must not run when data would be truncated.");
    },
  };

  await assert.rejects(
    rollbackQuantityMigration(knex),
    /Cannot restore integer product quantities/,
  );
});

test("replacement commits all old groups, quantities, and new links atomically", async () => {
  const transactionPool = createTransactionPool();
  const result = await replace(
    {
      id_proyek: 42,
      versi: 3,
      instalasi: 0,
      id_subproyek: 4,
      nama: "Gabungan baru",
      jumlah: 1,
      satuan: "set",
      selections,
      user: { id_karyawan: 2, rank: 20 },
      updated_by: 2,
    },
    transactionPool,
  );

  assert.deepEqual(result, { insertId: 99 });
  assert.equal(transactionPool.committed, true);
  assert.equal(transactionPool.rolledBack, false);
  assert.deepEqual(
    transactionPool.statements
      .filter(({ query }) => query.startsWith("UPDATE keranjangproyek SET jumlah"))
      .map(({ values }) => [values[0], values[2]]),
    [
      [3, 11],
      [2, 12],
      [5, 13],
    ],
  );
  assert.deepEqual(
    transactionPool.statements
      .filter(({ query }) =>
        query.startsWith("INSERT INTO keranjangproyek_composite_item"),
      )
      .map(({ values }) => values.slice(1)),
    [
      [11, 0],
      [12, 1],
      [13, 2],
    ],
  );
});

test("replacement rolls back when selected groups are outside the requested scope", async () => {
  const transactionPool = createTransactionPool({
    compositeRows: [
      {
        id: 7,
        id_proyek: 99,
        versi: 3,
        instalasi: 0,
        id_subproyek: 4,
        jumlah: 2,
        sort_order: 0,
      },
    ],
  });

  await assert.rejects(
    replace(
      {
        id_proyek: 42,
        versi: 3,
        instalasi: 0,
        id_subproyek: 4,
        nama: "Gabungan baru",
        jumlah: 1,
        satuan: "set",
        selections,
        user: { id_karyawan: 2, rank: 20 },
        updated_by: 2,
      },
      transactionPool,
    ),
    /Transaction rolled back/,
  );
  assert.equal(transactionPool.committed, false);
  assert.equal(transactionPool.rolledBack, true);
  assert.equal(
    transactionPool.statements.some(({ query }) =>
      /^(DELETE FROM|INSERT INTO keranjangproyek_composite|UPDATE keranjangproyek SET jumlah)/.test(
        query,
      ),
    ),
    false,
  );
});

test("replacement rolls back when the user cannot edit the project", async () => {
  const transactionPool = createTransactionPool({ projectEmployee: 3 });

  await assert.rejects(
    replace(
      {
        id_proyek: 42,
        versi: 3,
        instalasi: 0,
        id_subproyek: 4,
        nama: "Gabungan baru",
        jumlah: 1,
        satuan: "set",
        selections,
        user: { id_karyawan: 2, rank: 30 },
        updated_by: 2,
      },
      transactionPool,
    ),
    /Transaction rolled back/,
  );
  assert.equal(transactionPool.committed, false);
  assert.equal(transactionPool.rolledBack, true);
  assert.equal(
    transactionPool.statements.some(({ query }) =>
      /^(DELETE FROM|INSERT INTO keranjangproyek_composite|UPDATE keranjangproyek SET jumlah)/.test(
        query,
      ),
    ),
    false,
  );
});

test("replacement rolls back partial writes if linking the new group fails", async () => {
  const transactionPool = createTransactionPool({
    failOnComponentInsert: true,
  });

  await assert.rejects(
    replace(
      {
        id_proyek: 42,
        versi: 3,
        instalasi: 0,
        id_subproyek: 4,
        nama: "Gabungan baru",
        jumlah: 1,
        satuan: "set",
        selections,
        user: { id_karyawan: 2, rank: 20 },
        updated_by: 2,
      },
      transactionPool,
    ),
    /Transaction rolled back/,
  );
  assert.equal(transactionPool.committed, false);
  assert.equal(transactionPool.rolledBack, true);
  assert.equal(
    transactionPool.statements.some(({ query }) =>
      query.startsWith("UPDATE keranjangproyek SET jumlah"),
    ),
    true,
  );
});
