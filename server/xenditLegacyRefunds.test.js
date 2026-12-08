import test from "node:test";
import assert from "node:assert/strict";
import {
  createLegacyRefund,
  getLegacyInvoicePayment,
  XenditApiError,
} from "./xenditLegacyRefunds.js";

test("legacy invoice lookup requires a paid invoice and its payment ID", async (t) => {
  const originalFetch = global.fetch;
  const originalKey = process.env.XENDIT_SECRET_KEY;
  t.after(() => {
    global.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.XENDIT_SECRET_KEY;
    else process.env.XENDIT_SECRET_KEY = originalKey;
  });
  process.env.XENDIT_SECRET_KEY = "test_secret";

  global.fetch = async (url) => {
    assert.equal(url, "https://api.xendit.co/v2/invoices/invoice%2F123");
    return {
      ok: true,
      json: async () => ({
        status: "PAID",
        external_id: "order-1",
        amount: 125.5,
        currency: "PHP",
        payment_id: "legacy-payment-123",
      }),
    };
  };
  assert.equal(
    await getLegacyInvoicePayment("invoice/123", { trackingId: "order-1", invoiceAmount: 125.5 }),
    "legacy-payment-123"
  );

  global.fetch = async () => ({
    ok: true,
    json: async () => ({
      status: "PAID",
      external_id: "different-order",
      amount: 125.5,
      currency: "PHP",
      payment_id: "legacy-payment-123",
    }),
  });
  await assert.rejects(
    getLegacyInvoicePayment("invoice-mismatch", { trackingId: "order-1", invoiceAmount: 125.5 }),
    /does not match this order/
  );

  global.fetch = async () => ({
    ok: true,
    json: async () => ({ status: "PENDING" }),
  });
  await assert.rejects(
    getLegacyInvoicePayment("invoice-pending", { trackingId: "order-1", invoiceAmount: 125.5 }),
    XenditApiError
  );
});

test("legacy refunds send a partial amount and a stable retry key", async (t) => {
  const originalFetch = global.fetch;
  const originalKey = process.env.XENDIT_SECRET_KEY;
  t.after(() => {
    global.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.XENDIT_SECRET_KEY;
    else process.env.XENDIT_SECRET_KEY = originalKey;
  });
  process.env.XENDIT_SECRET_KEY = "test_secret";

  global.fetch = async (url, options) => {
    assert.equal(url, "https://api.xendit.co/refunds");
    assert.equal(options.method, "POST");
    assert.equal(options.headers["Idempotency-key"], "refund-attempt-1");
    assert.deepEqual(JSON.parse(options.body), {
      invoice_id: "legacy-invoice-123",
      amount: 25.5,
      reason: "REQUESTED_BY_CUSTOMER",
      metadata: { order_id: "order-1", refund_request: "refund-attempt-1" },
    });
    return { ok: true, json: async () => ({ id: "refund-1", status: "PENDING" }) };
  };

  const response = await createLegacyRefund({
    invoiceId: "legacy-invoice-123",
    amount: 25.5,
    requestKey: "refund-attempt-1",
    orderId: "order-1",
  });
  assert.equal(response.status, "PENDING");
});
