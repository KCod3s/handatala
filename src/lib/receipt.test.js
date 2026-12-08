import test from "node:test";
import assert from "node:assert/strict";
import { groupReceiptItems } from "./receipt.js";

test("receipt items are grouped by stall with cent-accurate subtotals", () => {
  const groups = groupReceiptItems([
    { stall: "Noodle Stall", name: "Pancit", subtotal: "50.10" },
    { stall: "Rice Stall", name: "Rice meal", subtotal: "75.00" },
    { stall: "Noodle Stall", name: "Soup", subtotal: "15.25" },
  ]);

  assert.deepEqual(
    groups.map(({ stallName, items, subtotal }) => [
      stallName,
      items.map((item) => item.name),
      subtotal,
    ]),
    [
      ["Noodle Stall", ["Pancit", "Soup"], 65.35],
      ["Rice Stall", ["Rice meal"], 75],
    ]
  );
});
