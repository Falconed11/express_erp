const assert = require("node:assert/strict");
const test = require("node:test");
const { pool } = require("./db.2.0.0.cjs");
const customer = require("./customer.cjs");

test("Sales ownership requires a matching, non-null creator", () => {
  assert.equal(customer.isCreatedBy({ created_by: 12 }, "12"), true);
  assert.equal(customer.isCreatedBy({ created_by: null }, 12), false);
  assert.equal(customer.isCreatedBy({ created_by: 7 }, 12), false);
  assert.equal(customer.isCreatedBy(undefined, 12), false);
});

test("Sales may edit only their own unverified institutions", () => {
  assert.equal(
    customer.canSalesEditUnverified({ created_by: 12, verified: 0 }, "12"),
    true,
  );
  assert.equal(
    customer.canSalesEditUnverified({ created_by: 12, verified: "0" }, 12),
    true,
  );
  assert.equal(
    customer.canSalesEditUnverified({ created_by: 12, verified: 1 }, 12),
    false,
  );
  assert.equal(
    customer.canSalesEditUnverified({ created_by: 7, verified: 0 }, 12),
    false,
  );
  assert.equal(
    customer.canSalesEditUnverified({ created_by: 12 }, 12),
    false,
  );
});

test("only highroles manage verification; Sales may request inactive data", () => {
  assert.equal(customer.canManageVerified("owner"), true);
  assert.equal(customer.canManageVerified("super"), true);
  assert.equal(customer.canManageVerified("sales"), false);
  assert.equal(customer.canManageVerified("admin"), false);
  assert.equal(customer.canViewInactive("sales"), true);
  assert.equal(customer.canViewInactive("admin"), false);
});

test("only highroles may choose verification when creating an institution", () => {
  assert.equal(customer.canSetVerifiedOnCreate("owner", 1), true);
  assert.equal(customer.canSetVerifiedOnCreate("super", 0), true);
  assert.equal(customer.canSetVerifiedOnCreate("sales", undefined), true);
  assert.equal(customer.canSetVerifiedOnCreate("sales", 0), false);
  assert.equal(customer.verifiedForCreator("owner", true), 1);
  assert.equal(customer.verifiedForCreator("owner", false), 0);
  assert.equal(customer.verifiedForCreator("sales", 1), 0);
});

test("institution creation persists its trusted creator id", async (t) => {
  let inserted;
  const originalExecute = pool.execute;
  pool.execute = async (sql, values) => {
    inserted = { sql, values };
    return [{ insertId: 31 }];
  };
  t.after(() => {
    pool.execute = originalExecute;
  });

  await customer.create({
    nama: "New Institution",
    swasta: "1",
    kota: "Jakarta",
    created_by: 12,
    updated_by: 12,
  });

  assert.match(inserted.sql, /created_by/);
  assert.deepEqual(inserted.values.slice(-2), [12, 0]);
});

test("institution list results include creator ownership", async (t) => {
  const originalExecute = pool.execute;
  pool.execute = async (sql) => {
    assert.match(sql, /i\.created_by/);
    assert.match(sql, /i\.verified/);
    return [[{ id: 31, created_by: 12, verified: 0 }]];
  };
  t.after(() => {
    pool.execute = originalExecute;
  });

  const [instansi] = await customer.list({ id: 31 });
  assert.equal(instansi.created_by, 12);
  assert.equal(instansi.verified, 0);
});

test("customer updates include verification and guard Sales updates atomically", async (t) => {
  const updates = [];
  const originalExecute = pool.execute;
  pool.execute = async (sql, values) => {
    updates.push({ sql, values });
    return [{ affectedRows: 1 }];
  };
  t.after(() => {
    pool.execute = originalExecute;
  });

  await customer.update({ id: 31, verified: 1 });
  await customer.update({
    id: 31,
    nama: "Updated Institution",
    salesOwnerId: 12,
  });

  assert.match(updates[0].sql, /verified=\?/);
  assert.deepEqual(updates[0].values, [1, 31]);
  assert.match(updates[1].sql, /WHERE id = \? AND created_by = \? AND verified = 0/);
  assert.deepEqual(updates[1].values, ["Updated Institution", 31, 12]);
});
