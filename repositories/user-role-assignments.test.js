import assert from "node:assert/strict";
import test from "node:test";
import userRepository from "./user.cjs";

test("adds the primary role to the assigned roles and deduplicates extras", () => {
  assert.deepEqual(
    userRepository.normalizeAssignedRoles(["sales", " admin ", "sales"], "admin"),
    ["admin", "sales"],
  );
  assert.deepEqual(
    userRepository.normalizeAssignedRoles(undefined, "owner"),
    ["owner"],
  );
  assert.deepEqual(
    userRepository.normalizeAssignedRoles([], "super"),
    ["super"],
  );
});

test("rejects invalid role assignments", () => {
  assert.throws(
    () => userRepository.normalizeAssignedRoles([""], "admin"),
    /Daftar peran tambahan tidak valid/,
  );
  assert.throws(
    () => userRepository.normalizeAssignedRoles(["a".repeat(21)], "admin"),
    /Daftar peran tambahan tidak valid/,
  );
  assert.throws(
    () => userRepository.normalizeAssignedRoles(["super", "admin"], "super"),
    /Akun super hanya dapat memiliki satu peran/,
  );
  assert.throws(
    () => userRepository.normalizeAssignedRoles(["super", "admin"], "admin"),
    /Akun super hanya dapat memiliki satu peran/,
  );
});

test("only allows assigned roles below the authenticated actor's rank", () => {
  const actor = { id: 8, rank: 2 };

  assert.doesNotThrow(() =>
    userRepository.assertRoleRanksAllowed([{ nama: "sales", rank: 5 }], actor),
  );
  assert.throws(
    () =>
      userRepository.assertRoleRanksAllowed(
        [{ nama: "owner", rank: 2 }],
        actor,
      ),
    /Anda tidak memiliki izin/,
  );
  assert.throws(
    () => userRepository.assertRoleRanksAllowed([{ nama: "sales", rank: 5 }]),
    /Autentikasi pengguna tidak valid/,
  );
});

test("rank-checks a privileged primary role without additional roles", async () => {
  const connection = {
    execute: async () => [[{ nama: "super", rank: 1 }]],
  };

  await assert.rejects(
    userRepository.assertAssignedRolesExist(connection, ["super"], {
      id: 8,
      rank: 2,
    }),
    /Anda tidak memiliki izin untuk menetapkan peran ini/,
  );
});

