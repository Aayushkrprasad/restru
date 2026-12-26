# Master Prompt for Google Antigravity

Build a production-quality QR-based Smart Restaurant Management App from this repository.

## Product vision
Replace paper-based/manual restaurant ordering, kitchen slips, verbal order verification, WhatsApp bill delivery, and manual payment follow-up with a real-time digital workflow.

The customer scans a QR code placed on a restaurant table. The app opens in the mobile browser/PWA, identifies the table, displays the menu, supports cart and order placement, and lets the customer choose pay-now or pay-after-service where enabled. Restaurant staff use authenticated dashboards for kitchen, service, billing, and administration.

## Required architecture
- Frontend: React, TypeScript, Vite, responsive mobile-first PWA.
- Backend: Node.js, Express, TypeScript.
- Database: MongoDB with Mongoose.
- Realtime: Socket.IO for order and status updates.
- Validation: Zod or equivalent shared validation.
- Authentication: secure session/JWT approach with role-based access control.
- Payments: provider abstraction supporting UPI/payment gateway integration. Use sandbox credentials only during development. Verify payment through signed server-side webhooks.
- Deployment-ready configuration, logging, error handling, tests, and documentation.

## User roles
1. Customer: browse menu, manage cart, place order, see status, view bill, pay.
2. Kitchen: view incoming orders, accept, start preparation, mark ready.
3. Service staff: see ready orders, mark served, handle table requests.
4. Cashier: view bills, accept/verify payments, close bills, issue receipts.
5. Admin/Owner: manage menu, categories, prices, taxes, tables, QR codes, users, reports and restaurant settings.

## Customer flow
1. Scan table QR.
2. Resolve table from a secure table token/URL. Show table number clearly; do not silently allow arbitrary table switching. Provide a controlled fallback for staff-assisted correction.
3. Browse searchable menu categories with item photos, descriptions, prices, availability, veg/non-veg labels, and allergens.
4. Add/remove items, change quantity, add item notes, and review cart.
5. Place order with an idempotency key to prevent duplicate orders.
6. Choose pay now or pay later if enabled by restaurant settings.
7. Track live status: Placed, Accepted, Preparing, Ready, Served.
8. View itemized bill, taxes, discounts, service charge if configured, payment state, and digital receipt.
9. Do not require phone number or WhatsApp for normal ordering or billing. Ask for contact details only when genuinely required and explain why.

## Staff workflow
- Kitchen dashboard: live incoming queue, order age, table, item quantities, modifiers/notes, accept/reject with reason, start preparing, mark ready.
- Service dashboard: ready-to-serve queue, table number, mark served, optional call/request status.
- Billing dashboard: table/order ledger, itemized bill, payment state, pay-now/pay-later distinction, record permitted offline payment with staff identity and audit trail, close bill after successful payment.
- Admin dashboard: live overview, menu CRUD, categories, item availability, tables and QR generation, tax/configuration settings, staff accounts, sales and popular-item reports.

## Order and payment rules
Keep order status separate from payment status.
Order lifecycle: PLACED -> ACCEPTED -> PREPARING -> READY -> SERVED -> COMPLETED. Support CANCELLED and REJECTED with reason and audit log.
Payment lifecycle: UNPAID -> PENDING -> PAID, with FAILED and REFUNDED states.
- A customer may pay at order placement or after eating, according to restaurant settings.
- A bill becomes payable according to configured policy (for example, after order is served); staff must not falsify payment status.
- Payment success must be confirmed server-side by a verified gateway webhook.
- Never store card data, UPI PINs, or sensitive payment credentials.
- Generate a payment QR/order-specific payment intent where supported; do not use a static QR as proof of payment.
- Handle partial payments only if explicitly enabled and model them accurately.
- Prevent duplicate charges and duplicate webhook processing.

## Non-functional requirements
- Mobile-first, accessible, fast UI with clear loading, empty, success and error states.
- Real-time updates with reconnect/polling fallback.
- Server-side validation and authorization on every protected endpoint.
- Rate limiting, secure headers, CORS allowlist, input sanitization, password hashing, secrets in environment variables.
- Audit log for status/payment/admin changes.
- Atomic or safely coordinated inventory/availability and order writes.
- Tests for order lifecycle, totals/tax calculation, permissions, duplicate order submission and payment webhook verification.
- Seed demo restaurant, menu, tables, and role accounts; clearly label demo credentials.
- Include setup, architecture, API documentation, test and deployment instructions.

## UI direction
Create a polished, modern restaurant product. Use a warm neutral palette, strong typography, clear status colors, large touch targets, responsive layouts, and clean data tables. Customer UI should feel like a premium food-ordering app. Staff screens should prioritize speed and legibility over decoration.

## Deliverables
1. Fully working customer PWA.
2. Kitchen, Service, Billing and Admin dashboards.
3. Backend API and MongoDB models.
4. Real-time Socket.IO updates.
5. QR table management and QR generation.
6. Payment adapter with a safe sandbox/demo mode.
7. Seed data and automated tests.
8. Complete README and `.env.example` files.
9. No fake integrations: clearly label anything requiring real provider credentials.

Build incrementally. First inspect the repository, then implement the data model and API, customer ordering flow, staff dashboards, real-time updates, payments, tests, and documentation. Keep the app runnable after each milestone.
