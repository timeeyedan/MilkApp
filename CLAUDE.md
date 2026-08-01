# Milk Delivery Management System

## Project Overview
Internal mobile app for managing a grocery shop's daily milk delivery business.
Owner and Delivery Staff only — no customer-facing features.
Built for a local dairy delivery business in Chennai, Tamil Nadu.

## Tech Stack
- **Mobile:** React Native (Expo managed workflow, SDK 52+)
- **Backend:** Supabase (PostgreSQL + Auth + Realtime)
- **State Management:** Zustand (lightweight, no boilerplate)
- **Navigation:** Expo Router (file-based routing)
- **UI Components:** React Native Paper (Material Design 3)
- **Forms:** React Hook Form + Zod validation
- **PDF:** expo-print + expo-sharing
- **Excel:** xlsx (SheetJS) + expo-file-system + expo-sharing
- **WhatsApp:** expo-linking
- **Date Handling:** date-fns
- **Language:** TypeScript (strict mode)

## Architecture Rules
- Feature-based folder structure under app/ and src/
- Expo Router file-based routing (app/ directory)
- All Supabase calls go through service files only (src/services/)
- Business logic in hooks (src/hooks/) — NEVER in components
- Zustand stores for global state (src/stores/)
- TypeScript strict mode — no `any` types
- All components are functional with hooks
- Separate reusable components in src/components/

## Folder Structure
```
milk-delivery-app/
├── app/                          # Expo Router pages
│   ├── _layout.tsx               # Root layout with auth guard
│   ├── index.tsx                 # Redirect to login or dashboard
│   ├── login.tsx
│   ├── forgot-password.tsx
│   └── (app)/                    # Authenticated routes (tab layout)
│       ├── _layout.tsx           # Tab navigator
│       ├── dashboard.tsx
│       ├── deliveries/
│       │   ├── index.tsx         # Daily delivery list
│       │   └── [id].tsx          # Delivery detail
│       ├── customers/
│       │   ├── index.tsx         # Customer list
│       │   ├── add.tsx
│       │   ├── [id].tsx          # Customer detail
│       │   └── [id]/subscription.tsx
│       ├── milk-packs/
│       │   ├── index.tsx
│       │   └── add.tsx
│       ├── extra-milk/
│       │   ├── index.tsx
│       │   └── add.tsx
│       ├── billing/
│       │   ├── index.tsx
│       │   └── [id].tsx          # Invoice detail
│       ├── payments/
│       │   ├── index.tsx
│       │   └── add.tsx
│       ├── outstanding/
│       │   ├── index.tsx
│       │   └── [id].tsx          # Customer ledger
│       ├── reports/
│       │   └── index.tsx
│       └── settings.tsx
├── src/
│   ├── components/               # Reusable UI components
│   │   ├── LoadingScreen.tsx
│   │   ├── EmptyState.tsx
│   │   ├── ErrorView.tsx
│   │   ├── StatusBadge.tsx
│   │   ├── ConfirmDialog.tsx
│   │   ├── SearchBar.tsx
│   │   └── CurrencyText.tsx
│   ├── services/                 # Supabase API calls (data layer)
│   │   ├── supabase.ts           # Supabase client init
│   │   ├── auth.service.ts
│   │   ├── milkPacks.service.ts
│   │   ├── customers.service.ts
│   │   ├── deliveries.service.ts
│   │   ├── extraMilk.service.ts
│   │   ├── billing.service.ts
│   │   ├── payments.service.ts
│   │   ├── outstanding.service.ts
│   │   ├── reports.service.ts
│   │   └── settings.service.ts
│   ├── stores/                   # Zustand state stores
│   │   ├── authStore.ts
│   │   ├── deliveryStore.ts
│   │   └── settingsStore.ts
│   ├── hooks/                    # Custom hooks (business logic)
│   │   ├── useAuth.ts
│   │   ├── useMilkPacks.ts
│   │   ├── useCustomers.ts
│   │   ├── useDeliveries.ts
│   │   ├── useBilling.ts
│   │   ├── usePayments.ts
│   │   └── useReports.ts
│   ├── types/                    # TypeScript interfaces
│   │   ├── database.types.ts     # Supabase generated types
│   │   ├── milk-pack.ts
│   │   ├── customer.ts
│   │   ├── delivery.ts
│   │   ├── invoice.ts
│   │   ├── payment.ts
│   │   └── index.ts
│   ├── utils/                    # Helper functions
│   │   ├── currency.ts           # Indian ₹ formatting (1,00,000)
│   │   ├── date.ts               # dd/MM/yyyy formatting
│   │   ├── whatsapp.ts           # WhatsApp message builder
│   │   ├── pdf.ts                # PDF report generator
│   │   └── excel.ts              # Excel export helper
│   ├── constants/
│   │   ├── colors.ts
│   │   ├── config.ts             # Supabase URL + anon key
│   │   └── routes.ts
│   └── theme/
│       └── theme.ts              # React Native Paper MD3 theme
├── assets/
├── app.json
├── tsconfig.json
└── package.json
```

