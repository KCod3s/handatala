import { useCallback, useEffect, useRef, useState } from "react";
import { money } from "../../lib/helpers";

function amount(value) {
  return money(Number(value) || 0);
}

export default function SettlementSimulationPage({ notify }) {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [simulating, setSimulating] = useState(false);
  const notifyRef = useRef(notify);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/settlements");
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not load settlements.");
      setSummary(data);
    } catch (err) {
      notifyRef.current(err.message || "Could not load settlements.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    notifyRef.current = notify;
  }, [notify]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const simulate = async () => {
    if (!window.confirm(
      "Create a simulated daily payout batch? This records the demo ledger only and moves no real money."
    )) {
      return;
    }
    setSimulating(true);
    try {
      const response = await fetch("/api/settlements/simulate", { method: "POST" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not simulate settlements.");
      setSummary(data.summary);
      notifyRef.current(data.created
        ? `Simulated payout batch #${data.batchId} created. No money was transferred.`
        : "No positive stall balance is ready to simulate.");
    } catch (err) {
      notifyRef.current(err.message || "Could not simulate settlements.");
    } finally {
      setSimulating(false);
    }
  };

  const hasPayout = summary?.balances?.some((stall) => Number(stall.simulated_payout) > 0);

  return (
    <section>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="eyebrow">MASTER ADMIN</span>
          <h1 className="text-2xl md:text-[27px] font-bold tracking-[-.8px] my-[7px]">
            Settlement simulation
          </h1>
          <p className="text-muted text-xs">
            Preview confirmed Xendit sales and simulate daily stall payouts.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => {
              setLoading(true);
              refresh();
            }}
            disabled={loading}
            className="btn btn-outline"
          >
            Refresh
          </button>
          <button
            onClick={simulate}
            disabled={loading || simulating || !hasPayout}
            className="btn btn-green disabled:opacity-50"
          >
            {simulating ? "Simulating…" : "Simulate daily distribution"}
          </button>
        </div>
      </div>

      <div className="mb-4 rounded-lg border border-[#e7d8a8] bg-[#fff9e8] px-4 py-3 text-xs">
        <strong>Simulation only — no real money is moved.</strong>
        <div className="mt-1">
          Only confirmed GCash/Xendit orders are included. Cash and pay-at-stall orders are
          excluded because this app does not record when those payments are received.
          Xendit fees and platform commissions are not deducted. This screen never calls a
          payout API; customer checkout still uses the Xendit mode configured on the server.
          Orders with a pending or review-required refund are held out of the preview.
        </div>
      </div>

      <div className="bg-white border border-line rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-line">
          <h2 className="text-sm font-bold text-green-dark">Available balances</h2>
          <p className="text-[11px] text-muted mt-1">
            Refunds are deducted from the affected stall. Negative balances carry forward.
          </p>
        </div>
        {loading ? (
          <div className="p-5 text-xs text-muted">Loading settlement preview…</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="bg-[#f7faf7] text-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">Stall</th>
                  <th className="px-4 py-3 font-semibold">Unsettled sales</th>
                  <th className="px-4 py-3 font-semibold">Refunds</th>
                  <th className="px-4 py-3 font-semibold">Net balance</th>
                  <th className="px-4 py-3 font-semibold">Simulated payout</th>
                  <th className="px-4 py-3 font-semibold">Carry forward</th>
                </tr>
              </thead>
              <tbody>
                {summary?.balances?.map((stall) => (
                  <tr key={stall.stall_id} className="border-t border-line">
                    <td className="px-4 py-3 font-bold">{stall.stall_name}</td>
                    <td className="px-4 py-3">{amount(stall.gross_sales)}</td>
                    <td className="px-4 py-3">{amount(stall.refunds)}</td>
                    <td className="px-4 py-3 font-bold">{amount(stall.net_due)}</td>
                    <td className="px-4 py-3 text-green-dark font-bold">
                      {amount(stall.simulated_payout)}
                    </td>
                    <td className="px-4 py-3 text-[#9a5600]">
                      {amount(stall.carry_forward)}
                    </td>
                  </tr>
                ))}
                {!summary?.balances?.length && (
                  <tr>
                    <td colSpan="6" className="px-4 py-6 text-center text-muted">
                      No stalls found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="mt-5 bg-white border border-line rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-line">
          <h2 className="text-sm font-bold text-green-dark">Recent simulated batches</h2>
        </div>
        {!summary?.batches?.length ? (
          <div className="p-5 text-xs text-muted">No simulated batches yet.</div>
        ) : (
          <div className="divide-y divide-line">
            {summary.batches.map((batch) => (
              <div key={batch.batch_id} className="px-4 py-4">
                <div className="flex flex-wrap justify-between gap-2 text-xs">
                  <strong>Batch #{batch.batch_id} · Simulation</strong>
                  <span className="text-muted">
                    {new Date(batch.created_at).toLocaleString()}
                  </span>
                </div>
                <div className="mt-3 grid gap-2">
                  {batch.lines.map((line) => (
                    <div
                      key={`${batch.batch_id}-${line.stall_name}`}
                      className="flex flex-wrap justify-between gap-2 text-[11px]"
                    >
                      <span>{line.stall_name}</span>
                      <span>
                        Net {amount(line.net_due)} · Simulated payout{" "}
                        <strong>{amount(line.simulated_payout)}</strong>
                        {Number(line.carry_forward) < 0 &&
                          ` · carried ${amount(line.carry_forward)}`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
