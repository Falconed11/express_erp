import assert from "node:assert/strict";
import test from "node:test";
import jwt from "jsonwebtoken";
import {
  createAssignedRoleSelectionService,
  createCompanySwitchService,
  createRoleSwitchService,
} from "./role-switch.service.js";

const secret = "role-switch-test-secret";

const createUser = (overrides = {}) =>
  jwt.verify(
    jwt.sign(
      {
        id: 42,
        username: "superuser",
        id_karyawan: 9,
        id_perusahaan: 3,
        peran: "super",
        rank: 1,
        keteranganperan: "Super",
        can_switch_role: true,
        ...overrides,
      },
      secret,
      { expiresIn: "1h" },
    ),
    secret,
  );

const createService = ({ accountRole = "super", role = null } = {}) =>
  createRoleSwitchService({
    secret,
    getAccountRoleById: async () => accountRole,
    getRoleByName: async () => role,
  });

const createAssignedRoleService = ({
  roles = [
    { nama: "admin", rank: 2, keterangan: "Administrator" },
    { nama: "sales", rank: 5, keterangan: "Sales" },
  ],
} = {}) =>
  createAssignedRoleSelectionService({
    secret,
    getAssignedRoleOptions: async () => roles,
    getAssignedRoleByName: async (_userId, roleName) =>
      roles.find((role) => role.nama === roleName) ?? null,
  });

test("selects only an assigned role while preserving session claims and expiry", async () => {
  const user = createUser({
    peran: "admin",
    assigned_roles: ["admin", "sales"],
    requires_role_selection: true,
  });
  const service = createAssignedRoleService();

  const { token } = await service.select({ user, peran: "sales" });
  const selectedUser = jwt.verify(token, secret);

  assert.equal(selectedUser.id, user.id);
  assert.equal(selectedUser.peran, "sales");
  assert.equal(selectedUser.rank, 5);
  assert.equal(selectedUser.keteranganperan, "Sales");
  assert.deepEqual(selectedUser.assigned_roles, ["admin", "sales"]);
  assert.equal(selectedUser.requires_role_selection, false);
  assert.equal(selectedUser.can_switch_role, true);
  assert.equal(selectedUser.exp, user.exp);
});

test("rejects assigned-role selection for roles not assigned to the account", async () => {
  const service = createAssignedRoleService();

  await assert.rejects(
    service.select({ user: createUser(), peran: "owner" }),
    { statusCode: 403 },
  );
});

test("lists roles for the authenticated account and requires authentication", async () => {
  const service = createAssignedRoleService();

  assert.equal((await service.list({ user: createUser() })).length, 2);
  await assert.rejects(service.list({ user: null }), { statusCode: 401 });
});

test("switches role while preserving identity, company, and token expiry", async () => {
  const user = createUser();
  const service = createService({
    role: { nama: "admin", rank: 5, keterangan: "Administrator" },
  });

  const { token } = await service({ user, peran: "admin" });
  const switchedUser = jwt.verify(token, secret);

  assert.equal(switchedUser.id, user.id);
  assert.equal(switchedUser.username, user.username);
  assert.equal(switchedUser.id_karyawan, user.id_karyawan);
  assert.equal(switchedUser.id_perusahaan, user.id_perusahaan);
  assert.equal(switchedUser.peran, "admin");
  assert.equal(switchedUser.rank, 5);
  assert.equal(switchedUser.keteranganperan, "Administrator");
  assert.equal(switchedUser.can_switch_role, true);
  assert.equal(switchedUser.exp, user.exp);
});

test("rejects sessions without the signed super-switch capability", async () => {
  const service = createService();

  await assert.rejects(
    service({ user: createUser({ can_switch_role: false }), peran: "admin" }),
    { statusCode: 403 },
  );
});

const createCompanyService = ({
  companies = [{ id: 3, nama: "Company Three" }],
  selectableCompanies = companies,
} = {}) =>
  createCompanySwitchService({
    secret,
    getCompanyOptions: async () => selectableCompanies,
    getCompanyById: async (id) =>
      companies.find((company) => company.id === id),
  });

test("allows non-super users to switch company without granting role switching", async () => {
  const user = createUser({
    username: "employee",
    peran: "user",
    id_perusahaan: 1,
    can_switch_role: false,
  });
  const service = createCompanyService();

  const { token } = await service.switchCompany({
    user,
    id_perusahaan: "3",
  });
  const switchedUser = jwt.verify(token, secret);

  assert.equal(switchedUser.id, user.id);
  assert.equal(switchedUser.username, user.username);
  assert.equal(switchedUser.peran, user.peran);
  assert.equal(switchedUser.id_perusahaan, 3);
  assert.equal(switchedUser.can_switch_role, false);
  assert.equal(switchedUser.exp, user.exp);
});

test("rejects nonexistent companies and invalid company identifiers", async () => {
  const service = createCompanyService();

  await assert.rejects(
    service.switchCompany({ user: createUser(), id_perusahaan: 99 }),
    { statusCode: 404 },
  );
  await assert.rejects(
    service.switchCompany({ user: createUser(), id_perusahaan: "invalid" }),
    { statusCode: 400 },
  );
});

test("rejects switching to a non-main company when main companies are configured", async () => {
  const service = createCompanyService({
    companies: [
      { id: 1, nama: "Company One", is_main: false },
      { id: 3, nama: "Company Three", is_main: true },
    ],
    selectableCompanies: [{ id: 3, nama: "Company Three", is_main: true }],
  });

  await assert.rejects(
    service.switchCompany({ user: createUser(), id_perusahaan: 1 }),
    { statusCode: 403 },
  );
});

test("lists companies for any authenticated user", async () => {
  const companies = [{ id: 3, nama: "Company Three" }];
  const service = createCompanyService({ companies });
  const user = createUser({
    username: "employee",
    peran: "user",
    can_switch_role: false,
  });

  assert.deepEqual(await service.listCompanies({ user }), companies);
  await assert.rejects(service.listCompanies({ user: null }), {
    statusCode: 401,
  });
  await assert.rejects(
    service.switchCompany({ user: null, id_perusahaan: 3 }),
    { statusCode: 401 },
  );
});

test("rejects accounts that no longer have the stored super role", async () => {
  const service = createService({ accountRole: "admin" });

  await assert.rejects(service({ user: createUser(), peran: "admin" }), {
    statusCode: 403,
  });
});

test("rejects an unknown target role", async () => {
  const service = createService();

  await assert.rejects(service({ user: createUser(), peran: "missing" }), {
    statusCode: 404,
  });
});

test("requires a target role", async () => {
  const service = createService();

  await assert.rejects(service({ user: createUser(), peran: " " }), {
    statusCode: 400,
  });
});
