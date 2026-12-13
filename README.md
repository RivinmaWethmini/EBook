# Booklane

A library and book rental management system built with MongoDB, Express.js, React and Node.js.

Users can browse a catalog of 24 books, register and log in, manage a rental cart (including as a guest), and check out with stock-safe transactions and email confirmation.

## Features

1. **User Accounts & Authentication** — Register, log in and log out. Passwords hashed with bcrypt. JWT stored in an HttpOnly cookie with double-submit CSRF protection.
2. **Book Catalog with GridFS Covers** — 24 seeded books across four categories (Fiction, Non-Fiction, Academic, Comics) and three formats (Hardcover, Paperback, E-Book). Cover images stored in MongoDB GridFS, not as external URLs.
3. **Search, Filters & Pagination** — Search by title, author or description. Filter by category, format and availability. Filters combine using `$elemMatch`. Paginated results (`?page=1&limit=10`).
4. **Rental Cart** — Add books with a selected format, update quantities, remove items. Guest cart persists in localStorage and merges into the authenticated cart on login, adjusting for stock.
5. **Checkout & Rental Orders** — Flat rental fee per copy (LKR 150.00), 14-day due date. MongoDB replica-set transaction with atomic stock decrements and idempotency-key protection.
6. **Rental Confirmation Email** — Sent after checkout via Nodemailer. Includes book titles, formats, quantities, total fee, order ID, rental date and due date.

## Tech Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 18, Vite 6, React Router v7, Axios, plain CSS |
| Backend | Node.js, Express 4, Mongoose 9, Multer 2, Nodemailer 10, bcrypt, jsonwebtoken, Helmet |
| Database | MongoDB with GridFS and replica-set transactions |
| Testing | Node.js built-in test runner (`node:test`) and Supertest |

## Getting Started

### Prerequisites

- **Node.js >= 20.19** (required by Mongoose 9)
- **MongoDB 6+** running as a replica set, or a MongoDB Atlas cluster
- **MongoDB Shell (mongosh)** — needed to initialize the local replica set
- **Git**
- **GitHub repository access** — this is a private repository; request access from the owner if needed

### 1. Clone and install

```bash
git clone https://github.com/RivinmaWethmini/EBook.git
cd EBook
npm ci --prefix server
npm ci --prefix client
```

### 2. Set up MongoDB replica set

Checkout uses multi-document transactions, which require a replica set even for local development.

**Option A — Local single-node replica set:**

Start `mongod` with `--replSet rs0`:

```bash
# Windows (PowerShell)
mkdir C:\data\reading-room-rs0 -Force
& "C:\Program Files\MongoDB\Server\8.3\bin\mongod.exe" --dbpath C:\data\reading-room-rs0 --port 27017 --bind_ip 127.0.0.1 --replSet rs0

# macOS / Linux
mkdir -p ~/data/reading-room-rs0
mongod --dbpath ~/data/reading-room-rs0 --port 27017 --bind_ip 127.0.0.1 --replSet rs0
```

Then initialize the replica set once:

```bash
mongosh --eval 'rs.initiate({ _id: "rs0", members: [{ _id: 0, host: "127.0.0.1:27017" }] })'
```

If port 27017 is already occupied (e.g. by a standalone MongoDB Windows service), use port 27018 instead — pass `--port 27018` to `mongod`, initialize with `127.0.0.1:27018`, and update `MONGODB_URI` accordingly.

**Option B — MongoDB Atlas:**

Atlas clusters are replica sets by default. Paste your SRV connection string into `MONGODB_URI`.

### 3. Configure environment variables

```bash
# macOS / Linux
cp server/.env.example server/.env
cp client/.env.example client/.env

# Windows (PowerShell)
Copy-Item server\.env.example server\.env
Copy-Item client\.env.example client\.env
```

Generate a JWT secret and add it to `server/.env`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

**Server environment variables** (`server/.env`):

