# Changelog

All notable changes to the **ElectroNova** platform are documented in this file.

## [2.0.0] - 2026-12-28
### Added
- **AI Suite**: Catalog-grounded AI Shopping Assistant widget (`/api/products/ai-assistant/`), Natural-Language Search (`/api/products/nl-search/`), AI Comparison Verdicts (`/api/products/compare/`), Redis-cached smart recommendations, and Personalized Shopping Dashboard (`/dashboard`, `/api/auth/personal-dashboard/`).
- **Customer & Loyalty Ecosystem**: Loyalty points earn & checkout redemption (`LoyaltyAccount`, `LoyaltyTransaction`), referral tracking & signup bonuses (`ReferralCode`, `Referral`), purchasable & redeemable gift cards (`GiftCard`), serial-number warranty registration (`WarrantyRegistration`), and customer notification bell inbox.
- **Shopping & Order Experience**: Multi-tenure EMI calculator (`GET /api/products/<slug>/emi/`), serviceable PIN code & COD checker (`/api/engagement/check-pincode/`), pre-order SKU flow (`is_preorder`, `release_date`), granular `ShipmentEvent` timeline, `RefundTransaction` ledger, and consolidated Invoice History (`/api/orders/invoices/`).
- **Owner Business Intelligence & Supply Chain**: Profit & margin analytics, 30-day sales forecasting, inventory stockout velocity forecasting, RFM-style customer segmentation, abandoned cart recovery analytics (`/api/operations/bi/`), Supplier & Purchase Order management, multi-warehouse stock transfers, and bulk product CSV import/export.
- **UI, Accessibility & PWA**: Dark/Light theme switcher (`ThemeContext`), EN/HI/ES localization (`I18nContext`), skip-to-content keyboard focus rings, Framer Motion hover/layout transitions, and Progressive Web App manifest + offline service worker (`manifest.webmanifest`, `sw.js`).
- **Platform Reliability & Deployment**: Redis + Celery integration (with local `LocMemCache` & eager task fallbacks), request telemetry (`ApplicationMonitoringMiddleware`, `/api/health/`, `/api/operations/monitoring/`), automated `.json.gz` DB `backup_db`/`restore_db` management commands, and `render.yaml` / `frontend/vercel.json` / `backend/build.sh` deployment configs.

## [1.1.0] - 2026-12-28
### Added
- **GitHub Project Management**: Issue templates, PR template, GitHub Actions CI workflow, `CONTRIBUTING.md`, and `CHANGELOG.md`.
- **Customer & Product Experience**: Side-by-side product comparison (`/compare`), autocomplete search with recent search history, recently viewed products, personalized recommendations, product variants, warranty badges, interactive 360-degree hardware viewer, customer Q&A, back-in-stock & price-drop alerts, and frequently bought together / curated bundles.
- **Shopping & Order Enhancements**: Guest checkout, wishlist sharing links, estimated delivery dates, order confirmation email dispatch, and customer return & refund requests.
- **Admin BI & Security**: Monthly/yearly revenue charts, full coupon management CRUD, CSV exports for orders and sales reports, DRF rate limiting, `AdminAuditLog`, rotating production error logging, and Vitest frontend component tests.

## [1.0.0] - 2026-12-28
### Added
- Full-stack ElectroNova storefront (React, Vite, Tailwind CSS, Framer Motion, Three.js) and Django REST Framework + PostgreSQL backend.
- JWT authentication, 8 electronics categories, 32 seeded products with studio PNG renders, cart, wishlist, coupons, ReportLab PDF invoices, Razorpay Test Mode checkout + webhook deduplication, and Owner Admin Dashboard.
