import test from "node:test";
import assert from "node:assert/strict";
import { isForAccount, restoreQueuedOrder } from "./accountOrders.js";

test("account ownership comparison is case-insensitive and rejects missing owners", () => {
  assert.equal(isForAccount({ user: "Student@Example.com" }, "student@example.com"), true);
  assert.equal(isForAccount({ user: "other@example.com" }, "student@example.com"), false);
  assert.equal(isForAccount({}, "student@example.com"), false);
});

test("queued orders can be restored without changing their saved order data", () => {
  const row = {
    idempotencyKey: "local-key",
    createdAt: 123,
    orderData: {
      user: "student@example.com",
      payment: "GCash (Xendit)",
      items: [],
    },
  };
  const restored = restoreQueuedOrder(row);

  assert.equal(restored.id, "LOCAL-local-key");
  assert.equal(restored.status, "Pending payment");
  assert.equal(restored._queued, true);
  assert.equal(row.orderData.id, undefined);
});
