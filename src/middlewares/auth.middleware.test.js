import assert from "node:assert/strict";
import test from "node:test";
import jwt from "jsonwebtoken";
import { createVerifyToken } from "./auth.middleware.js";

const secret = "auth-middleware-test-secret";

const createToken = (overrides = {}) =>
  jwt.sign(
    {
      id: 42,
      username: "old-username",
      id_karyawan: 9,
      peran: "sales",
      rank: 99,
      can_switch_role: false,
      ...overrides,
    },
    secret,
    { expiresIn: "1h" },
  );

const createResponse = () => ({
  statusCode: null,
  body: null,
  status(statusCode) {
    this.statusCode = statusCode;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

const createContext = (overrides = {}) => ({
  account: {
    id: 42,
    username: "current-username",
    idKaryawan: 12,
    primaryRole: "admin",
  },
  assignedRoles: ["admin", "sales"],
  activeRole: {
    name: "sales",
    rank: 5,
    description: "Sales",
  },
  ...overrides,
});

test("refreshes role and account claims from current authorization data", async () => {
  const middleware = createVerifyToken({
    loadAuthContext: async () => createContext(),
    getSecret: () => secret,
  });
  const req = {
    headers: { authorization: `Bearer ${createToken()}` },
    cookies: {},
  };
  const res = createResponse();
  let nextCalled = false;

  await middleware(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(req.user.username, "current-username");
  assert.equal(req.user.id_karyawan, 12);
  assert.equal(req.user.rank, 5);
  assert.deepEqual(req.user.assigned_roles, ["admin", "sales"]);
});

test("rejects a token whose active role is no longer assigned", async () => {
  const middleware = createVerifyToken({
    loadAuthContext: async () =>
      createContext({ assignedRoles: ["admin"] }),
    getSecret: () => secret,
  });
  const req = {
    headers: { authorization: `Bearer ${createToken()}` },
    cookies: {},
  };
  const res = createResponse();
  let nextCalled = false;

  await middleware(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
});

test("allows a current super account to use its role-switch token", async () => {
  const middleware = createVerifyToken({
    loadAuthContext: async () =>
      createContext({
        account: {
          id: 42,
          username: "current-username",
          idKaryawan: 12,
          primaryRole: "super",
        },
        assignedRoles: ["super"],
        activeRole: {
          name: "admin",
          rank: 2,
          description: "Administrator",
        },
      }),
    getSecret: () => secret,
  });
  const req = {
    headers: {
      authorization: `Bearer ${createToken({ can_switch_role: true })}`,
    },
    cookies: {},
  };
  const res = createResponse();
  let nextCalled = false;

  await middleware(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(req.user.peran, "admin");
  assert.equal(req.user.can_switch_role, true);
});

test("rejects a stale super token after the account loses super access", async () => {
  const middleware = createVerifyToken({
    loadAuthContext: async () =>
      createContext({
        assignedRoles: ["admin"],
        activeRole: {
          name: "super",
          rank: 1,
          description: "Super",
        },
      }),
    getSecret: () => secret,
  });
  const req = {
    headers: {
      authorization: `Bearer ${createToken({
        peran: "super",
        can_switch_role: true,
      })}`,
    },
    cookies: {},
  };
  const res = createResponse();
  let nextCalled = false;

  await middleware(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
});
