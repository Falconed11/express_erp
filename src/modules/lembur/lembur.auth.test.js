import assert from "node:assert/strict";
import { test } from "node:test";
import { requireLemburManager } from "./lembur.auth.js";

test("Lembur manager access includes admin, owner, and super", () => {
  for (const peran of ["admin", "owner", "super"]) {
    let nextCalled = false;
    const response = {
      status() {
        assert.fail(`Unexpected denial for ${peran}`);
      },
      json() {
        assert.fail(`Unexpected denial for ${peran}`);
      },
    };

    requireLemburManager(
      { user: { peran } },
      response,
      () => {
        nextCalled = true;
      },
    );

    assert.equal(nextCalled, true);
  }
});

test("Lembur manager access still denies non-manager roles", () => {
  let nextCalled = false;
  let statusCode;
  let body;
  const response = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(value) {
      body = value;
      return this;
    },
  };

  requireLemburManager(
    { user: { peran: "sales" } },
    response,
    () => {
      nextCalled = true;
    },
  );

  assert.equal(nextCalled, false);
  assert.equal(statusCode, 403);
  assert.equal(body.success, false);
});
