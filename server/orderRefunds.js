import { aggregateStallOrderStatuses } from "./orderAccess.js";

export async function completeRefundedOrder(conn, { orderId, reason }) {
  const [orders] = await conn.query(
    "SELECT order_status, payment_status FROM orders WHERE order_id = ? FOR UPDATE",
    [orderId]
  );
  if (!orders.length) throw new Error("Refunded order was not found");
  if (orders[0].order_status === "Cancelled" && orders[0].payment_status === "Refunded") {
    return;
  }

  const [stallOrders] = await conn.query(
    `SELECT stall_id, order_status FROM stall_order_statuses
     WHERE order_id = ? FOR UPDATE`,
    [orderId]
  );
  if (!stallOrders.length || stallOrders.some((stall) => stall.order_status === "Completed")) {
    throw new Error("Cannot finish refund cancellation for this order's stall statuses");
  }

  const activeStalls = stallOrders
    .filter((stall) => stall.order_status !== "Cancelled")
    .map((stall) => stall.stall_id);
  if (activeStalls.length) {
    const placeholders = activeStalls.map(() => "?").join(", ");
    const [items] = await conn.query(
      `SELECT item_id, quantity FROM order_items
       WHERE order_id = ? AND stall_id IN (${placeholders})`,
      [orderId, ...activeStalls]
    );
    for (const item of items) {
      await conn.query(
        "UPDATE inventory SET quantity = quantity + ? WHERE item_id = ?",
        [item.quantity, item.item_id]
      );
      await conn.query(
        `UPDATE menu_items m
         JOIN inventory i ON i.item_id = m.item_id
         SET m.stock_quantity = i.quantity
         WHERE m.item_id = ?`,
        [item.item_id]
      );
    }
  }

  await conn.query(
    `UPDATE stall_order_statuses
     SET order_status = 'Cancelled', cancel_reason = ?
     WHERE order_id = ?`,
    [reason, orderId]
  );
  await conn.query(
    `UPDATE orders
     SET order_status = 'Cancelled', payment_status = 'Refunded', cancel_reason = ?
     WHERE order_id = ?`,
    [reason, orderId]
  );
  await conn.query(
    "UPDATE payments SET status = 'Refunded' WHERE order_id = ?",
    [orderId]
  );
}

export async function completeRefundedStall(conn, { orderId, stallId, reason }) {
  const [stallRows] = await conn.query(
    `SELECT order_status FROM stall_order_statuses
     WHERE order_id = ? AND stall_id = ? FOR UPDATE`,
    [orderId, stallId]
  );
  if (!stallRows.length) throw new Error("Refunded stall ticket was not found");

  if (stallRows[0].order_status !== "Cancelled") {
    if (stallRows[0].order_status === "Completed") {
      throw new Error("Cannot finish a refund for a completed stall ticket");
    }

    const [items] = await conn.query(
      `SELECT item_id, quantity FROM order_items
       WHERE order_id = ? AND stall_id = ?`,
      [orderId, stallId]
    );
    for (const item of items) {
      await conn.query(
        "UPDATE inventory SET quantity = quantity + ? WHERE item_id = ?",
        [item.quantity, item.item_id]
      );
      await conn.query(
        `UPDATE menu_items m
         JOIN inventory i ON i.item_id = m.item_id
         SET m.stock_quantity = i.quantity
         WHERE m.item_id = ?`,
        [item.item_id]
      );
    }

    await conn.query(
      `UPDATE stall_order_statuses
       SET order_status = 'Cancelled', cancel_reason = ?
       WHERE order_id = ? AND stall_id = ?`,
      [reason, orderId, stallId]
    );
  }

  const [statusRows] = await conn.query(
    `SELECT order_status FROM stall_order_statuses
     WHERE order_id = ? FOR UPDATE`,
    [orderId]
  );
  const overallStatus = aggregateStallOrderStatuses(
    statusRows.map((row) => row.order_status)
  );
  const [refundRows] = await conn.query(
    `SELECT o.total_amount, COALESCE(SUM(r.amount), 0) AS refunded_amount
     FROM orders o
     LEFT JOIN order_refunds r
       ON r.order_id = o.order_id AND r.status = 'Succeeded'
     WHERE o.order_id = ?
     GROUP BY o.order_id, o.total_amount`,
    [orderId]
  );
  if (!refundRows.length) throw new Error("Refunded order was not found");

  const fullyRefunded =
    Number(refundRows[0].refunded_amount) >= Number(refundRows[0].total_amount);
  const paymentStatus = fullyRefunded ? "Refunded" : "Partially Refunded";
  await conn.query(
    `UPDATE orders
     SET order_status = ?,
         payment_status = ?,
         cancel_reason = CASE WHEN ? = 'Cancelled' THEN ? ELSE cancel_reason END
     WHERE order_id = ?`,
    [overallStatus, paymentStatus, overallStatus, reason, orderId]
  );
  await conn.query(
    "UPDATE payments SET status = ? WHERE order_id = ?",
    [paymentStatus, orderId]
  );
}
