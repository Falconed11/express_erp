import assert from "node:assert/strict";
import test from "node:test";
import repository from "../repositories/operasional-produksi.repository.js";
import router from "./operasional-produksi.routes.js";

const listHandler = router.stack.find(
  ({ route }) => route?.path === "/",
).route.stack[0].handle;

test("does not expose legacy operational record mutations", () => {
  const hasMutationRoute = router.stack.some(
    ({ route }) =>
      route?.methods?.post || route?.methods?.put || route?.methods?.delete,
  );

  assert.equal(hasMutationRoute, false);
});

const invokeList = async ({ query = {}, user }) => {
  const response = {
    statusCode: 200,
    body: undefined,
    status(statusCode) {
      this.statusCode = statusCode;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  const errors = [];

  await listHandler({ query, user }, response, (error) => errors.push(error));

  return { response, errors };
};

test("lists the authenticated user's company records without a project ID", async (t) => {
  const rows = [{ id: 1, id_proyek: 12 }];
  const listForCompany = t.mock.method(
    repository,
    "listForCompany",
    async () => rows,
  );

  const { response, errors } = await invokeList({
    user: { id_perusahaan: 42 },
  });

  assert.deepEqual(errors, []);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, rows);
  assert.equal(listForCompany.mock.calls[0].arguments[0], 42);
});

test("filters and paginates company records using validated database filters", async (t) => {
  const result = { data: [{ id_jurnal: 7 }], total: 26 };
  const listForCompanyPage = t.mock.method(
    repository,
    "listForCompanyPage",
    async () => result,
  );

  const { response, errors } = await invokeList({
    query: {
      limit: "25",
      offset: "25",
      startDate: "2026-12-01",
      endDate: "2026-12-21",
      jenis: "Non-Stok",
      groupBy: "project",
      id_proyek_filter: "4704",
    },
    user: { id_perusahaan: 42 },
  });

  assert.deepEqual(errors, []);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, result);
  assert.deepEqual(listForCompanyPage.mock.calls[0].arguments, [
    42,
    {
      limit: 25,
      offset: 25,
      startDate: "2026-12-01",
      endDate: "2026-12-21 23:59:59.999",
      jenis: "Non-Stok",
      groupBy: "project",
      idProyekFilter: 4704,
    },
  ]);
});

test("rejects invalid company page filters before querying the repository", async (t) => {
  const listForCompanyPage = t.mock.method(
    repository,
    "listForCompanyPage",
  );

  const { response, errors } = await invokeList({
    query: {
      limit: "101",
      offset: "0",
      startDate: "2026-02-31",
    },
    user: { id_perusahaan: 42 },
  });

  assert.deepEqual(errors, []);
  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.body, {
    message: "limit (1-100) dan offset (bilangan bulat non-negatif) wajib diisi",
  });
  assert.equal(listForCompanyPage.mock.callCount(), 0);
});

test("rejects invalid date ranges before querying the repository", async (t) => {
  const listForCompanyPage = t.mock.method(
    repository,
    "listForCompanyPage",
  );

  const { response, errors } = await invokeList({
    query: {
      limit: "25",
      offset: "0",
      startDate: "2026-02-31",
    },
    user: { id_perusahaan: 42 },
  });

  assert.deepEqual(errors, []);
  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.body, {
    message: "Format periode harus YYYY-MM-DD",
  });
  assert.equal(listForCompanyPage.mock.callCount(), 0);
});

test("rejects an unsupported grouping mode before querying the repository", async (t) => {
  const listForCompanyPage = t.mock.method(
    repository,
    "listForCompanyPage",
  );

  const { response, errors } = await invokeList({
    query: {
      limit: "25",
      offset: "0",
      groupBy: "vendor",
    },
    user: { id_perusahaan: 42 },
  });

  assert.deepEqual(errors, []);
  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.body, {
    message: "Pengelompokan harus none atau project",
  });
  assert.equal(listForCompanyPage.mock.callCount(), 0);
});

test("validates the selected project filter before querying the repository", async (t) => {
  const listForCompanyPage = t.mock.method(
    repository,
    "listForCompanyPage",
  );

  const { response, errors } = await invokeList({
    query: {
      limit: "25",
      offset: "0",
      id_proyek_filter: "-1",
    },
    user: { id_perusahaan: 42 },
  });

  assert.deepEqual(errors, []);
  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.body, {
    message: "Proyek tidak valid",
  });
  assert.equal(listForCompanyPage.mock.callCount(), 0);
});

test("preserves project-specific listing when a project ID is supplied", async (t) => {
  const rows = [{ id: 1, id_proyek: 12 }];
  const list = t.mock.method(repository, "list", async () => rows);
  const listForCompany = t.mock.method(
    repository,
    "listForCompany",
    async () => [],
  );

  const { response, errors } = await invokeList({
    query: { id_proyek: "12" },
    user: { id_perusahaan: 42 },
  });

  assert.deepEqual(errors, []);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, rows);
  assert.equal(list.mock.calls[0].arguments[0], "12");
  assert.equal(listForCompany.mock.callCount(), 0);
});

test("rejects company-wide listing when the user has no company", async (t) => {
  const listForCompany = t.mock.method(repository, "listForCompany");

  const { response, errors } = await invokeList({ user: {} });

  assert.deepEqual(errors, []);
  assert.equal(response.statusCode, 403);
  assert.deepEqual(response.body, {
    message: "Perusahaan pengguna tidak ditemukan",
  });
  assert.equal(listForCompany.mock.callCount(), 0);
});
