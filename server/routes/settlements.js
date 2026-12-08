import { Router } from "express";
import { pool } from "../db.js";
import { requireRole } from "../middleware/auth.js";
import {
  getSettlementPreview,
  simulateSettlementBatch,
  syncSettlementLedger,
} from "../settlementSimulator.js";

const router = Router();

router.get("/", requireRole("admin"), async (_req, res) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await syncSettlementLedger(conn);
    const summary = await getSettlementPreview(conn);
    await conn.commit();
    return res.json(summary);
  } catch (err) {
    await conn.rollback();
    console.error("[settlements] preview failed:", err);
    return res.status(500).json({ error: "Could not load simulated settlements" });
  } finally {
    conn.release();
  }
});

router.post("/simulate", requireRole("admin"), async (req, res) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await simulateSettlementBatch(conn, req.authUser.user_id);
    const summary = await getSettlementPreview(conn);
    await conn.commit();
    const lines = result.lines.map(({ entry_ids: _entryIds, ...line }) => line);
    return res.json({
      simulationOnly: true,
      ...result,
      lines,
      summary,
    });
  } catch (err) {
    await conn.rollback();
    console.error("[settlements] batch simulation failed:", err);
    return res.status(500).json({
      error: "Could not simulate settlement. Review the paid orders and refunds before retrying.",
    });
  } finally {
    conn.release();
  }
});

export default router;
