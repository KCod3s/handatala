import test from "node:test";
import assert from "node:assert/strict";
import { getOrderPaymentLabels } from "./orderPaymentDisplay.js";

test("queue payment labels distinguish online pending from pay-at-pickup orders", () => {
  assert.deepEqual(getOrderPaymentLabels("GCash (Xendit)", "Pending"), {
    method: "GCash (Xendit)",
    status: "Payment pending",
  });
  assert.deepEqual(getOrderPaymentLabels("Cash", "Pending"), {
    method: "Cash at pickup",
    status: "Due at pickup",
  });
  assert.deepEqual(getOrderPaymentLabels("Pay at stall", "Pending"), {
    method: "Pay at pickup (cash)",
    status: "Due at pickup",
  });
});

test("queue payment labels distinguish confirmed and refunded payments", () => {
  assert.deepEqual(getOrderPaymentLabels("GCash (Xendit)", "Paid"), {
    method: "GCash (Xendit)",
    status: "Paid",
  });
  assert.deepEqual(getOrderPaymentLabels("GCash (Xendit)", "Partially Refunded"), {
    method: "GCash (Xendit)",
    status: "Partially refunded",
  });
  assert.deepEqual(getOrderPaymentLabels("Cash", "Pending"), {
    method: "Cash at pickup",
    status: "Due at pickup",
  });
  assert.deepEqual(getOrderPaymentLabels(null, null), {
    method: "Unavailable",
    status: "Status unavailable",
  });
});
