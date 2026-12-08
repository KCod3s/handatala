import test from "node:test";
import assert from "node:assert/strict";
import { simulateSettlementBatch } from "./settlementSimulator.js";

test("simulated batches allocate sales once and carry post-payout refunds forward", async () => {
  const state = {
    orders: [{ order_id: "order-1" }],
    sales: [
      { order_id: "order-1", stall_id: 1, amount: "60.00" },
      { order_id: "order-1", stall_id: 2, amount: "40.00" },
    ],
    refunds: [
      {
        refund_attempt_id: 1,
        order_id: "order-1",
        stall_id: 1,
        amount: "10.00",
      },
    ],
    pendingRefunds: [],
    entries: [],
    batches: [],
    lines: [],
    nextEntryId: 1,
  };
  const conn = {
    async query(sql, params = []) {
      if (sql.includes("SELECT DISTINCT o.order_id") && sql.includes("FROM orders o")) {
        return [state.orders];
      }
      if (sql.includes("SELECT order_id, stall_id, SUM(quantity * unit_price)")) {
        return [state.sales];
      }
      if (sql.includes("SELECT refund_attempt_id, order_id, stall_id, amount")) {
        return [state.refunds];
      }
      if (sql.includes("ON DUPLICATE KEY UPDATE entry_key")) {
        const [entryKey, orderId, stallId, entryType, amount] = params;
        if (!state.entries.some((entry) => entry.entry_key === entryKey)) {
          state.entries.push({
            ledger_entry_id: state.nextEntryId++,
            entry_key: entryKey,
            order_id: orderId,
            stall_id: stallId,
            entry_type: entryType,
            amount: String(amount),
            batch_id: null,
          });
        }
        return [{ affectedRows: 1 }];
      }
      if (sql.includes("SELECT order_id, stall_id, entry_type, amount")) {
        return [
          state.entries.filter((entry) => entry.entry_key === params[0]),
        ];
      }
      if (sql.includes("SELECT ledger_entry_id, stall_id, amount")) {
        return [
          state.entries.filter(
            (entry) =>
              entry.batch_id == null &&
              (!sql.includes("NOT EXISTS") ||
                !state.pendingRefunds.includes(entry.order_id))
          ),
        ];
      }
      if (sql.includes("INSERT INTO simulated_settlement_batches")) {
        const batchId = state.batches.length + 1;
        state.batches.push({ batch_id: batchId, user_id: params[0] });
        return [{ insertId: batchId }];
      }
      if (sql.includes("INSERT INTO simulated_settlement_batch_lines")) {
        state.lines.push(params);
        return [{ affectedRows: 1 }];
      }
      if (sql.includes("UPDATE simulated_settlement_entries")) {
        const [batchId, stallId, ...entryIds] = params;
        for (const entry of state.entries) {
          if (entry.stall_id === stallId && entryIds.includes(entry.ledger_entry_id)) {
            entry.batch_id = batchId;
          }
        }
        return [{ affectedRows: entryIds.length }];
      }
      throw new Error(`Unexpected settlement query: ${sql}`);
    },
  };

  const firstBatch = await simulateSettlementBatch(conn, 9);
  assert.equal(firstBatch.created, true);
  assert.deepEqual(
    firstBatch.lines.map(({ stall_id, net_due, simulated_payout }) => [
      stall_id,
      net_due,
      simulated_payout,
    ]),
    [[1, 50, 50], [2, 40, 40]]
  );
  assert.equal(state.entries.length, 3);

  state.refunds.push({
    refund_attempt_id: 2,
    order_id: "order-1",
    stall_id: null,
    amount: "90.00",
  });
  const refundOnly = await simulateSettlementBatch(conn, 9);
  assert.equal(refundOnly.created, false);
  assert.deepEqual(
    refundOnly.lines.map(({ stall_id, net_due, carry_forward }) => [
      stall_id,
      net_due,
      carry_forward,
    ]),
    [[1, -50, -50], [2, -40, -40]]
  );

  state.orders.push({ order_id: "order-2" });
  state.sales.push({
    order_id: "order-2",
    stall_id: 1,
    amount: "100.00",
  });
  state.pendingRefunds.push("order-2");
  const heldBatch = await simulateSettlementBatch(conn, 9);
  assert.equal(heldBatch.created, false);
  assert.equal(state.batches.length, 1);

  state.pendingRefunds = [];
  const recoveryBatch = await simulateSettlementBatch(conn, 9);
  assert.equal(recoveryBatch.created, true);
  assert.deepEqual(
    recoveryBatch.lines.map(({ stall_id, net_due, simulated_payout, carry_forward }) => [
      stall_id,
      net_due,
      simulated_payout,
      carry_forward,
    ]),
    [[1, 50, 50, 0], [2, -40, 0, -40]]
  );
  assert.equal(state.batches.length, 2);
});
