# Booklane — MERN Stack Library & Book Rental Management System

A full-stack Library & Book Rental Management System built with MongoDB, Express.js, React (Vite), and Node.js. It provides an editorial bookstore landing page (`/`), a searchable book catalog (`/books`) with MongoDB GridFS cover streaming, guest and authenticated rental carts with automatic login merge, atomic transaction-backed checkout with concurrency and idempotency protection, and post-commit Nodemailer confirmation emails.

## Implemented Features

- **User Accounts & Authentication**
  - Registration (`name`, `email`, `password`), login, logout, and authenticated profile (`/api/auth/me`).
  - Passwords hashed with `bcrypt`; emails trimmed, lowercased, and enforced unique at the MongoDB index level.
  - Signed JWT stored in an `HttpOnly` cookie with double-submit cookie CSRF protection on state-changing requests.
  - Generic login failure messages to reduce account enumeration.
- **Book Catalog & MongoDB GridFS Covers**
  - 24 seeded books across all four required categories (`Fiction`, `Non-Fiction`, `Academic`, `Comics`) and formats (`Hardcover`, `Paperback`, `E-Book`) with per-format stock counts.
  - Reusable Multer disk-upload + magic-byte signature validation + streaming GridFS upload/download (`CoverImageService`).
  - Admin-only catalog creation and cover replacement endpoints (`POST /api/admin/books`, `POST /api/admin/books/:id/cover`).
  - Repeatable idempotent seeding script reusing `CoverImageService` without duplicating books or orphaning GridFS files.
- **Database-Level Search, Filters & Pagination**
  - Escaped regex search across `title`, `author`, and `description`.
  - Combined filtering by `category`, `format`, and `availability` (`available` | `all`), using `$elemMatch` so format and stock availability match the same embedded inventory entry.
  - Validated, bounded database-side pagination (`page`, `limit`, `totalBooks`, `totalPages`).
- **Guest & Authenticated Rental Cart**
  - Guest cart persisted in `localStorage` (non-sensitive identifiers and display metadata only).
  - Authenticated cart stored per user in MongoDB with server-side stock and format validation.
  - Automatic guest-to-account merge on login/registration: combines duplicate `(book, format)` entries, adjusts quantities to live stock, informs the user of any adjustments, and clears `localStorage` only after server sync succeeds.
- **Stock-Safe Mock Checkout & Rental History**
  - Server-side fee calculation in integer minor units (default flat fee: `LKR 150.00` = `15000` minor units per copy) and automatic 14-day due date.
  - MongoDB replica-set transaction combining conditional atomic stock decrements (`$elemMatch` + `$inc`), order creation with book title snapshots, and cart clearing.
  - Per-user `Idempotency-Key` protection preventing duplicate orders from accidental double submissions or retries.
  - Order confirmation receipt page and authenticated rental history page.
- **Post-Commit Confirmation Emails**
  - Reusable Nodemailer transporter dispatched strictly **after** the checkout transaction commits.
  - Supports safe development `json` transport (default), Ethereal test inbox, and standard SMTP via environment variables.
  - Email delivery failure is logged safely and recorded on the order (`emailStatus: 'FAILED'`) without rolling back the confirmed rental.

## Technology Stack

- **Frontend:** React 18, Vite 6, JavaScript, React Router v7, Axios, React Context API, plain CSS with custom properties (Cream `#F3EEE3`, Ink Black `#111111`, Burnt Orange `#D9541E`).
- **Backend:** Node.js (v20+), Express.js v4, Mongoose v9, Multer v2, Nodemailer v10, bcrypt v6, jsonwebtoken, Helmet, express-rate-limit, cookie-parser, cors, dotenv.
- **Database:** MongoDB with GridFS (`bookCovers` bucket) and Replica Set (`rs0`) for multi-document ACID transactions.
- **Testing:** Node.js built-in test runner (`node:test`, `node:assert`) and Supertest against a real local MongoDB replica set.

## Architecture Overview

The backend follows a lightweight **MVC + Service Layer** structure:

