# Changelog

All notable changes to the **ElectroNova** platform are documented in this file.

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
