import assert from "node:assert/strict";
import test from "node:test";
import { requireProjectDeleteRole } from "./project-delete.middleware.js";

const createResponse = () => ({
  statusCode: null,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

test("allows owner and super to delete projects", () => {
  for (const peran of ["owner", "super"]) {
    const response = createResponse();
    let nextCalled = false;

    requireProjectDeleteRole(
      { user: { peran } },
      response,
      () => {
        nextCalled = true;
      },
    );

    assert.equal(nextCalled, true);
    assert.equal(response.statusCode, null);
  }
});

test("rejects other roles from deleting projects", () => {
  for (const peran of ["admin", "head-sales", "sales"]) {
    const response = createResponse();
    let nextCalled = false;

    requireProjectDeleteRole(
      { user: { peran } },
      response,
      () => {
        nextCalled = true;
      },
    );

    assert.equal(nextCalled, false);
    assert.equal(response.statusCode, 403);
    assert.equal(
      response.body.message,
      "Hanya owner atau super yang dapat menghapus proyek.",
    );
  }
});