- **Routes (`src/routes/`)** wire HTTP endpoints to middleware and controllers.
- **Middleware (`src/middleware/`)** handles cross-cutting concerns: JWT auth, admin role check, double-submit CSRF verification, rate limiting, NoSQL key sanitization, ObjectId validation, Multer temp uploads, and centralized error formatting.
- **Validators (`src/validators/`)** validate and normalize request bodies and query parameters before business logic runs.
- **Controllers (`src/controllers/`)** translate HTTP requests/responses cleanly without embedding business rules.
- **Services (`src/services/`)** encapsulate cohesive business rules using focused classes:
  - `CoverImageService` — magic-byte signature validation and GridFS streaming upload/download/cleanup.
  - `CartService` — authenticated cart CRUD, stock validation, and guest-cart merge reconciliation.
  - `RentalService` — idempotent, transaction-backed checkout with conditional stock decrements and rental history queries.
  - `EmailService` — lazy reusable Nodemailer transporter and confirmation email composition.
- **Models (`src/models/`)** define Mongoose schemas, validations, and query indexes.

## Folder Structure

```text
.
├── client/
│   ├── src/
│   │   ├── components/       # Navbar, BookCard, Pagination, AlertBanner, ProtectedRoute
│   │   ├── context/          # AuthContext, CartContext (guest + DB merge)
│   │   ├── hooks/            # useDebounce
│   │   ├── pages/            # Home, Catalog (/books), BookDetail, Cart, OrderConfirmation, RentalHistory, Login, Register
│   │   ├── services/         # Axios instance + auth, book, cart, rental API clients
│   │   ├── styles/           # variables.css, global.css
│   │   ├── utils/            # formatters, guestCartStorage
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── tests/                # guestCartStorage unit test
│   ├── .env.example
│   ├── vite.config.js
│   └── package.json
├── server/
│   ├── src/
│   │   ├── config/           # env.js, db.js, gridfs.js
│   │   ├── controllers/      # authController, bookController, cartController, rentalController
│   │   ├── middleware/       # auth, csrf, error, rateLimit, sanitize, upload, validateObjectId
│   │   ├── models/           # User, Book, Cart, RentalOrder
│   │   ├── routes/           # authRoutes, bookRoutes, adminBookRoutes, cartRoutes, rentalRoutes
│   │   ├── scripts/          # bookSeedData.js, generateDemoCovers.js, seedBooks.js, demo-covers/
│   │   ├── services/         # CoverImageService, CartService, RentalService, EmailService
│   │   ├── utils/            # AppError, asyncHandler, currency, imageSignature, regex
│   │   ├── validators/       # authValidator, bookValidator, cartValidator, rentalValidator
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/                # Integration & unit tests (with local replica-set harness)
│   ├── .env.example
│   └── package.json
├── .gitignore
└── README.md
```

## Database Schema & Relationships

- **`User`** (`users`)
  - `name`, `email` (unique, normalized lowercase), `passwordHash` (`select: false`), `role` (`member` | `admin`), timestamps.
- **`Book`** (`books`)
  - `slug` (unique), `title`, `author`, `description`, `category` (`Fiction` | `Non-Fiction` | `Academic` | `Comics`), `formats: [{ format, availableCopies }]`, `coverImageId` (`ObjectId` referencing GridFS `bookCovers.files`), `rentalFeeMinor` (integer minor units), timestamps.
  - Indexes: `{ category: 1, 'formats.format': 1, 'formats.availableCopies': 1 }`, `{ title: 1 }`, `{ author: 1 }`, `{ createdAt: -1 }`.
- **`Cart`** (`carts`)
  - `user` (`ObjectId` ref `User`, unique — 1:1 with user), `items: [{ book (ref Book), format, quantity }]`, timestamps.
- **`RentalOrder`** (`rentalorders`)
  - `orderNumber` (unique), `user` (`ObjectId` ref `User` — 1:N), `idempotencyKey`, `items: [{ book, titleSnapshot, authorSnapshot, format, quantity, rentalFeeMinor, lineTotalMinor }]`, `rentalFeePerBookMinor`, `totalFeeMinor`, `currency`, `orderDate`, `dueDate`, `status`, `emailStatus`, `emailError`, timestamps.
  - Indexes: `{ user: 1, idempotencyKey: 1 }` (unique), `{ user: 1, orderDate: -1 }`.
