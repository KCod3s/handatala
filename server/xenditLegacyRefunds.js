const XENDIT_API = "https://api.xendit.co";

export class XenditConfigurationError extends Error {}
export class XenditApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

function getAuthHeader() {
  const secret = process.env.XENDIT_SECRET_KEY;
  if (!secret || secret.includes("replace_me")) {
    throw new XenditConfigurationError("XENDIT_SECRET_KEY is not configured");
  }
  return `Basic ${Buffer.from(`${secret}:`).toString("base64")}`;
}

async function requestJSON(path, options = {}) {
  const response = await fetch(`${XENDIT_API}${path}`, {
    ...options,
    headers: {
      Authorization: getAuthHeader(),
      ...(options.headers || {}),
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new XenditApiError(
      data.message || data.error_code || `Xendit request failed (${response.status})`,
      response.status
    );
  }
  return data;
}

export async function getLegacyInvoicePayment(invoiceId, { trackingId, invoiceAmount }) {
  const invoice = await requestJSON(`/v2/invoices/${encodeURIComponent(invoiceId)}`);
  const paymentId = invoice.payment_id;
  if (!["PAID", "SETTLED"].includes(String(invoice.status || "").toUpperCase())) {
    throw new XenditApiError("Xendit does not report this invoice as paid");
  }
  if (invoice.external_id !== trackingId) {
    throw new XenditApiError("Xendit invoice does not match this order");
  }
  if (Number(invoice.amount) !== Number(invoiceAmount) || invoice.currency !== "PHP") {
    throw new XenditApiError("Xendit invoice amount or currency does not match this order");
  }
  if (typeof paymentId !== "string" || !paymentId) {
    throw new XenditApiError("Xendit did not return a payment ID for this invoice");
  }
  return paymentId;
}

export async function createLegacyRefund({ invoiceId, amount, requestKey, orderId }) {
  return requestJSON("/refunds", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-key": requestKey,
    },
    body: JSON.stringify({
      invoice_id: invoiceId,
      amount,
      reason: "REQUESTED_BY_CUSTOMER",
      metadata: { order_id: orderId, refund_request: requestKey },
    }),
  });
}
