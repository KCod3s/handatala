import test from "node:test";
import assert from "node:assert/strict";
import { orderBelongsToAuthenticatedUser } from "./orderOwnership.js";

test("orders may only be created for the authenticated account", () => {
  assert.equal(
    orderBelongsToAuthenticatedUser(
      { user: "student@example.com" },
      { email: "STUDENT@example.com" }
    ),
    true
  );
  assert.equal(
    orderBelongsToAuthenticatedUser(
      { user: "other@example.com" },
      { email: "student@example.com" }
    ),
    false
  );
  assert.equal(orderBelongsToAuthenticatedUser({}, { email: "student@example.com" }), false);
});
