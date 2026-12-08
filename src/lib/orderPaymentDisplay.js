const PAYMENT_METHODS_WITH_PICKUP_BALANCE = {
  Cash: "Due at pickup",
  "Pay at stall": "Due at pickup",
};

const PAYMENT_METHOD_LABELS = {
  Cash: "Cash at pickup",
  "Pay at stall": "Pay at pickup (cash)",
};

const PAYMENT_STATUS_LABELS = {
  Paid: "Paid",
  "Partially Refunded": "Partially refunded",
  Refunded: "Refunded",
  Failed: "Payment failed",
};

export function getOrderPaymentLabels(paymentMethod, paymentStatus) {
  const method = typeof paymentMethod === "string" && paymentMethod.trim()
    ? paymentMethod
    : "Unavailable";
  const methodLabel = PAYMENT_METHOD_LABELS[method] || method;

  let status = PAYMENT_STATUS_LABELS[paymentStatus];
  if (paymentStatus === "Pending") {
    status = method === "GCash (Xendit)"
      ? "Payment pending"
      : PAYMENT_METHODS_WITH_PICKUP_BALANCE[method] || "Payment pending";
  }

  return {
    method: methodLabel,
    status: status || "Status unavailable",
  };
}
