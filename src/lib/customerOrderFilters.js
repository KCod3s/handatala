export const CUSTOMER_ORDER_FILTERS = [
  "All",
  "Pending payment",
  "In progress",
  "Ready for pickup",
  "Completed",
  "Cancelled",
];

export function matchesCustomerOrderFilter(order, filter) {
  if (filter === "All") return true;

  const statuses = Array.isArray(order.stall_statuses)
    ? order.stall_statuses.map((stall) => stall.status)
    : [];
  const hasStallStatuses = statuses.length > 0;

  if (order.status === "Pending payment") {
    return filter === "Pending payment";
  }

  if (filter === "Pending payment") {
    return order.status === "Pending payment";
  }

  if (filter === "In progress") {
    return hasStallStatuses
      ? statuses.includes("Preparing")
      : order.status === "Preparing";
  }

  if (filter === "Ready for pickup") {
    return hasStallStatuses
      ? statuses.includes("Ready for pickup")
      : order.status === "Ready for pickup";
  }

  if (filter === "Completed") {
    return hasStallStatuses
      ? statuses.every((status) => status === "Completed")
      : order.status === "Completed";
  }

  if (filter === "Cancelled") {
    return order.status === "Cancelled" || statuses.includes("Cancelled");
  }

  return false;
}
