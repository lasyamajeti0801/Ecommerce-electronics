# Contributing to ElectroNova

Thank you for contributing to **ElectroNova**! Please follow these engineering and collaboration guidelines to keep the repository clean, secure, and maintainable.

## Branch Naming Convention
Use descriptive prefixes for all branches:
- `feature/<topic>` — new storefront, API, or admin capabilities (e.g., `feature/product-comparison`, `feature/razorpay`)
- `fix/<topic>` — bug fixes (e.g., `fix/payment-verification`, `fix/inventory-update`)
- `test/<topic>` — test coverage additions (e.g., `test/checkout-workflow`)
- `docs/<topic>` — documentation updates (e.g., `docs/deployment-guide`)

## Commit & Pull Request Guidelines
1. Keep commits focused on logically completed tasks with clear messages (`feat(...)`, `fix(...)`, `test(...)`, `docs(...)`).
2. Never commit `.env` files, Razorpay secrets, database passwords, virtual environments (`venv/`), or `node_modules/`.
3. Every PR must:
   - Reference its related GitHub Issue when applicable.
   - Describe the problem, solution, and verification steps.
   - Pass both `backend` Django tests and `frontend` Vitest + Vite build checks in CI.

## Local Verification Commands (Windows PowerShell)
```powershell
# Backend tests
cd backend
.\venv\Scripts\python.exe manage.py test accounts products payments dashboard engagement operations --verbosity=2

# Frontend tests & build
cd frontend
npm test -- --run
npm run build
```
