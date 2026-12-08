import { money, statusClass } from "../../lib/helpers";
import { getOrderPaymentLabels } from "../../lib/orderPaymentDisplay";

const STATUSES = ["Preparing", "Ready for pickup", "Completed"];

export default function OrderCard({
  order,
  onDragStart,
  onDragEnd,
  onStatusChange,
  onCancel,
  currentUserRole,
  isDragging,
}) {
  const displayId = order.tracking_id || order.id;
  const customerName = order.customer_name || order.customer || "Customer";
  const dateStr = order.created_at ? new Date(order.created_at).toLocaleString() : order.createdAt;
  const currentStatus = order.status || order.order_status;
  const paymentStatus = order.payment_status;
  const paymentLabels = getOrderPaymentLabels(
    order.payment_method || order.payment,
    paymentStatus
  );
  const paymentStatusClass = paymentStatus === "Paid"
    ? "status-green"
    : ["Failed", "Refunded"].includes(paymentStatus)
      ? "bg-[#fdf2f2] text-[#b13434]"
      : ["Pending", "Partially Refunded"].includes(paymentStatus)
        ? "bg-[#fff7e6] text-[#8a5a00]"
        : "bg-[#f2f4f3] text-muted";
  const isPaidXendit =
    order.payment_method === "GCash (Xendit)" &&
    ["Paid", "Partially Refunded"].includes(order.payment_status);
  const refundPending = order.refund_status === "Pending";
  const refundNeedsReview = order.refund_status === "Review";
  const canCancel =
    !isPaidXendit || ["admin", "stall_admin"].includes(currentUserRole);
  
  const items = order.items || []; 

  const handleCancel = () => {
    if (
      isPaidXendit &&
      !window.confirm(
        currentUserRole === "admin"
          ? "This will refund the remaining Xendit balance and cancel every stall ticket in the order. Continue?"
          : "This will refund this stall's items and cancel only this stall's ticket. Continue?"
      )
    ) {
      return;
    }
    const reason = window.prompt(
      "Enter cancellation reason (e.g., Out of stock):", 
      "Out of stock"
    );
    if (reason !== null) { 
      onCancel(displayId, reason);
    }
  };

  return (
    <article
      draggable={currentStatus !== "Cancelled" && !refundPending && !refundNeedsReview}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", displayId);
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      className={`bg-white border border-line rounded-[11px] p-[13px] min-w-0 transition hover:shadow-[0_6px_18px_rgba(15,65,30,.10)] hover:-translate-y-px ${
        isDragging ? "opacity-45" : ""
      } ${currentStatus === "Cancelled" ? "border-[#f0dada] opacity-75" : "cursor-grab"}`}
    >
      <div className="flex justify-between gap-2 items-start mb-2">
        <div>
          <strong className={`text-[11px] ${currentStatus === "Cancelled" ? "text-[#b13434]" : "text-green-dark"}`}>
            {displayId}
          </strong>
          <small className="block text-muted text-[9px] mt-1">{dateStr}</small>
        </div>
        <span className={`status-pill ${currentStatus === "Cancelled" ? "bg-[#fdf2f2] text-[#b13434]" : statusClass(currentStatus)}`}>
          {currentStatus}
        </span>
      </div>
      
      <div className="text-[9.5px] text-[#59665d] my-[6px]">
        <strong>{customerName}</strong>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-1.5 my-2 text-[9px]">
        <span className="text-[#59665d]">
          Payment: <strong>{paymentLabels.method}</strong>
        </span>
        <span className={`status-pill ${paymentStatusClass}`}>
          {paymentLabels.status}
        </span>
      </div>
      
      <div className="bg-[#f7fbf8] rounded-lg p-2 text-[10px] leading-[1.7] text-[#5b685f]">
        {items.map((i, idx) => (
          <div key={idx}>
            {i.quantity || i.qty} × {i.name || "Item"}
            <span className="float-right">{money((i.quantity || i.qty) * (i.unit_price || i.price))}</span>
            {i.stall && <small className="block text-muted">{i.stall}</small>}
          </div>
        ))}
      </div>

      {order.stall_statuses?.length > 1 && (
        <div className="text-[9px] text-muted mt-2">
          {order.stall_statuses.map((stall) => (
            <div key={stall.stall_name}>
              {stall.stall_name}: {stall.status}
            </div>
          ))}
        </div>
      )}

      {order.cancel_reason && (
        <div className="text-[9.5px] text-[#b13434] font-bold mt-2 bg-[#fdf2f2] p-1.5 rounded">
          Reason: {order.cancel_reason}
        </div>
      )}
      {refundPending && (
        <div className="text-[9.5px] text-[#8a5a00] font-bold mt-2 bg-[#fff7e6] p-1.5 rounded">
          Xendit refund pending; status changes are locked until confirmation.
        </div>
      )}
      {refundNeedsReview && (
        <div className="text-[9.5px] text-[#b13434] font-bold mt-2 bg-[#fdf2f2] p-1.5 rounded">
          Refund needs manual review in Xendit. Do not retry.
        </div>
      )}
      {order.refund_error && !refundNeedsReview && (
        <div className="text-[9.5px] text-[#b13434] mt-2">{order.refund_error}</div>
      )}

      <div className="flex justify-between items-center mt-[9px] gap-[6px] flex-wrap">
        <strong className="text-[11px]">{money(order.total_amount || order.total)}</strong>
        
        {currentStatus !== "Cancelled" && currentStatus !== "Completed" && (
          <div className="flex gap-2 items-center">
            {canCancel && !refundPending && !refundNeedsReview && (
              <button
                onClick={handleCancel}
                className="text-[9px] bg-[#fdf2f2] text-[#b13434] px-2 py-1 rounded hover:bg-[#fce4e4] font-bold"
              >
                {order.refund_status === "Failed" ? "Retry refund" : "Cancel"}
              </button>
            )}
            <select
              value={currentStatus}
              onChange={(e) => onStatusChange(e.target.value)}
              disabled={refundPending || refundNeedsReview}
              className="border border-line rounded-[7px] px-[6px] py-[5px] text-[9px] text-green-dark bg-white max-w-[120px]"
            >
              {STATUSES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
        )}
      </div>
    </article>
  );
}