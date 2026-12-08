export function orderBelongsToAuthenticatedUser(order, user) {
  return (
    typeof order?.user === "string" &&
    typeof user?.email === "string" &&
    order.user.trim().toLowerCase() === user.email.trim().toLowerCase()
  );
}
