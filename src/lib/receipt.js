export function groupReceiptItems(items = []) {
  const groups = new Map();

  for (const item of items) {
    const stallName = item.stall || "Other";
    let group = groups.get(stallName);
    if (!group) {
      group = { stallName, items: [], subtotalCents: 0 };
      groups.set(stallName, group);
    }

    group.items.push(item);
    group.subtotalCents += Math.round(Number(item.subtotal) * 100);
  }

  return [...groups.values()].map(({ subtotalCents, ...group }) => ({
    ...group,
    subtotal: subtotalCents / 100,
  }));
}
