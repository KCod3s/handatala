import test from "node:test";
import assert from "node:assert/strict";
import {
  completeRefundedOrder,
  completeRefundedStall,
} from "./orderRefunds.js";

test("finalizing an already refunded order does not restore inventory twice", async () => {
  const statements = [];
  const conn = {
    async query(sql) {
      statements.push(sql);
      return [[{ order_status: "Cancelled", payment_status: "Refunded" }]];
    },
  };

  await completeRefundedOrder(conn, { orderId: "order-1", reason: "Cancelled" });
  assert.equal(statements.length, 1);
});

test("finalizing a partial stall refund cancels and restores only that stall once", async () => {
  const statements = [];
  let stallStatus = "Preparing";
  const conn = {
    async query(sql, params) {
      statements.push({ sql, params });
      if (sql.includes("SELECT order_status FROM stall_order_statuses")) {
        return sql.includes("AND stall_id = ?")
          ? [[{ order_status: stallStatus }]]
          : [[{ order_status: stallStatus }, { order_status: "Ready for pickup" }]];
      }
      if (sql.includes("SELECT item_id, quantity FROM order_items")) {
        return [[{ item_id: 7, quantity: 2 }]];
      }
      if (sql.includes("SELECT o.total_amount, COALESCE(SUM(r.amount)")) {
        return [[{ total_amount: "100.00", refunded_amount: "25.00" }]];
      }
      if (sql.includes("UPDATE stall_order_statuses")) {
        stallStatus = "Cancelled";
      }
      return [{ affectedRows: 1 }];
    },
  };

  const input = {
    orderId: "order-1",
    stallId: 3,
    reason: "Out of stock",
  };
  await completeRefundedStall(conn, input);
  await completeRefundedStall(conn, input);

  assert.equal(
    statements.filter(({ sql }) => sql.includes("UPDATE inventory SET quantity")).length,
    1
  );
  assert.equal(
    statements.filter(({ sql }) => sql.includes("UPDATE stall_order_statuses")).length,
    1
  );
  assert.ok(
    statements.some(({ sql, params }) =>
      sql.includes("UPDATE orders") && params.includes("Partially Refunded")
    )
  );
  assert.ok(
    statements.some(({ sql, params }) =>
      sql.includes("UPDATE payments") && params.includes("Partially Refunded")
    )
  );
});