| Variable | Description | Default |
| --- | --- | --- |
| `MONGODB_URI` | MongoDB replica-set connection string | `mongodb://127.0.0.1:27017/reading_room?replicaSet=rs0` |
| `JWT_SECRET` | Signing key for JWTs (>= 32 chars in production) | *(required)* |
| `PORT` | Backend HTTP port | `5000` |
| `CLIENT_ORIGIN` | Allowed CORS origin | `http://localhost:5173` |
| `EMAIL_MODE` | `json`, `ethereal` or `smtp` (see below) | `json` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | SMTP credentials when `EMAIL_MODE=smtp` | *(empty)* |
| `RENTAL_FEE_MINOR` | Fee per copy in minor units (15000 = LKR 150.00) | `15000` |
| `RENTAL_PERIOD_DAYS` | Rental duration | `14` |
| `BCRYPT_ROUNDS` | bcrypt work factor | `12` |

All variables and their defaults are documented in `server/.env.example`.

**Client environment variables** (`client/.env`):

| Variable | Default |
| --- | --- |
| `VITE_API_BASE_URL` | `/api` |

### 4. Seed the database

```bash
npm run seed --prefix server
```

Seeds 24 books and streams their generated placeholder cover images from `server/src/scripts/demo-covers/` into GridFS. If the cover files are missing, the seeder generates them automatically. Safe to re-run — it won't duplicate books or orphan files.

### 5. Start the application

Run in two terminals:

```bash
# Backend (http://localhost:5000)
npm run dev --prefix server

# Frontend (http://localhost:5173)
npm run dev --prefix client
```

Open **http://localhost:5173** in a browser. Vite proxies `/api` requests to the backend.

Health check: `GET http://localhost:5000/api/health` returns `{ "success": true, "data": { "status": "ok" } }`.

### Email configuration