- **GridFS Bucket (`bookCovers.files` & `bookCovers.chunks`)**
  - Stores validated cover image binaries streamed directly from Multer temp files or local demo covers.

## Prerequisites & MongoDB Replica-Set Requirement

Multi-document ACID transactions in MongoDB **require a replica set** (even for single-node local development). Standalone `mongod` instances without `--replSet` will reject transactions during checkout.

### Option A: Local Single-Node Replica Set (Recommended for Local Dev)

1. Start `mongod` with `--replSet rs0`:

   **Windows (PowerShell):**
   ```powershell
   mkdir C:\data\reading-room-rs0 -Force
   & "C:\Program Files\MongoDB\Server\8.3\bin\mongod.exe" --dbpath C:\data\reading-room-rs0 --port 27017 --bind_ip 127.0.0.1 --replSet rs0
   ```

   **macOS / Linux:**
   ```bash
   mkdir -p ~/data/reading-room-rs0
   mongod --dbpath ~/data/reading-room-rs0 --port 27017 --bind_ip 127.0.0.1 --replSet rs0
   ```

2. Initialize the replica set once (using `mongosh`, or via Node if `mongosh` is not installed):

   ```bash
   mongosh --eval 'rs.initiate({ _id: "rs0", members: [{ _id: 0, host: "127.0.0.1:27017" }] })'
   ```

3. Use this connection string in `server/.env`:
   ```env
   MONGODB_URI=mongodb://127.0.0.1:27017/reading_room?replicaSet=rs0
   ```
   *(If a standalone MongoDB Windows service is already running on port `27017`, run the replica-set `mongod` on `--port 27018`, initialize `rs0` with `127.0.0.1:27018`, and set `MONGODB_URI=mongodb://127.0.0.1:27018/reading_room?replicaSet=rs0`.)*

### Option B: MongoDB Atlas

MongoDB Atlas clusters run as replica sets by default. Paste your Atlas SRV connection string into `MONGODB_URI` in `server/.env`.

## Installation & Setup

### 1. Install Dependencies

```bash
npm install --prefix server
npm install --prefix client
```

### 2. Configure Environment Variables

Copy the example environment files:

**Windows (PowerShell):**
```powershell
Copy-Item server\.env.example server\.env
Copy-Item client\.env.example client\.env
```

