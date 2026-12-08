export function isForAccount(order, email) {
  return (
    typeof order?.user === "string" &&
    typeof email === "string" &&
    order.user.trim().toLowerCase() === email.trim().toLowerCase()
  );
}

export function restoreQueuedOrder(row) {
  const order = row.orderData;
  return {
    ...order,
    id: `LOCAL-${row.idempotencyKey}`,
    idempotencyKey: row.idempotencyKey,
    status: order.payment === "GCash (Xendit)"
      ? "Pending payment"
      : order.status || "Preparing",
    payment_status: "Pending",
    createdAt: order.createdAt || row.createdAt,
    _queued: true,
  };
}
