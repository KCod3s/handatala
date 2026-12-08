function toCents(amount) {
  const cents = Math.round(Number(amount) * 100);
  if (!Number.isSafeInteger(cents)) {
    throw new Error("Settlement amount is outside the supported range");
  }
  return cents;
}

function fromCents(cents) {
  return Number((cents / 100).toFixed(2));
}

async function insertEntry(conn, { entryKey, orderId, stallId, type, amountCents }) {
  await conn.query(
    `INSERT INTO simulated_settlement_entries
       (entry_key, order_id, stall_id, entry_type, amount)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE entry_key = VALUES(entry_key)`,
    [entryKey, orderId, stallId, type, fromCents(amountCents)]
  );
  const [existing] = await conn.query(
    `SELECT order_id, stall_id, entry_type, amount
     FROM simulated_settlement_entries
     WHERE entry_key = ? FOR UPDATE`,
    [entryKey]
  );
  if (
    !existing.length ||
    existing[0].order_id !== orderId ||
    Number(existing[0].stall_id) !== Number(stallId) ||
    existing[0].entry_type !== type ||
    toCents(existing[0].amount) !== amountCents
  ) {
    throw new Error(`Settlement ledger entry ${entryKey} does not match its source`);
  }
}

export async function syncSettlementLedger(conn) {
  const [orders] = await conn.query(
    `SELECT DISTINCT o.order_id
     FROM orders o
     JOIN payments p ON p.order_id = o.order_id
     WHERE o.payment_method = 'GCash (Xendit)'
       AND o.payment_status IN ('Paid', 'Partially Refunded', 'Refunded')
       AND p.status IN ('Success', 'Partially Refunded', 'Refunded')`
  );
  if (!orders.length) return;

  const orderIds = orders.map((order) => order.order_id);
  const placeholders = orderIds.map(() => "?").join(", ");
  const [sales] = await conn.query(
    `SELECT order_id, stall_id, SUM(quantity * unit_price) AS amount
     FROM order_items
     WHERE order_id IN (${placeholders})
     GROUP BY order_id, stall_id
     ORDER BY order_id, stall_id`,
    orderIds
  );
  const salesByOrder = new Map();
  for (const sale of sales) {
    const stallSales = salesByOrder.get(sale.order_id) || new Map();
    stallSales.set(Number(sale.stall_id), toCents(sale.amount));
    salesByOrder.set(sale.order_id, stallSales);
    await insertEntry(conn, {
      entryKey: `sale:${sale.order_id}:${sale.stall_id}`,
      orderId: sale.order_id,
      stallId: sale.stall_id,
      type: "Sale",
      amountCents: toCents(sale.amount),
    });
  }

  const [refunds] = await conn.query(
    `SELECT refund_attempt_id, order_id, stall_id, amount
     FROM order_refunds
     WHERE order_id IN (${placeholders}) AND status = 'Succeeded'
     ORDER BY order_id, refund_attempt_id`,
    orderIds
  );
  const remainingByOrder = new Map(
    [...salesByOrder].map(([orderId, stallSales]) => [
      orderId,
      new Map(stallSales),
    ])
  );

  for (const refund of refunds) {
    const remaining = remainingByOrder.get(refund.order_id);
    if (!remaining) {
      throw new Error(`Refund ${refund.refund_attempt_id} has no matching stall sales`);
    }

    const refundCents = toCents(refund.amount);
    if (refundCents <= 0) {
      throw new Error(`Refund ${refund.refund_attempt_id} has an invalid amount`);
    }

    if (refund.stall_id != null) {
      const stallId = Number(refund.stall_id);
      const stallBalance = remaining.get(stallId);
      if (stallBalance == null || refundCents > stallBalance) {
        throw new Error(`Refund ${refund.refund_attempt_id} exceeds its stall's sales`);
      }
      remaining.set(stallId, stallBalance - refundCents);
      await insertEntry(conn, {
        entryKey: `refund:${refund.refund_attempt_id}:${stallId}`,
        orderId: refund.order_id,
        stallId,
        type: "Refund",
        amountCents: -refundCents,
      });
      continue;
    }

    const outstandingCents = [...remaining.values()].reduce((sum, value) => sum + value, 0);
    if (refundCents !== outstandingCents) {
      throw new Error(
        `Full refund ${refund.refund_attempt_id} does not match the order's remaining stall balances`
      );
    }
    for (const [stallId, stallBalance] of remaining) {
      if (stallBalance <= 0) continue;
      await insertEntry(conn, {
        entryKey: `refund:${refund.refund_attempt_id}:${stallId}`,
        orderId: refund.order_id,
        stallId,
        type: "Refund",
        amountCents: -stallBalance,
      });
      remaining.set(stallId, 0);
    }
  }
}

