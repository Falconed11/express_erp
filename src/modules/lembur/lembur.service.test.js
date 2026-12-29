import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createLemburService,
  validateLemburInput,
} from "./lembur.service.js";
import { createJenisLemburService } from "./jenis-lembur.service.js";

const manager = { peran: "owner", id_karyawan: 7 };
const validPayload = {
  id_karyawan: 2,
  id_proyek: "",
  id_jenis_lembur: 3,
  start_at: "2026-12-11T08:30",
  end_at: "2026-12-11T10:00",
  upah_per_jam: 125000,
  keterangan: "Maintenance",
};

test("Overtime payload accepts optional projects and normalizes timestamps", () => {
  const result = validateLemburInput(validPayload);
  assert.equal(result.id_proyek, null);
  assert.equal(result.start_at, "2026-12-11 08:30:00");
  assert.equal(result.end_at, "2026-12-11 10:00:00");
  assert.equal(result.upah_per_jam, 125000);
});

test("Overtime payload rejects invalid or non-positive time ranges", () => {
  assert.throws(
    () =>
      validateLemburInput({
        ...validPayload,
        start_at: "2026-02-30T08:00",
      }),
    { statusCode: 400 },
  );
  assert.throws(
    () =>
      validateLemburInput({
        ...validPayload,
        end_at: validPayload.start_at,
      }),
    { statusCode: 400 },
  );
});

test("Overtime listing validates the date range and returns whole-filter aggregates", async () => {
  let receivedFilters;
  const aggregateResult = {
    items: [{ id: 11 }],
    total: 14,
    summary: { total_hours: 19.5, total_wages: 2437500 },
  };
  const service = createLemburService({
    list: async (filters) => {
      receivedFilters = filters;
      return aggregateResult;
    },
  });

  const result = await service.list({
    user: manager,
    from: "2026-12-01",
    to: "2026-12-31",
    limit: "25",
    offset: "0",
  });
  assert.equal(receivedFilters.from, "2026-12-01");
  assert.equal(receivedFilters.idKaryawan, null);
  assert.equal(receivedFilters.limit, 25);
  assert.deepEqual(result, aggregateResult);

  await assert.rejects(
    service.list({
      user: manager,
      from: "2026-12-31",
      to: "2026-12-01",
    }),
    { statusCode: 400 },
  );
});

test("Overtime listing allows admins", async () => {
  const service = createLemburService({
    list: async () => ({
      items: [],
      total: 0,
      summary: { total_hours: 0, total_wages: 0 },
    }),
  });

  const result = await service.list({ user: { peran: "admin" } });

  assert.equal(result.total, 0);
});

test("Overtime listing supports all, multiple, and no selected employees", async () => {
  const received = [];
  const service = createLemburService({
    list: async (filters) => {
      received.push(filters.idKaryawan);
      return { items: [], total: 0, summary: { total_hours: 0, total_wages: 0 } };
    },
  });

  await service.list({ user: manager, id_karyawan: "2,7,2" });
  await service.list({ user: manager, id_karyawan: "__none__" });
  assert.deepEqual(received, [[2, 7], []]);

  await assert.rejects(
    service.list({ user: manager, id_karyawan: "2,invalid" }),
    { statusCode: 400 },
  );
});

test("Overtime mutations enforce manager access and active types", async () => {
  const inserted = [];
  const model = {
    employeeExists: async () => true,
    projectExists: async () => true,
    getActiveType: async () => ({ id: 3, upah_per_jam: 85000 }),
    create: async (data) => {
      inserted.push(data);
      return data;
    },
  };
  const service = createLemburService(model);
  await service.create(validPayload, manager);
  assert.equal(inserted[0].created_by, manager.id_karyawan);
  assert.equal(inserted[0].id_proyek, null);
  assert.equal(inserted[0].upah_per_jam, 125000);
  await service.create({ ...validPayload, upah_per_jam: "" }, manager);
  assert.equal(inserted[1].upah_per_jam, 85000);

  await assert.rejects(
    service.create(validPayload, { peran: "sales", id_karyawan: 2 }),
    { statusCode: 403 },
  );

  const inactiveTypeService = createLemburService({
    ...model,
    getActiveType: async () => null,
  });
  await assert.rejects(
    inactiveTypeService.create(validPayload, manager),
    { statusCode: 400 },
  );
});

test("Editing an entry preserves its wage snapshot when its type is inactive", async () => {
  let updated;
  const service = createLemburService({
    getById: async () => ({
      id: 11,
      id_jenis_lembur: 3,
      upah_per_jam: "90000.00",
    }),
    getTypeById: async () => ({
      id: 3,
      aktif: 0,
      upah_per_jam: "95000.00",
    }),
    employeeExists: async () => true,
    projectExists: async () => true,
    update: async (_id, data) => {
      updated = data;
      return data;
    },
  });
  await service.update(
    11,
    { ...validPayload, upah_per_jam: "" },
    manager,
  );
  assert.equal(updated.upah_per_jam, 90000);
});

test("Overtime type wages are validated and in-use types cannot be deleted", async () => {
  let created;
  const model = {
    create: async (payload) => {
      created = payload;
      return { insertId: 5 };
    },
    isInUse: async () => true,
    destroy: async () => ({ affectedRows: 1 }),
  };
  const service = createJenisLemburService(model);
  await service.create({ nama: "Malam", upah_per_jam: "95000" });
  assert.equal(created.upah_per_jam, 95000);

  await assert.rejects(
    service.create({ nama: "Invalid", upah_per_jam: -1 }),
    { statusCode: 400 },
  );
  await assert.rejects(
    service.destroy(5),
    { statusCode: 409 },
  );
});
