export function parseManagedAccountUpdate(body = {}) {
  const role = ["admin", "stall_admin", "staff"].includes(body.role)
    ? body.role
    : null;
  if (!role) return null;
  if (role === "admin") return { role, stallId: null };

  const stallId = Number(body.stallId);
  if (!Number.isInteger(stallId) || stallId <= 0) return null;
  return { role, stallId };
}

export function canRemoveMasterAdminAccess(masterAdminCount, targetIsActive) {
  return !targetIsActive ||
    (Number.isInteger(masterAdminCount) && masterAdminCount > 1);
}
