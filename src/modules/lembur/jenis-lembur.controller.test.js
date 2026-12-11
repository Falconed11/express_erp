import assert from "node:assert/strict";
import { test } from "node:test";
import { createJenisLemburController } from "./jenis-lembur.controller.js";

test("Overtime type list keeps the standard CRUD array response shape", async () => {
  const rows = [{ id: 1, nama: "Malam", upah_per_jam: "95000.00" }];
  const controller = createJenisLemburController({
    getAll: async () => rows,
  });
  const response = {
    statusCode: 200,
    status(statusCode) {
      this.statusCode = statusCode;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  await controller.getAll(
    { query: { limit: "10" }, user: { peran: "owner" } },
    response,
    (error) => {
      throw error;
    },
  );

  assert.deepEqual(response.body.data, rows);
});
