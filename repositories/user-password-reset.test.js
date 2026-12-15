import assert from "node:assert/strict";
import test from "node:test";
import userRepository from "./user.cjs";

test("only super can reset a non-super account without the current password", () => {
  assert.equal(
    userRepository.canResetPasswordWithoutCurrentPassword("super", "admin"),
    true,
  );
  assert.equal(
    userRepository.canResetPasswordWithoutCurrentPassword("super", "super"),
    false,
  );
  assert.equal(
    userRepository.canResetPasswordWithoutCurrentPassword("owner", "admin"),
    false,
  );
});
