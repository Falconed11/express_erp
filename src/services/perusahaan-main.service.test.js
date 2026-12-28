import assert from "node:assert/strict";
import test from "node:test";
import {
  createPerusahaanMainService,
  createPublicCompanyOptionsService,
} from "./perusahaan.service.js";

test("public company options contain only IDs and names", async () => {
  const service = createPublicCompanyOptionsService({
    getOptions: async () => [
      { id: 12, nama: "Company Twelve", is_main: 1, alamat: "Private address" },
      { id: 13, nama: "Company Thirteen", is_main: 1, alamat: "Private address" },
    ],
  });

  assert.deepEqual(await service(), [
    { id: 12, nama: "Company Twelve" },
    { id: 13, nama: "Company Thirteen" },
  ]);
});

test("allows high-rank users to update the main-company flag", async () => {
  const updates = [];
  const service = createPerusahaanMainService({
    setMain: async (...args) => {
      updates.push(args);
      return { id: args[0], is_main: args[1] };
    },
  });

  const result = await service.updateMain({
    id: "12",
    is_main: true,
    user: { rank: "20" },
  });

  assert.deepEqual(result, { id: 12, is_main: true });
  assert.deepEqual(updates, [[12, true]]);
});

test("rejects users without high-rank permission", async () => {
  const service = createPerusahaanMainService({
    setMain: async () => assert.fail("Must not update"),
  });

  await assert.rejects(
    service.updateMain({
      id: 12,
      is_main: true,
      user: { rank: 21 },
    }),
    { statusCode: 403 },
  );
  await assert.rejects(
    service.updateMain({
      id: 12,
      is_main: true,
      user: { rank: null },
    }),
    { statusCode: 403 },
  );
});

test("rejects invalid company IDs and main flags", async () => {
  const service = createPerusahaanMainService({
    setMain: async () => assert.fail("Must not update"),
  });
  const user = { rank: 10 };

  await assert.rejects(
    service.updateMain({ id: "invalid", is_main: true, user }),
    { statusCode: 400 },
  );
  await assert.rejects(
    service.updateMain({ id: 12, is_main: "maybe", user }),
    { statusCode: 400 },
  );
});
