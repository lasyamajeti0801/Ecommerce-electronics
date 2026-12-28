# ElectroNova — Single-Vendor Electronics E-Commerce Platform

ElectroNova is a production-oriented, full-stack single-vendor electronics e-commerce platform featuring a dark obsidian, electric purple, and silver React + Vite + Three.js storefront, a Django REST Framework + PostgreSQL backend, JWT authentication, an owner operations dashboard, PDF invoice generation, and real Razorpay Test Mode payment and webhook verification.

---

## 1. Technology Stack

### Frontend
- **React 18** + **Vite**
- **Tailwind CSS** (custom dark obsidian, electric purple, and silver design tokens)
- **React Router v7**
- **Axios** (with automatic JWT refresh interceptor)
- **Framer Motion** (smooth page & card transitions)
- **Three.js / React Three Fiber / Drei** (interactive 3D hero centerpiece)
- **Lucide React** (vector iconography)
- **Razorpay Checkout JS**

### Backend & Database
- **Python 3.13** + **Django 6.1** + **Django REST Framework**
- **PostgreSQL 18** (`psycopg` 3, `dj-database-url`)
- **Django Simple JWT** (access/refresh tokens with rotation & logout blacklist)
- **Redis & Celery** (`django-redis`, `redis`, `celery` with automatic local `LocMemCache` + `CELERY_TASK_ALWAYS_EAGER` fallbacks when `REDIS_URL`/`CELERY_BROKER_URL` are unset)
- **Razorpay Python SDK** (server-side order creation, HMAC-SHA256 payment signature verification, and webhook verification)
- **ReportLab** (GST-ready downloadable PDF invoices)
- **Pillow** (validated image uploads & studio asset generation)
- **WhiteNoise + Gunicorn** (production static asset serving and WSGI server)

---

## 2. Folder Structure

```text
learning web/
├── .gitignore
├── README.md
├── backend/
│   ├── .env                      # Local secrets (gitignored)
│   ├── .env.example              # Safe environment template
│   ├── requirements.txt
│   ├── manage.py
│   ├── media/                    # Product images
│   ├── electronova/              # Project settings, URLs, WSGI/ASGI
│   ├── accounts/                 # Custom User, CustomerProfile, Address, JWT auth, Newsletter, Contact
│   ├── categories/               # Category & Brand models + APIs
│   ├── products/                 # Product, ProductImage, InventoryTransaction, filters, seed command
│   ├── cart/                     # Persistent Cart & CartItem APIs
│   ├── wishlist/                 # Persistent Wishlist & WishlistItem APIs
│   ├── coupons/                  # Coupon validation & management APIs
│   ├── orders/                   # Order, OrderItem, checkout, cancellation, PDF invoice generator
│   ├── payments/                 # Payment, WebhookEvent, Razorpay SDK & signature/webhook verification
│   ├── reviews/                  # Product reviews & automatic rating aggregation
│   ├── engagement/               # Loyalty points, referrals, gift cards, warranties, PIN zones, notifications, Celery tasks
│   ├── operations/               # BI/forecasting, suppliers, POs, warehouses, CSV bulk I/O, monitoring, DB backup/restore
│   └── dashboard/                # Owner-only analytics, order, inventory & customer management APIs
└── frontend/
    ├── .env                      # Vite API base URL (gitignored)
    ├── .env.example
    ├── vercel.json               # Vercel SPA rewrite & PWA header config
    ├── public/                   # PWA manifest.webmanifest, icon.svg, sw.js service worker
    ├── package.json
    ├── index.html
    ├── tailwind.config.js
    └── src/
        ├── api/client.js         # Axios instance + JWT refresh logic
        ├── context/              # AuthContext, CartContext, CompareContext, ThemeContext, I18nContext, ToastContext
        ├── components/           # Navbar, Footer, ProductCard, AIAssistantWidget, HeroScene3D, ProtectedRoute
        ├── pages/                # Home, Shop, ProductDetail, Cart, Wishlist, Checkout, Orders, PersonalDashboard, Auth, Info
        └── pages/admin/          # Owner Admin Dashboard (Overview, BI, Supply & Bulk Ops, Monitoring & Backup)
```

---

## 3. Prerequisites (Windows)

1. **Python 3.11+** (verified on Python 3.13.3) — ensure `python` is added to PATH.
2. **Node.js 20+** and **npm 10+** (verified on Node v24.18.0 / npm 11.16.0).
3. **PostgreSQL 16+** (verified on PostgreSQL 18 running on `localhost:5432`).
4. **Razorpay Account (Test Mode)** for `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`.

---

## 4. PostgreSQL Database Setup (Windows PowerShell)

Open PowerShell and create the database:

```powershell
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U postgres -h localhost -c "CREATE DATABASE electronova_db;"
```

*(Adjust the path if your PostgreSQL version or install directory differs, or run `psql -U postgres -c "CREATE DATABASE electronova_db;"` if `psql` is in your PATH.)*

---

