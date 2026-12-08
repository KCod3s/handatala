import test from "node:test";
import assert from "node:assert/strict";
import { matchesCustomerOrderFilter } from "./customerOrderFilters.js";

test("per-stall filters match mixed orders by their stall statuses", () => {
  const order = {
    status: "Preparing",
    stall_statuses: [
      { status: "Preparing" },
      { status: "Ready for pickup" },
    ],
  };

  assert.equal(matchesCustomerOrderFilter(order, "In progress"), true);
  assert.equal(matchesCustomerOrderFilter(order, "Ready for pickup"), true);
  assert.equal(matchesCustomerOrderFilter(order, "Completed"), false);
});

test("completed requires every stall to be completed", () => {
  assert.equal(
    matchesCustomerOrderFilter(
      {
        status: "Completed",
        stall_statuses: [
          { status: "Completed" },
          { status: "Cancelled" },
        ],
      },
      "Completed"
    ),
    false
  );
});

test("cancelled includes orders with a cancelled stall", () => {
  assert.equal(
    matchesCustomerOrderFilter(
      {
        status: "Preparing",
        stall_statuses: [
          { status: "Cancelled" },
          { status: "Preparing" },
        ],
      },
      "Cancelled"
    ),
    true
  );
});

test("pending payment takes precedence over stall fulfillment statuses", () => {
  const order = {
    status: "Pending payment",
    stall_statuses: [{ status: "Preparing" }],
  };

  assert.equal(matchesCustomerOrderFilter(order, "Pending payment"), true);
  assert.equal(matchesCustomerOrderFilter(order, "In progress"), false);
});

test("legacy orders without stall statuses use their overall status", () => {
  assert.equal(
    matchesCustomerOrderFilter({ status: "Ready for pickup" }, "Ready for pickup"),
    true
  );
});