| Mode | What it does | How to test |
| --- | --- | --- |
| `json` (default) | Generates the full email payload locally using Nodemailer's JSON transport. **No email is actually sent** — the payload is logged to the server console for inspection. | Check the server console output after checkout. Useful for verifying email content and structure without any network calls. |
| `ethereal` (recommended for reviewers) | Provisions a disposable [Ethereal](https://ethereal.email) test inbox automatically. A real email is sent to this temporary inbox. | The checkout response includes a preview URL — open it in a browser to see the fully rendered confirmation email. No personal email account needed. |
| `smtp` | Sends a real email via the configured SMTP server. | Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER` and `SMTP_PASS` in `server/.env`. |

To verify the confirmation email end-to-end, set `EMAIL_MODE=ethereal` in `server/.env` — it requires no signup or credentials and provides a clickable link to view the rendered email in a browser. The default `json` mode is useful during development but only logs the email payload to the console; it does not deliver an email.

## API Endpoints

All responses follow `{ success, message?, data? }` or `{ success: false, code, message, details? }`.

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/auth/csrf-token` | Public | Issues CSRF token |
| `POST` | `/api/auth/register` | Public (rate-limited) | Register, sets JWT + CSRF cookies |
| `POST` | `/api/auth/login` | Public (rate-limited) | Login with generic failure message |
| `POST` | `/api/auth/logout` | CSRF | Clears cookies |
| `GET` | `/api/auth/me` | Authenticated | Current user profile |
| `GET` | `/api/books` | Public | Paginated catalog with `search`, `category`, `format`, `availability` |
| `GET` | `/api/books/:id` | Public | Book details |
| `GET` | `/api/books/:id/cover` | Public | Streams cover image from GridFS |
| `POST` | `/api/admin/books` | Admin + CSRF | Create book |
| `POST` | `/api/admin/books/:id/cover` | Admin + CSRF | Upload cover (multipart `cover` field) |
| `GET` | `/api/cart` | Authenticated | Cart with server-calculated totals |
| `POST` | `/api/cart/items` | Authenticated + CSRF | Add item with stock check |
| `PATCH` | `/api/cart/items/:itemId` | Authenticated + CSRF | Update quantity or format |
| `DELETE` | `/api/cart/items/:itemId` | Authenticated + CSRF | Remove item |
| `POST` | `/api/cart/merge` | Authenticated + CSRF | Merge guest cart, returns stock adjustment notices |
| `POST` | `/api/rentals/checkout` | Authenticated + CSRF + `Idempotency-Key` | Atomic checkout with stock decrement and email |
| `GET` | `/api/rentals` | Authenticated | Rental history |
| `GET` | `/api/rentals/:id` | Authenticated | Single order receipt |

## Database Models

- **User** — `name`, `email` (unique), `passwordHash` (excluded from queries), `role` (`member` | `admin`).
- **Book** — `title`, `author`, `description`, `category`, `formats: [{ format, availableCopies }]`, `coverImageId` (GridFS ref), `rentalFeeMinor`.
- **Cart** — `user` (1:1), `items: [{ book, format, quantity }]`.
- **RentalOrder** — `orderNumber`, `user`, `idempotencyKey`, `items` (with title/author snapshots), `totalFeeMinor`, `dueDate`, `emailStatus`.
- **GridFS bucket** (`bookCovers`) — stores validated cover image binaries.

## Architecture

Backend follows MVC + service layer: Routes → Middleware → Validators → Controllers → Services → Models.

Services: `CoverImageService` (GridFS upload/download, magic-byte validation), `CartService` (CRUD, merge), `RentalService` (transactional checkout, history), `EmailService` (Nodemailer).

## Tests

```bash
npm test --prefix server    # 7 suites (spawns a temporary replica set automatically)
npm test --prefix client    # 1 suite
npm run build --prefix client  # production build
```

Server test results (7/7 pass):

```
ok 1 - Authentication: register, duplicate email, login, validation, JWT, CSRF, logout
ok 2 - Catalog & GridFS: seed, cover streaming, search, filters, $elemMatch, pagination
ok 3 - Cart: persistence, duplicate combining, guest merge with stock adjustments
ok 4 - Checkout: fee calculation, due date, idempotency, concurrency, rollback, email
ok 5 - imageSignature: JPEG, PNG, WebP headers; rejects SVG/text/EXE
ok 6 - escapeRegex and formatMinorCurrency
ok 7 - auth rate limiter returns 429
```

To run server tests against an existing replica set, set `TEST_MONGODB_URI` before running.

## Security

- Passwords: bcrypt with configurable cost factor; hash excluded from all queries and JSON serialization.
- CSRF: double-submit cookie verified with `crypto.timingSafeEqual`.
- Input safety: recursive NoSQL injection sanitization, ObjectId validation, escaped regex, 100 KB body limit.
- Upload hardening: Multer temp-file + magic-byte signature check (first 12 bytes) before GridFS streaming; temp files cleaned in `finally`.
- Authorization: cart and rental queries always scoped to `req.user._id`; fees and stock computed server-side only.
- Headers: Helmet, restricted CORS, rate limiting on auth endpoints.

## Technical Decisions

- **Integer currency** — fees stored in minor units (15000 = LKR 150.00) to avoid floating-point rounding.
- **`$elemMatch` filtering** — ensures format and availability match the same embedded inventory entry.
- **Conditional atomic stock updates** — `findOneAndUpdate` with `$elemMatch` + `$inc` inside a transaction prevents overselling and rolls back on failure.
- **Idempotent checkout** — compound unique index `{ user, idempotencyKey }` on `RentalOrder` prevents duplicate orders on retries.
- **Post-commit email** — sent after `session.withTransaction()` so SMTP failures never roll back a confirmed rental.

## Known Limitations

- No admin UI. Admin endpoints (`/api/admin/books`) require setting a user's `role` to `"admin"` directly in MongoDB.
- Mock checkout only — no real payment processing or book-return workflow.
- Checkout requires a MongoDB replica set; standalone `mongod` without `--replSet` will reject transactions.

## Book Cover Images

The 24 cover images in `server/src/scripts/demo-covers/` are original geometric placeholder graphics generated programmatically by `server/src/scripts/generateDemoCovers.js`. They are not publisher cover artwork and contain no copyrighted material. To use real cover art, upload replacements through the admin cover endpoint (`POST /api/admin/books/:id/cover`).