## 5. Backend Installation & Configuration

```powershell
cd backend

# 1. Create and activate virtual environment
python -m venv venv
.\venv\Scripts\Activate.ps1

# 2. Install Python dependencies
pip install -r requirements.txt

# 3. Create .env from template (if not already present)
Copy-Item .env.example .env
```

Edit `backend\.env` with your local values:

```env
SECRET_KEY=your-strong-random-secret-key
DEBUG=True
ALLOWED_HOSTS=localhost,127.0.0.1

DB_NAME=electronova_db
DB_USER=postgres
DB_PASSWORD=your_postgres_password
DB_HOST=localhost
DB_PORT=5432

CORS_ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
FRONTEND_URL=http://localhost:5173

# Razorpay TEST MODE Credentials (Never commit or place secrets in frontend/)
RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxxxx
RAZORPAY_KEY_SECRET=xxxxxxxxxxxxxxxxxxxxxx
RAZORPAY_WEBHOOK_SECRET=your_webhook_secret

# Optional Redis / Celery (falls back to LocMemCache & eager tasks if unset)
REDIS_URL=
CELERY_BROKER_URL=
CELERY_RESULT_BACKEND=

# Optional Gemini LLM enhancement (catalog-grounded NLP runs without it)
GEMINI_API_KEY=

# Production Database URL (used on Render; overrides DB_* when set)
DATABASE_URL=
```

### Run Migrations & Seed Sample Data

```powershell
# Still inside backend/ with venv activated
python manage.py makemigrations
python manage.py migrate
python manage.py seed_electronova
```

`seed_electronova` populates:
- **8 categories**: Smartphones, Laptops, Headphones, Smartwatches, Tablets, Cameras, Gaming accessories, Computer accessories.
- **12 brands** and **32 electronics products** with local studio PNG gallery images, technical specs, pricing, discounts, and stock levels.
- **3 promo coupons**: `NOVA10` (10% off up to ₹5,000), `TECH2500` (₹2,500 off above ₹40,000), `WELCOME500` (₹500 off above ₹4,999).
- **Seeded Accounts** (for local testing):
  - **Store Owner**: `owner@electronova.store` / `Owner@12345`
  - **Customer**: `customer@electronova.store` / `Customer@123`

### Creating a New Owner Account Manually

```powershell
python manage.py createsuperuser
```
*(Superusers automatically have store owner dashboard privileges via `is_superuser` / `is_owner`.)*

---

## 6. Frontend Installation & Configuration

Open a second PowerShell window:

```powershell
cd frontend
npm install
Copy-Item .env.example .env
```

`frontend\.env` should contain:
```env
VITE_API_BASE_URL=http://127.0.0.1:8000/api
```

---

## 7. Running the Application Locally

### Terminal 1 — Django Backend (`http://127.0.0.1:8000`)
```powershell
cd backend
.\venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000
```
- API root: `http://127.0.0.1:8000/api/`
- Django Admin: `http://127.0.0.1:8000/admin/`

### Terminal 2 — React Vite Frontend (`http://localhost:5173`)
```powershell
cd frontend
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## 8. Razorpay Test Mode & Webhook Testing

1. Log in to the [Razorpay Dashboard](https://dashboard.razorpay.com/) and switch the top toggle to **Test Mode**.
2. Go to **Account & Settings → API Keys → Generate Test Key** and copy the **Key ID** (`rzp_test_...`) and **Key Secret** into `backend\.env`.
3. **Never** put `RAZORPAY_KEY_SECRET` or `RAZORPAY_WEBHOOK_SECRET` in `frontend/`.
4. Restart the Django server after editing `backend\.env`.
5. At checkout, Razorpay Checkout opens in **Test Mode**. Use Razorpay's official test UPI (`success@razorpay`) or test card credentials provided in Razorpay's Test Mode docs to complete or fail a payment.

### Local Webhook Testing (Optional Tunneling)
Razorpay cannot reach `127.0.0.1` directly for webhooks. To test `POST /api/payments/webhook/` locally:
1. Start a tunnel pointing to port `8000` (e.g. `ngrok http 8000` or `cloudflared tunnel --url http://127.0.0.1:8000`).
2. Add the tunnel domain to `ALLOWED_HOSTS` in `backend\.env`.
3. In Razorpay Dashboard (**Webhooks → Add New Webhook**), set URL to `https://<your-tunnel-domain>/api/payments/webhook/`, select events `payment.captured`, `order.paid`, and `payment.failed`, and copy the secret into `RAZORPAY_WEBHOOK_SECRET` in `backend\.env`.

---

## 9. Running Automated Tests

### Backend Test Suite (Auth, Permissions, Products, Payments, BI, Engagement & Operations)
```powershell
cd backend
.\venv\Scripts\python.exe manage.py test accounts products payments dashboard engagement operations --verbosity=2
```

### Frontend Component Tests & Production Build Check
```powershell
cd frontend
npm test -- --run
npm run build
```

---