async function getPendingEntries(conn, { lock = false } = {}) {
  const [entries] = await conn.query(
    `SELECT ledger_entry_id, stall_id, amount
     FROM simulated_settlement_entries
     WHERE batch_id IS NULL
       AND NOT EXISTS (
         SELECT 1 FROM order_refunds r
         WHERE r.order_id = simulated_settlement_entries.order_id
           AND r.status IN ('Pending', 'Review')
       )
     ORDER BY stall_id, ledger_entry_id${lock ? " FOR UPDATE" : ""}`
  );
  return entries;
}

function summarizeEntries(entries) {
  const byStall = new Map();
  for (const entry of entries) {
    const stallId = Number(entry.stall_id);
    const summary = byStall.get(stallId) || {
      stall_id: stallId,
      gross_sales: 0,
      refunds: 0,
      net_due: 0,
      simulated_payout: 0,
      carry_forward: 0,
      entry_ids: [],
    };
    const amountCents = toCents(entry.amount);
    if (amountCents >= 0) summary.gross_sales += amountCents;
    else summary.refunds += -amountCents;
    summary.net_due += amountCents;
    summary.entry_ids.push(Number(entry.ledger_entry_id));
    byStall.set(stallId, summary);
  }

  return [...byStall.values()].map((summary) => ({
    ...summary,
    gross_sales: fromCents(summary.gross_sales),
    refunds: fromCents(summary.refunds),
    net_due: fromCents(summary.net_due),
    simulated_payout: fromCents(Math.max(summary.net_due, 0)),
    carry_forward: fromCents(Math.min(summary.net_due, 0)),
  }));
}

export async function getSettlementPreview(conn) {
  const [stalls] = await conn.query(
    "SELECT stall_id, name FROM stalls ORDER BY name"
  );
  const entries = await getPendingEntries(conn);
  const balances = summarizeEntries(entries);
  const balanceByStall = new Map(balances.map((balance) => [balance.stall_id, balance]));
  const [batches] = await conn.query(
    `SELECT batch_id, created_at
     FROM simulated_settlement_batches
     ORDER BY batch_id DESC
     LIMIT 10`
  );

  let batchLines = [];
  if (batches.length) {
    const batchIds = batches.map((batch) => batch.batch_id);
    const placeholders = batchIds.map(() => "?").join(", ");
    [batchLines] = await conn.query(
      `SELECT line.batch_id, line.stall_id, stall.name AS stall_name,
              line.gross_sales, line.refunds, line.net_due,
              line.simulated_payout, line.carry_forward
       FROM simulated_settlement_batch_lines line
       JOIN stalls stall ON stall.stall_id = line.stall_id
       WHERE line.batch_id IN (${placeholders})
       ORDER BY line.batch_id DESC, stall.name`,
      batchIds
    );
  }

  return {
    simulationOnly: true,
    balances: stalls.map((stall) => {
      const balance = balanceByStall.get(Number(stall.stall_id));
      return {
        stall_id: Number(stall.stall_id),
        stall_name: stall.name,
        gross_sales: balance?.gross_sales || 0,
        refunds: balance?.refunds || 0,
        net_due: balance?.net_due || 0,
        simulated_payout: balance?.simulated_payout || 0,
        carry_forward: balance?.carry_forward || 0,
      };
    }),
    batches: batches.map((batch) => ({
      batch_id: Number(batch.batch_id),
      created_at: batch.created_at,
      lines: batchLines
        .filter((line) => Number(line.batch_id) === Number(batch.batch_id))
        .map((line) => ({
          stall_name: line.stall_name,
          gross_sales: Number(line.gross_sales),
          refunds: Number(line.refunds),
          net_due: Number(line.net_due),
          simulated_payout: Number(line.simulated_payout),
          carry_forward: Number(line.carry_forward),
        })),
    })),
  };
}

export async function simulateSettlementBatch(conn, userId) {
  await syncSettlementLedger(conn);
  const entries = await getPendingEntries(conn, { lock: true });
  const lines = summarizeEntries(entries);
  if (!lines.some((line) => line.net_due > 0)) {
    return { created: false, lines };
  }

  const [batchResult] = await conn.query(
    "INSERT INTO simulated_settlement_batches (created_by) VALUES (?)",
    [userId]
  );
  const batchId = Number(batchResult.insertId);
  for (const line of lines) {
    await conn.query(
      `INSERT INTO simulated_settlement_batch_lines
         (batch_id, stall_id, gross_sales, refunds, net_due,
          simulated_payout, carry_forward)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        batchId,
        line.stall_id,
        line.gross_sales,
        line.refunds,
        line.net_due,
        line.simulated_payout,
        line.carry_forward,
      ]
    );
    if (line.net_due >= 0) {
      await conn.query(
        `UPDATE simulated_settlement_entries
         SET batch_id = ?
         WHERE batch_id IS NULL AND stall_id = ?
           AND ledger_entry_id IN (${line.entry_ids.map(() => "?").join(", ")})`,
        [batchId, line.stall_id, ...line.entry_ids]
      );
    }
  }

  return { created: true, batchId, lines };
}
