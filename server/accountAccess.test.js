import test from "node:test";
import assert from "node:assert/strict";
import { canRemoveMasterAdminAccess, parseManagedAccountUpdate } from "./accountAccess.js";

test("managed account roles require stalls except for master admins", () => {
  assert.deepEqual(parseManagedAccountUpdate({ role: "admin", stallId: 3 }), {
    role: "admin",
    stallId: null,
  });
  assert.deepEqual(parseManagedAccountUpdate({ role: "stall_admin", stallId: "2" }), {
    role: "stall_admin",
    stallId: 2,
  });
  assert.deepEqual(parseManagedAccountUpdate({ role: "staff", stallId: 1 }), {
    role: "staff",
    stallId: 1,
  });
  assert.equal(parseManagedAccountUpdate({ role: "customer", stallId: 1 }), null);
  assert.equal(parseManagedAccountUpdate({ role: "staff", stallId: null }), null);
});

test("master admin access can only be removed when another active master admin remains", () => {
  assert.equal(canRemoveMasterAdminAccess(1, true), false);
  assert.equal(canRemoveMasterAdminAccess(2, true), true);
  assert.equal(canRemoveMasterAdminAccess(1, false), true);
});
