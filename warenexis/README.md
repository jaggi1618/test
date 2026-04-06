# Warenexis — Inventory Intelligence Platform

Production-ready inventory management system with Supabase backend.

## 🗂 File Structure

```
warenexis/
├── index.html              ← Landing page
├── login.html              ← Sign in
├── signup.html             ← Registration (3-step)
├── manager-dashboard.html  ← Warehouse Manager dashboard
├── stakeholder-dashboard.html ← Stakeholder/Client dashboard
├── supabase.js             ← Full Supabase backend (Auth, DB, Realtime)
├── schema.sql              ← Run this in Supabase SQL Editor first
└── README.md
```

## 🚀 Setup Guide

### Step 1 — Run the database schema
1. Go to your Supabase Dashboard → **SQL Editor**
2. Paste the contents of `schema.sql` and click **Run**
3. This creates: `profiles`, `warehouses`, `products`, `transactions`, `alerts` tables + RLS policies + seed data

### Step 2 — Get your Supabase Anon Key
1. Supabase Dashboard → **Project Settings** → **API**
2. Copy the **anon / public** key
3. Open `supabase.js` and replace `SUPABASE_ANON_KEY` value with your key

### Step 3 — Deploy
Host all files on any static hosting: **Vercel**, **Netlify**, **Cloudflare Pages**, or simply open `index.html` locally.

---

## 🔌 Supabase Connection

| Setting  | Value |
|----------|-------|
| Host     | db.okjfwmsagunmyftnpnfa.supabase.co |
| Port     | 5432 |
| Database | postgres |
| User     | postgres |
| URL      | https://okjfwmsagunmyftnpnfa.supabase.co |

---

## 🧩 Backend Modules (supabase.js)

All backend logic is exposed via `window.WN`:

| Module | Description |
|--------|-------------|
| `WN.Auth` | signUp, signIn, signOut, getSession, getProfile |
| `WN.Warehouses` | getAll, getById, create, update |
| `WN.Products` | getAll, getByWarehouse, create, update, updateQuantity, getLowStock |
| `WN.Transactions` | log, getByWarehouse, getAll, getStats |
| `WN.Alerts` | getActive, create, resolve, checkLowStock |
| `WN.Realtime` | subscribeProducts, subscribeTransactions, subscribeAlerts, unsubscribe |
| `WN.Analytics` | getStockTrend, getCategoryBreakdown, getWarehouseComparison, getKPIs |

---

## 👥 User Roles

| Role | Access |
|------|--------|
| **Manager** | Stock entry, product management, warehouse-scoped view, export |
| **Stakeholder** | Read-only analytics, all warehouses, alerts dashboard, export |

---

## ⚡ Features

- **Real-time updates** via Supabase Realtime subscriptions
- **Auto low-stock alerts** triggered on every stock entry
- **Role-based auth** — Supabase Auth + profiles table
- **Row-Level Security** — users only see what they're allowed to
- **Graceful fallback** — seed data shown if DB is empty
- **CSV export** — both dashboards
- **Production-ready** — no localStorage dependencies, all data in Supabase

---

© 2025 Warenexis. Inventory Intelligence Platform.