## 10. Key API Endpoints

| Area | Endpoint | Description |
| --- | --- | --- |
| Auth | `POST /api/auth/register/`, `POST /api/auth/login/`, `POST /api/auth/token/refresh/`, `POST /api/auth/logout/` | JWT registration, email login, refresh, blacklist logout |
| Profile | `GET/PATCH /api/auth/profile/`, `POST /api/auth/change-password/`, `GET/POST /api/auth/addresses/` | Profile, password & saved addresses |
| Catalog | `GET /api/categories/`, `GET /api/categories/brands/`, `GET /api/products/`, `GET /api/products/<slug>/` | Public browsing, search, filters, sorting, pagination |
| Cart | `GET /api/cart/`, `POST /api/cart/add/`, `PATCH/DELETE /api/cart/items/<id>/`, `POST /api/cart/clear/` | Stock-validated persistent cart |
| Wishlist | `GET /api/wishlist/`, `POST /api/wishlist/add/`, `DELETE /api/wishlist/remove/<product_id>/` | Persistent wishlist |
| Coupons | `GET /api/coupons/active/`, `POST /api/coupons/validate/` | Coupon listing & validation |
| Orders | `POST /api/orders/checkout/`, `GET /api/orders/`, `GET /api/orders/invoices/`, `GET /api/orders/<num>/`, `POST /api/orders/<num>/cancel/`, `GET /api/orders/<num>/invoice/` | Atomic checkout (with loyalty & gift cards), shipment events, invoice history, PDF |
| Payments | `POST /api/payments/verify/`, `POST /api/payments/failure/`, `POST /api/payments/retry/<num>/`, `POST /api/payments/webhook/` | Razorpay signature & webhook verification |
| AI & Shopping | `POST /api/products/ai-assistant/`, `GET /api/products/nl-search/`, `GET /api/products/compare/`, `GET /api/products/<slug>/emi/` | AI shopping advisor, NL search, AI spec verdict, EMI calculator |
| Engagement | `GET /api/auth/personal-dashboard/`, `/api/engagement/loyalty/`, `/referrals/`, `/gift-cards/`, `/warranties/`, `/check-pincode/`, `/notifications/` | Loyalty points, referrals, gift cards, warranties, PIN checker, notifications |
| Reviews | `GET/POST /api/reviews/product/<slug>/`, `PATCH/DELETE /api/reviews/<id>/`, `GET /api/reviews/featured/` | Verified customer reviews |
| Operations & Owner | `/api/health/`, `/api/operations/bi/`, `/monitoring/`, `/suppliers/`, `/purchase-orders/`, `/warehouses/`, `/stock-transfers/`, `/products/export-csv/`, `/products/import-csv/`, `/backup/` | Profit/margin BI, forecasting, supply chain, bulk CSV, health & DB snapshots |
| Owner Dashboard | `GET /api/dashboard/overview/`, `GET /api/dashboard/orders/`, `GET /api/dashboard/customers/`, `GET /api/dashboard/inventory/`, `POST /api/products/<slug>/adjust-stock/` | Store owner operations |

---

## 11. Database Backup & Recovery

Create compressed `.json.gz` PostgreSQL backups inside `backend/backups/` (gitignored):

```powershell
cd backend
.\venv\Scripts\python.exe manage.py backup_db
.\venv\Scripts\python.exe manage.py restore_db backups\<snapshot-file>.json.gz
```

---

## 12. Production Deployment Architecture (Vercel + Render)

ElectroNova remains **local-first** for development (`localhost:5173` & `127.0.0.1:8000`) and includes production blueprints for later deployment:

- **Backend (Render)**: Configured via `render.yaml` and `backend/build.sh` (`gunicorn electronova.wsgi:application`, `whitenoise`, managed PostgreSQL via `DATABASE_URL`, `/api/health/` health check). Set `REDIS_URL`, `CELERY_BROKER_URL`, `RAZORPAY_*`, `ALLOWED_HOSTS`, and `CORS_ALLOWED_ORIGINS` in Render Dashboard.
- **Frontend (Vercel)**: Configured via `frontend/vercel.json` (SPA fallback rewrites, PWA `sw.js` & `manifest.webmanifest` headers). Set `VITE_API_BASE_URL` to your Render API URL (`https://<backend>.onrender.com/api`).

---

## 13. Common Errors & Solutions

- **`Razorpay TEST MODE keys are not configured in backend/.env`**: Add `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` to `backend\.env` and restart Django.
- **PostgreSQL authentication error (`password authentication failed`)**: Ensure `DB_PASSWORD` in `backend\.env` matches your local `postgres` user password.
- **CORS error in browser**: Confirm frontend runs at `http://localhost:5173` and `CORS_ALLOWED_ORIGINS` in `backend\.env` includes `http://localhost:5173`.
- **Product images not loading**: Confirm Django is running on `http://127.0.0.1:8000` with `DEBUG=True` and `python manage.py seed_electronova` completed successfully.
