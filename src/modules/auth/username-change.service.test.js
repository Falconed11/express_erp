import assert from "node:assert/strict";
import test from "node:test";
import jwt from "jsonwebtoken";
import { buildDuplicateUsername } from "../../../migrations/20261210130000_enforce_unique_usernames.js";
import { createUsernameChangeService } from "./username-change.service.js";

const secret = "username-change-test-secret";

const createUser = () =>
  jwt.verify(
    jwt.sign(
      {
        id: 42,
        username: "old-name",
        id_karyawan: 9,
        id_perusahaan: 3,
        peran: "admin",
        rank: 5,
        can_switch_role: true,
      },
      secret,
      { expiresIn: "1h" },
    ),
    secret,
  );

test("changes username while preserving the active session context and expiry", async () => {
  const user = createUser();
  const service = createUsernameChangeService({
    secret,
    changeUsername: async ({ id, username, currentPassword }) => {
      assert.equal(id, user.id);
      assert.equal(username, "new-name");
      assert.equal(currentPassword, "current-password");
      return { username };
    },
  });

  const { token, username } = await service({
    user,
    username: "new-name",
    currentPassword: "current-password",
  });
  const updatedUser = jwt.verify(token, secret);

  assert.equal(username, "new-name");
  assert.equal(updatedUser.id, user.id);
  assert.equal(updatedUser.username, "new-name");
  assert.equal(updatedUser.id_perusahaan, user.id_perusahaan);
  assert.equal(updatedUser.peran, user.peran);
  assert.equal(updatedUser.rank, user.rank);
  assert.equal(updatedUser.can_switch_role, user.can_switch_role);
  assert.equal(updatedUser.exp, user.exp);
});

test("rejects a username change without an authenticated user", async () => {
  const service = createUsernameChangeService({
    secret,
    changeUsername: async () => assert.fail("must not update without a user"),
  });

  await assert.rejects(
    service({ user: null, username: "new-name", currentPassword: "secret" }),
    { statusCode: 401 },
  );
});

test("duplicate username suffixes fit the database column and remain deterministic", () => {
  const username = "a".repeat(40);

  const firstCandidate = buildDuplicateUsername(username, 27);
  const nextCandidate = buildDuplicateUsername(username, 27, 1);

  assert.equal(Array.from(firstCandidate).length, 32);
  assert.equal(firstCandidate.endsWith("_27"), true);
  assert.equal(Array.from(nextCandidate).length, 32);
  assert.equal(nextCandidate.endsWith("_27_1"), true);
});
