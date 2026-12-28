import test from "node:test";
import assert from "node:assert/strict";
import {
  createAuditLogService,
  normalizeAuditLogFilters,
} from "./audit-log.service.js";
import { createAuditLogController } from "./audit-log.controller.js";

test("normalizes audit filters and applies server pagination defaults", () => {
  assert.deepEqual(
    normalizeAuditLogFilters({
      operation_name: ["UPDATE_PRODUK"],
      entity: "produk",
      changed_by: "12",
      date_from: "2026-12-01",
      date_to: "2026-12-28",
      page: "2",
      pageSize: "50",
    }),
    {
      operation_name: ["UPDATE_PRODUK"],
      entity: "produk",
      changed_by: 12,
      date_from: "2026-12-01",
      date_to: "2026-12-28",
      page: 2,
      pageSize: 50,
    },
  );

  assert.deepEqual(normalizeAuditLogFilters(), {
    operation_name: [],
    entity: "",
    changed_by: null,
    date_from: "",
    date_to: "",
    page: 1,
    pageSize: 25,
  });
});

test("normalizes time-of-day audit filters", () => {
  const filters = normalizeAuditLogFilters({
    date_from: "2026-12-28T09:30:15",
    date_to: "2026-12-28 09:45:30",
  });

  assert.equal(filters.date_from, "2026-12-28 09:30:15");
  assert.equal(filters.date_to, "2026-12-28 09:45:30");
  assert.throws(
    () =>
      normalizeAuditLogFilters({
        date_from: "2026-12-28T10:00",
        date_to: "2026-12-28T09:59",
      }),
    /Tanggal mulai tidak boleh setelah tanggal akhir/,
  );
  assert.throws(
    () => normalizeAuditLogFilters({ date_from: "2026-12-28T25:00:00" }),
    /tanggal atau waktu yang valid/,
  );
});

test("normalizes multiple operation filters", () => {
  const filters = normalizeAuditLogFilters({
    operation_name: [
      "UPDATE_PRODUK",
      " DELETE_PRODUK ",
      "UPDATE_PRODUK",
    ],
  });

  assert.deepEqual(filters.operation_name, [
    "UPDATE_PRODUK",
    "DELETE_PRODUK",
  ]);
});

test("rejects invalid audit filters and bounds page size", () => {
  assert.throws(
    () => normalizeAuditLogFilters({ page: "0" }),
    /Halaman harus berupa bilangan bulat positif/,
  );
  assert.throws(
    () => normalizeAuditLogFilters({ pageSize: "101" }),
    /maksimal 100/,
  );
  assert.throws(
    () => normalizeAuditLogFilters({ entity: "produk; DROP" }),
    /Jenis entitas tidak valid/,
  );
  assert.throws(
    () => normalizeAuditLogFilters({ date_from: "2026-02-30" }),
    /tanggal YYYY-MM-DD yang valid/,
  );
  assert.throws(
    () =>
      normalizeAuditLogFilters({
        date_from: "2026-12-20",
        date_to: "2026-12-19",
      }),
    /Tanggal mulai tidak boleh setelah tanggal akhir/,
  );
});

test("passes normalized filters to the audit repository", async () => {
  let receivedFilters;
  const service = createAuditLogService({
    async list(filters) {
      receivedFilters = filters;
      return { items: [] };
    },
  });

  const result = await service.list({ entity: "attendance_record" });
  assert.equal(receivedFilters.entity, "attendance_record");
  assert.equal(receivedFilters.page, 1);
  assert.equal(receivedFilters.pageSize, 25);
  assert.deepEqual(
    result.operationGroups.find((group) => group.entity === "produk"),
    {
      entity: "produk",
      operationNames: ["UPDATE_PRODUK", "DELETE_PRODUK"],
    },
  );
  assert.deepEqual(result.operationNames, [
    "UPDATE_PRODUK",
    "DELETE_PRODUK",
    "CREATE_ATTENDANCE",
    "CORRECT_ATTENDANCE",
  ]);
});

test("restricts the audit-log controller to owner and super", async () => {
  let serviceCalled = false;
  let statusCode;
  let responseBody;
  const controller = createAuditLogController({
    async list() {
      serviceCalled = true;
      return { items: [] };
    },
  });
  const response = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(body) {
      responseBody = body;
      return this;
    },
  };

  await controller.list(
    { user: { peran: "admin" }, query: {} },
    response,
    () => assert.fail("next should not be called"),
  );

  assert.equal(statusCode, 403);
  assert.equal(responseBody.success, false);
  assert.equal(serviceCalled, false);
});
