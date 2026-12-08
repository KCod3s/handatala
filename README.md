# HandaTala

HandaTala is a React/Vite canteen ordering app with an Express API, MariaDB persistence, IndexedDB offline order queue, and Xendit invoice payments.

## Local setup

1. Create a MariaDB database and an application database user using credentials managed outside this repository.
2. Run `db/schema.sql` for a new database. For an existing database, apply only migrations not already applied, in numeric order: `001_auth_menu.sql`, `002_stall_admins.sql`, `003_stall_order_queues.sql`, `004_order_refunds.sql`, `005_stall_partial_refunds.sql`, `006_simulated_stall_settlements.sql`, then `007_managed_account_status.sql`.
3. Copy `.env.example` to `.env` and set the database and Xendit values. Never commit `.env`.
4. Install dependencies with `npm install`.
5. Start the API with `npm run server` and the Vite app with `npm run dev`.

The API creates the `auth_sessions` table on startup and upgrades legacy plaintext password rows to scrypt hashes. Registration and administrator creation require passwords of at least 10 characters.

## Authentication and permissions

The API issues random, opaque session tokens in HttpOnly, SameSite=Lax cookies. Sessions are stored as SHA-256 token hashes and expire after seven days. Customer APIs are scoped to the signed-in customer. The existing `admin` role is the master admin and can manage every stall. A `stall_admin` account is assigned one stall and can manage its menu, inventory, and queue. Stall admins can create kitchen staff accounts for their own stall; the master admin can create staff accounts and reassign staff to any stall. Kitchen staff see only their assigned stall's inventory and order queue, and can update or cancel only that stall's order tickets. Staff inventory remains read-only.

Orders containing food from multiple stalls appear as separate stall tickets in each queue. Customer checkout offers GCash (Xendit) or one cash-at-pickup option for the full order total. Queue cards show payment method separately from payment status; Xendit is marked paid only after confirmation, while cash-at-pickup orders show that payment is due. Stall ticket statuses roll up to a customer-visible order status; the master admin can still manage the overall order. Kitchen staff can cancel unpaid or non-Xendit tickets; only stall admins can request refunds for their stall's paid Xendit tickets.

Master admins create accounts and edit the role, stall assignment, or active status of any managed account from **Admin & System**. Disabling an account revokes its sessions and blocks sign-in without deleting its order history; master admins can re-enable it. An account cannot disable itself, and the last active master admin cannot be disabled or demoted. A stall assignment is required for stall admins and kitchen staff; master admins have access to all stalls. Stalls are registered when a master admin adds a menu item for a stall, after which that stall can be assigned to an account.

For production, serve the app and API over HTTPS, set `NODE_ENV=production`, and configure `CLIENT_ORIGINS` for any separate frontend origin. In the Xendit Dashboard's webhook settings, configure the invoice callback URL as `/api/payments/xendit/webhook` and the refund callback URL as `/api/payments/xendit/refund-webhook`. Enable the `refund.succeeded` and `refund.failed` events for the refund callback, then set its verification token as `XENDIT_REFUND_WEBHOOK_TOKEN`. Xendit must be able to reach these public HTTPS URLs; `localhost` will not work for deployed callbacks.

## Xendit order behavior

GCash/Xendit orders reserve stock while payment is pending. A verified Xendit callback makes a paid order visible to the kitchen queue. Failed/expired callbacks cancel the pending order and restore stock. The customer can reopen a pending invoice from order history. Cash-at-pickup orders continue to enter the queue immediately.

Stall admins can cancel a paid Xendit ticket for their assigned stall; this requests a refund for that stall's item subtotal and does not cancel other stall tickets. A master admin can cancel the full order and refund the remaining paid balance. Inventory remains reserved until Xendit confirms each refund. Set `XENDIT_SECRET_KEY` to a secret key with refund permission, and configure the refund webhook above so asynchronous results can complete the cancellation. This app still creates legacy `/v2/invoices`, so it uses Xendit's legacy `/refunds` endpoint for those payments; do not switch these refunds to `/v3/refunds` without migrating the payment integration. A refund with an uncertain result remains pending; check its status in Xendit and do not retry while it is pending.

The master-admin **Settlement simulation** page allocates confirmed Xendit order sales and successful refunds to each stall, then records simulated daily batches. It does not call a payout API or move money. Customer checkout still uses the configured Xendit credentials; use Xendit's test mode to avoid live charges while testing. Cash and pay-at-stall orders are excluded because this app does not record their payment receipt. Xendit fees and platform commissions are not deducted.

## Checks

- `npm run lint`
- `npm run build`

HTTPS/TLS, backups, availability, and the SRS concurrency target must be tested in the deployment environment.
