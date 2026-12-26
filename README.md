# TableFlow — 3-Panel Smart Restaurant Management System

A complete, real-time QR-based restaurant management application built with **React + TypeScript + Tailwind CSS**, **Node.js + Express + TypeScript**, **MongoDB + Mongoose**, **Socket.IO**, **Google Places API**, **jsPDF**, and **HMAC-SHA256 verified payment webhooks**.

## Strictly Three Panels

1. **Customer Panel** (`/t/:qrToken`, `/orders/:orderId`, `/t/:qrToken/history`)
   - Scan table QR → identifies restaurant, table, and opaque security token.
   - Browse categories, search dishes, dietary badges, special instructions, cart, **Pay Now / Pay After Eating**.
   - Live customer statuses: `ORDER PLACED → PROCESSING → SERVING → PAYMENT PENDING → PAYMENT SUCCESSFUL → COMPLETED`.
   - Dedicated **Order & Payment History** with Transaction IDs and instant **Download PDF Invoice / Receipt**.
2. **Admin / Billing Panel** (`/admin` — `admin@tableflow.local`)
   - Central controller receiving every order automatically alongside the Kitchen ticket.
   - Monitor live orders, linked kitchen ticket status, GST billing, payment confirmation (Order ID, Table, Amount, Transaction ID, Method).
   - **Google Places API** restaurant discovery & import (keeps `GOOGLE_PLACES_API_KEY` server-side; food menu stays in TableFlow).
   - Full Menu CRUD + image upload + instant sold-out sync, Table & dynamic QR generator, Daily/Monthly sales charts, PDF invoice downloads, Kitchen staff management, and audit log.
3. **Kitchen Panel** (`/kitchen` — `kitchen@tableflow.local`)
   - Receives linked food preparation tickets instantly (same Order ID).
   - Workflow: **`NEW ORDER` → `ACCEPTED` → `PREPARING` → `READY` → `SERVED`** (syncs live with Customer & Admin/Billing).

## Demo Credentials (Password: `Password123!`)
- **Admin / Billing**: `admin@tableflow.local` (`/admin`)
- **Kitchen Staff**: `kitchen@tableflow.local` (`/kitchen`)

## Run Locally
```powershell
# Terminal 1: Backend (auto-seeds in-memory MongoDB)
cd d:\smart_restaurant_app\server
npm run dev:memory

# Terminal 2: React Frontend
cd d:\smart_restaurant_app\client
npm run dev
```

## Optional Environment Keys (`server/.env`)
- `MONGODB_URI`: MongoDB Atlas / local connection string (when running `npm run dev`).
- `GOOGLE_PLACES_API_KEY`: Enables live Google Places restaurant search/import in the Admin Panel.
- `PAYMENT_PROVIDER=razorpay` + `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`: Enables live/test Razorpay UPI & card payments (defaults to clearly labeled Sandbox Demo mode using the same HMAC-SHA256 webhook verifier).

## Tests
```powershell
cd d:\smart_restaurant_app\server
npm test
```
