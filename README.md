# CREDO — Official Streetwear E-Commerce Platform

Full-stack streetwear e-commerce application built with **Create React App (`react-scripts`, no Vite)**, **Node.js + Express**, and **PostgreSQL + Prisma ORM**, featuring automated Indian GST invoicing, A4/A5 PDF generation, email delivery, and physical parcel invoice printing & packing verification.

## Architecture & Directory Layout

```
credo/
├── client/                 # Create React App (react-scripts, React 18, Framer Motion, Axios)
│   ├── public/assets/      # Original CREDO metallic gothic logo & Instagram reference
│   └── src/
│       ├── admin/          # 16-section Admin Dashboard, Invoices, Printing & Packaging Queue
│       ├── components/     # Navbar, CartDrawer, Footer, ProductCard, QuickViewModal
│       ├── context/        # AuthContext, StoreContext, ToastContext
│       ├── customer/       # Customer Account Portal & My Orders & Invoices
│       ├── invoices/       # In-app Invoice Viewer Modal + Protected PDF Download/Print
│       ├── pages/          # HomePage, CartPage, CheckoutPage
│       ├── products/       # ShopPage, CollectionsPage, ProductDetailPage
│       ├── services/       # Axios API client & formatting helpers
│       ├── styles/         # Black & Chrome design tokens & print rules
│       └── trending/       # Dedicated /trending page
├── server/                 # Node.js + Express REST API + Prisma ORM
│   ├── assets/             # Original CREDO logo embedded into PDF invoices
│   ├── config/             # Prisma singleton
│   ├── email/              # Nodemailer invoice delivery & EmailLog tracking
│   ├── invoices/           # PDFKit A4/A5 Invoice, Packing Slip, & Credit Note generators
│   ├── middleware/         # JWT auth, RBAC, Multer image upload, Zod/Prisma error handler
│   ├── payments/           # Razorpay, Stripe, COD & HMAC webhook verification
│   ├── printing/           # PrintQueue & local printer spooler / browser print workflow
│   ├── prisma/             # PostgreSQL schema & seed script
│   ├── routes/             # Auth, Catalog, Trending, Cart/Wishlist, Orders/Payments, Invoices, Admin
│   └── services/           # Pricing/GST engine, atomic InvoiceSequence, InvoiceWorkflow
└── .env.example
```

## Setup Instructions

1. **Configure Environment**
   Copy `.env.example` to `server/.env` and update:
   - `DATABASE_URL` (PostgreSQL connection string)
   - `JWT_SECRET`
   - Optional: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
   - Optional: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`
   - Optional: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`

2. **Initialize PostgreSQL & Prisma**
   ```bash
   cd server
   npm install
   npx prisma db push
   npm run prisma:seed
   ```
   The seed script creates:
   - Roles (`CUSTOMER`, `STAFF`, `ADMIN`)
   - Initial Admin user (`SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` from `.env`)
   - Default `StoreSettings` (with blank/unconfigured GSTIN until configured by the store owner)
   - Official CREDO Instagram Highlight Categories (`TEES`, `TOP`, `JACKET`, `BOTTOMS`, `SHADES`, `ACCENTS`) with an empty product catalog ready for official catalog publishing in `/admin`.

3. **Run Backend & Frontend**
   ```bash
   # Terminal 1 (Backend on :5000)
   cd server
   npm start

   # Terminal 2 (Create React App Frontend on :3000)
   cd client
   npm start
   ```

4. **Production Build (CRA)**
   ```bash
   cd client
   npm run build
   ```

## Automated Invoicing & Physical Parcel Workflow
- Sequential invoice numbers (`CREDO/2026-27/0001` or custom financial-year prefix) are generated atomically inside PostgreSQL transactions (`InvoiceSequence`).
- Online orders issue invoices only after cryptographic payment verification; COD orders issue invoices according to `codInvoiceTrigger` (`ON_CONFIRMATION` or `ON_DELIVERY`).
- Indian GST (CGST + SGST for intra-state, IGST for inter-state, Export handling, tax-inclusive or exclusive) is calculated server-side. Configure your legal name, registered address, state code, and GSTIN under **Admin → Store Settings** and verify with a qualified tax professional before production use.
- **Physical Parcel Enforcement**: Every issued invoice generates A4 & A5 PDFs, a separate Packing Slip PDF, and enters **Admin → Orders → Invoice & Packaging** with an 8-point checklist. Orders cannot be marked `SHIPPED` while `mandatoryInvoiceInParcel` is enabled unless the invoice is confirmed printed and inserted into the parcel.
- Finalized invoices are immutable; adjustments/refunds generate linked **Credit Notes** (`CREDO-CN/2026-27/0001`).