## Database
- Supabase PostgreSQL — same schema as defined in 001_initial_schema.sql
- All tables have RLS policies enforced
- UUID primary keys everywhere
- Soft delete with is_deleted flag — never hard delete customer data
- Price history table — invoices ALWAYS reference price valid on the delivery date

## Coding Standards
- TypeScript strict mode — no `any`, no implicit returns
- Functional components only — no class components
- Custom hooks for all business logic
- React Hook Form + Zod for all form validation
- Proper error boundaries with fallback UI
- Loading states for every async operation
- Indian Rupee formatting: ₹ symbol, Indian comma grouping (1,00,000)
- Date format: dd/MM/yyyy using date-fns
- All API calls in service files with try-catch
- Consistent naming: camelCase for functions/variables, PascalCase for components

## Key Business Rules
1. Customer can subscribe to multiple milk packs simultaneously
2. Morning and evening delivery quantities can differ per subscription
3. Extra milk is always auto-included in the monthly invoice
4. Outstanding balance carries forward month-to-month automatically
5. Partial payments are fully supported
6. Price changes NEVER retroactively affect existing invoices — use price_history
7. Only active + non-deleted customers appear in the daily delivery list
8. Delivery staff CANNOT change prices, delete data, or access billing
9. Soft delete everything — set is_deleted = true
10. Every write action logged to audit_logs table

## User Roles & Permissions
- **Owner:** Full access to everything
- **Delivery Staff:** Can view customers, mark deliveries, add extra milk. CANNOT modify pricing, delete data, access billing, or change settings.

## Commands
- `npx expo start` — start dev server
- `npx expo start --android` — run on Android
- `npx expo start --ios` — run on iOS
- `npx tsc --noEmit` — type check
- `npx expo build:android` — build APK
- `npx expo build:ios` — build iOS

## Dependencies
```json
{
  "dependencies": {
    "expo": "~52.0.0",
    "expo-router": "~4.0.0",
    "expo-linking": "~7.0.0",
    "expo-print": "~13.0.0",
    "expo-sharing": "~12.0.0",
    "expo-file-system": "~18.0.0",
    "expo-secure-store": "~14.0.0",
    "react-native-paper": "^5.0.0",
    "react-native-safe-area-context": "^5.0.0",
    "@supabase/supabase-js": "^2.0.0",
    "zustand": "^5.0.0",
    "react-hook-form": "^7.0.0",
    "@hookform/resolvers": "^3.0.0",
    "zod": "^3.0.0",
    "date-fns": "^4.0.0",
    "xlsx": "^0.18.0",
    "@expo/vector-icons": "*"
  }
}
```

## Build Order
Build one module at a time. Complete and test each before moving on:
1. ⬜ Project Setup + Supabase config
2. ⬜ Authentication
3. ⬜ Milk Pack Module
4. ⬜ Customer Module
5. ⬜ Daily Delivery Module
6. ⬜ Extra Milk Module
7. ⬜ Monthly Billing
8. ⬜ Payments
9. ⬜ Outstanding Ledger
10. ⬜ Reports
11. ⬜ Settings
12. ⬜ Dashboard
13. ⬜ Testing & Polish

## Current Status
Starting fresh — beginning with Module 0 (Project Setup).