**macOS / Linux:**
```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

Update `server/.env` with a strong `JWT_SECRET` (at least 32 random characters) and your `MONGODB_URI`:

| Variable | Description | Default |
| --- | --- | --- |
| `NODE_ENV` | `development`, `test`, or `production` | `development` |
| `PORT` | Backend HTTP port | `5000` |
| `CLIENT_ORIGIN` | Allowed frontend CORS origin | `http://localhost:5173` |
| `MONGODB_URI` | MongoDB replica-set URI | `mongodb://127.0.0.1:27017/reading_room?replicaSet=rs0` |
| `MONGODB_MAX_POOL_SIZE` | Bounded connection pool max size | `10` |
| `MONGODB_MIN_POOL_SIZE` | Bounded connection pool min size | `2` |
| `JWT_SECRET` | Secret key for signing JWTs (required >=32 chars in prod) | *(set in `.env`)* |
| `JWT_EXPIRES_IN` | Token & cookie lifetime | `7d` |
| `BCRYPT_ROUNDS` | bcrypt work factor | `12` |
| `COOKIE_SECURE` | Set `true` behind HTTPS in production | `false` (`true` in prod) |
| `COOKIE_SAME_SITE` | Cookie `SameSite` policy (`lax`, `strict`, `none`) | `lax` |
| `RENTAL_CURRENCY` | Display currency code | `LKR` |
| `RENTAL_FEE_MINOR` | Flat fee per book copy in minor units (`15000` = LKR 150.00) | `15000` |
| `RENTAL_PERIOD_DAYS` | Rental duration in days | `14` |
| `MAX_COVER_SIZE_BYTES` | Maximum cover upload size | `2097152` (2 MB) |
| `EMAIL_MODE` | `json` (safe default), `ethereal`, or `smtp` | `json` |
| `EMAIL_FROM` | Sender header for confirmation emails | `Booklane <noreply@booklane.local>` |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` / `SMTP_USER` / `SMTP_PASS` | SMTP server credentials when `EMAIL_MODE=smtp` | *(empty)* |

### 3. Seed the Book Catalog

Ensure MongoDB is running, then run:

```bash
npm run seed --prefix server
```

This seeds 24 real books and streams their optimized local cover images (`server/src/scripts/demo-covers/*.jpg`) into MongoDB GridFS using `CoverImageService` — no external image URLs are used at runtime. Re-running the command is safe and idempotent — it never drops collections, duplicates books, or creates orphaned GridFS files.

#### Book Cover Image Attribution & Redistribution Note

The 24 low-resolution book cover thumbnails bundled in `server/src/scripts/demo-covers/` were retrieved from the [Open Library Covers API](https://openlibrary.org/dev/docs/api/covers) strictly for non-commercial educational and technical assessment demonstration. Publisher cover artwork remains the copyright of the respective publishers and rights holders; before commercial or public production redistribution, replace these demo assets with licensed or publisher-authorized cover artwork via the admin cover upload endpoint (`POST /api/admin/books/:id/cover`).

### 4. Run the Application

In two separate terminals:

```bash
# Terminal 1 — Backend API (http://localhost:5000)
npm run dev --prefix server

# Terminal 2 — Frontend React App (http://localhost:5173)
npm run dev --prefix client
```

Vite proxies `/api` requests to `http://localhost:5000`, allowing HTTP-only auth cookies and CSRF cookies to work cleanly in development.

### 5. Configuring Development Email Delivery

- **`EMAIL_MODE=json` (Default):** Uses Nodemailer's built-in JSON transport. Generates the full email payload locally without sending external emails to real addresses.
- **`EMAIL_MODE=ethereal`:** Automatically provisions a disposable Nodemailer Ethereal test account and returns a clickable preview URL in the checkout response and order confirmation banner.
- **`EMAIL_MODE=smtp`:** Connects to any SMTP server configured via `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, and `SMTP_PASS`.

## API Endpoint Summary

All endpoints return a consistent JSON envelope (`{ success, message?, data? }` or `{ success: false, code, message, details? }`).

### Authentication
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/auth/csrf-token` | Public | Issues a CSRF token cookie & payload |
| `POST` | `/api/auth/register` | Public (Rate-limited) | Registers user, hashes password, sets HTTP-only JWT + CSRF cookies |
| `POST` | `/api/auth/login` | Public (Rate-limited) | Authenticates user with generic failure message, sets cookies |
| `POST` | `/api/auth/logout` | CSRF-protected | Clears authentication and CSRF cookies |
| `GET` | `/api/auth/me` | Authenticated | Returns current user profile (never includes password hash) |

### Book Catalog & Covers
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/books` | Public | Paginated catalog with `search`, `category`, `format`, `availability`, `page`, `limit` |
| `GET` | `/api/books/:id` | Public | Single book details and per-format stock |
| `GET` | `/api/books/:id/cover` | Public | Streams book cover image directly from GridFS |
| `POST` | `/api/admin/books` | Admin + CSRF | Creates a new book record |
| `POST` | `/api/admin/books/:id/cover` | Admin + CSRF | Validates image signature & streams cover (`cover` multipart field) to GridFS |

### Rental Cart
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/cart` | Authenticated | Retrieves user's hydrated cart with server-calculated totals |
| `POST` | `/api/cart/items` | Authenticated + CSRF | Adds a book+format item with stock check |
| `PATCH` | `/api/cart/items/:itemId` | Authenticated + CSRF | Updates quantity/format of an owned cart item |
| `DELETE` | `/api/cart/items/:itemId` | Authenticated + CSRF | Removes an owned cart item |
| `POST` | `/api/cart/merge` | Authenticated + CSRF | Merges guest `localStorage` cart into MongoDB cart, returning stock adjustment notices |

### Rentals & Checkout
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/rentals/checkout` | Authenticated + CSRF + `Idempotency-Key` | Atomic transaction checkout, conditional stock decrement, post-commit confirmation email |
| `GET` | `/api/rentals` | Authenticated | Paginated rental history for the signed-in user |
| `GET` | `/api/rentals/:id` | Authenticated | Single rental order receipt (strictly owner-scoped) |

## Running Tests & Production Build

```bash
# Backend integration & unit tests (automatically spawns a temporary local MongoDB replica set)
npm test --prefix server

# Frontend unit tests
npm test --prefix client

# Production frontend build check
npm run build --prefix client
```

If you prefer running backend tests against an already-running replica set instead of letting the test harness launch `mongod`, set `TEST_MONGODB_URI` before running `npm test --prefix server`.

## Security Considerations

- **Password Security:** `bcrypt` hashing (cost 12 by default), `passwordHash` excluded from queries (`select: false`) and serialization (`toJSON`).
- **Session & CSRF Protection:** JWT stored in an `HttpOnly`, `SameSite=Lax` (`Secure` in production) cookie, paired with double-submit `csrf_token` cookie + `X-CSRF-Token` header verification using `crypto.timingSafeEqual`.
- **Input & Query Safety:** Recursive NoSQL injection sanitization rejecting `$` operators, dotted keys, and prototype-pollution keys; ObjectId validation; escaped MongoDB regex queries; strict body size limit (`100kb`).
- **Upload Hardening:** Multer writes uploads to `os.tmpdir()` with a 2 MB size cap; `CoverImageService` reads only the first 12 bytes to verify real JPEG/PNG/WebP magic-byte signatures, rejects SVG/executables/spoofed files, streams directly to GridFS, and reliably deletes temp files in `finally`.
- **Authorization & Integrity:** Cart and rental endpoints always scope queries to `req.user._id`. Prices, rental durations, and stock checks are computed exclusively on the backend.
- **Headers & Abuse Protection:** Helmet security headers, restricted CORS (`CLIENT_ORIGIN`), and rate limiting (`429`) on login/register endpoints.

## Important Technical Decisions

- **Minor Currency Units:** Monetary values are stored as integers (`15000` for `LKR 150.00`) to avoid floating-point rounding drift.
- **Format & Availability Matching (`$elemMatch`):** Querying `{ formats: { $elemMatch: { format, availableCopies: { $gt: 0 } } } }` ensures that filtering by a format and availability matches the *same* embedded inventory record rather than one format matching the name and a different format having stock.
- **Atomic Conditional Stock Updates Inside Transactions:** Combining a MongoDB replica-set transaction with `Book.findOneAndUpdate({ _id, formats: { $elemMatch: { format, availableCopies: { $gte: qty } } } }, { $inc: { 'formats.$.availableCopies': -qty } })` prevents overselling under concurrent checkout requests and rolls back all stock changes if any later item fails.
- **Idempotent Checkout:** A compound unique index `{ user: 1, idempotencyKey: 1 }` on `RentalOrder` guarantees repeated submissions or network retries return the existing order rather than charging or decrementing stock twice.
- **Post-Commit Email Delivery:** Sending emails outside and after `session.withTransaction(...)` keeps database transactions short and guarantees that transient SMTP issues never roll back a valid rental.

## Known Limitations

- **Single-Admin Seeding / No Admin UI:** An admin dashboard is intentionally out of scope. To test `POST /api/admin/books` or `POST /api/admin/books/:id/cover`, update a registered user's `role` field to `"admin"` directly in MongoDB.
- **Mock Checkout & Returns:** Payment processing and librarian book-return workflows (restoring stock when a member returns a copy) are outside the scope of this assignment.
- **Replica Set Required:** Running checkout requires a MongoDB replica set (`rs0` locally or MongoDB Atlas); standalone MongoDB without `--replSet` does not support multi-document transactions.
