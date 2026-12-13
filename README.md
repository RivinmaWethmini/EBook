# Booklane

Library and book rental management system built with the MERN stack (MongoDB, Express, React, Node.js).

Users can browse books, register/login, add books to a cart (even without logging in), and go through a checkout process that decrements stock and sends a confirmation email.

## What's in the app

1. **Registration & login** with bcrypt password hashing and JWT auth (HttpOnly cookie + CSRF protection)
2. **Book catalog** with 24 seeded books across Fiction, Non-Fiction, Academic and Comics categories, in Hardcover/Paperback/E-Book formats. Cover images are stored in MongoDB GridFS.
3. **Search and filtering** by title/author/description, category, format and availability. Filters work together and results are paginated.
4. **Rental cart** that works for guests (localStorage) and logged-in users (MongoDB). Guest cart merges into the user's cart on login with stock adjustments.
5. **Checkout** with a flat rental fee (LKR 150 per copy), 14-day due date, and MongoDB transactions to safely decrement stock. Idempotency key prevents duplicate orders.
6. **Confirmation email** via Nodemailer after checkout, with rental summary, order ID and due date.

## Tech stack

- **Frontend:** React 18, Vite 6, React Router v7, Axios, CSS
- **Backend:** Node.js, Express 4, Mongoose 9, Multer 2, Nodemailer 10, bcrypt, jsonwebtoken, Helmet
- **Database:** MongoDB with GridFS for cover images, replica set for transactions
- **Tests:** Node built-in test runner + Supertest

## Setup

### What you need

- Node.js 20.19+ (Mongoose 9 requires this)
- MongoDB 6+ as a replica set, or MongoDB Atlas
- mongosh (to initialize the replica set)

### Clone and install

```bash
git clone https://github.com/RivinmaWethmini/EBook.git
cd EBook
npm ci --prefix server
npm ci --prefix client
```

### MongoDB replica set

The checkout flow uses transactions, which need a replica set. Even locally, you can't use a standalone `mongod` for this.

**Local setup:**

```bash
# Windows PowerShell
mkdir C:\data\reading-room-rs0 -Force
& "C:\Program Files\MongoDB\Server\8.3\bin\mongod.exe" --dbpath C:\data\reading-room-rs0 --port 27017 --bind_ip 127.0.0.1 --replSet rs0

# macOS / Linux
mkdir -p ~/data/reading-room-rs0
mongod --dbpath ~/data/reading-room-rs0 --port 27017 --bind_ip 127.0.0.1 --replSet rs0
```

Initialize once:

```bash
mongosh --eval 'rs.initiate({ _id: "rs0", members: [{ _id: 0, host: "127.0.0.1:27017" }] })'
```

If 27017 is taken (e.g. by a MongoDB Windows service), use `--port 27018` and update `MONGODB_URI` in your `.env`.

**Atlas:** Just paste your SRV connection string into `MONGODB_URI`. Atlas clusters are already replica sets.

### Environment variables

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

On Windows: `Copy-Item server\.env.example server\.env` (same for client).

Generate a JWT secret:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Paste it into `JWT_SECRET` in `server/.env`. The main variables:

| Variable | What it's for | Default |
| --- | --- | --- |
| `MONGODB_URI` | Database connection string | `mongodb://127.0.0.1:27017/reading_room?replicaSet=rs0` |
| `JWT_SECRET` | Signs auth tokens (32+ chars in prod) | needs to be set |
| `PORT` | Backend port | `5000` |
| `CLIENT_ORIGIN` | Frontend URL for CORS | `http://localhost:5173` |
| `EMAIL_MODE` | `json`, `ethereal` or `smtp` | `json` |
| `RENTAL_FEE_MINOR` | Fee per copy in minor units (15000 = LKR 150) | `15000` |
| `RENTAL_PERIOD_DAYS` | How many days per rental | `14` |

See `server/.env.example` for the full list. The client just needs `VITE_API_BASE_URL=/api` (already in the example).

### Seed the books

```bash
npm run seed --prefix server
```

This adds the 24 books and their cover images into MongoDB/GridFS. You can run it again safely.

### Run it

```bash
# Terminal 1 - backend
npm run dev --prefix server

# Terminal 2 - frontend
npm run dev --prefix client
```

Open http://localhost:5173. Vite proxies API calls to the backend at port 5000.

Health check: `GET http://localhost:5000/api/health`

### Testing the confirmation email

The app supports three email modes:

- **`json` (default)** logs the email payload to the console. Nothing actually gets sent, but you can see what the email would contain.
- **`ethereal`** creates a temporary test inbox automatically. After checkout you get a URL to view the actual rendered email in a browser. No real email account needed. This is the best way to test it.
- **`smtp`** sends real emails. Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` in the `.env`.

To try it: set `EMAIL_MODE=ethereal`, do a checkout, and click the preview link.

## API endpoints

Responses use `{ success, data }` or `{ success: false, code, message }`.

| Method | Endpoint | Auth | What it does |
| --- | --- | --- | --- |
| GET | `/api/auth/csrf-token` | — | Get CSRF token |
| POST | `/api/auth/register` | rate-limited | Create account |
| POST | `/api/auth/login` | rate-limited | Log in |
| POST | `/api/auth/logout` | CSRF | Log out |
| GET | `/api/auth/me` | auth | Get current user |
| GET | `/api/books` | — | List books (search, filter, paginate) |
| GET | `/api/books/:id` | — | Single book |
| GET | `/api/books/:id/cover` | — | Cover image from GridFS |
| POST | `/api/admin/books` | admin | Add a book |
| POST | `/api/admin/books/:id/cover` | admin | Upload cover image |
| GET | `/api/cart` | auth | Get cart |
| POST | `/api/cart/items` | auth + CSRF | Add to cart |
| PATCH | `/api/cart/items/:itemId` | auth + CSRF | Update quantity/format |
| DELETE | `/api/cart/items/:itemId` | auth + CSRF | Remove from cart |
| POST | `/api/cart/merge` | auth + CSRF | Merge guest cart |
| POST | `/api/rentals/checkout` | auth + CSRF + idempotency key | Checkout |
| GET | `/api/rentals` | auth | Rental history |
| GET | `/api/rentals/:id` | auth | Single order |

## Database

Four models + GridFS:

- **User** — name, email (unique), passwordHash (never returned in queries), role
- **Book** — title, author, description, category, formats array with per-format stock, coverImageId pointing to GridFS
- **Cart** — one per user, with items (book ref, format, quantity)
- **RentalOrder** — order number, user, items with title snapshots, total fee, due date, email status. Has a unique compound index on user + idempotency key.
- **GridFS** (`bookCovers` bucket) for cover image storage

## How the backend is organized

Standard MVC with a service layer: routes → middleware → validators → controllers → services → models.

The services handle the main logic: `CoverImageService` for GridFS uploads with magic-byte validation, `CartService` for cart operations and guest merge, `RentalService` for transactional checkout, and `EmailService` for Nodemailer.

## Tests

```bash
npm test --prefix server    # 7 test suites, starts its own MongoDB
npm test --prefix client    # 1 suite
npm run build --prefix client
```

All passing:

```
ok 1 - Authentication: register, duplicate email, login, validation, JWT, CSRF, logout
ok 2 - Catalog & GridFS: seed, cover streaming, search, filters, $elemMatch, pagination
ok 3 - Cart: persistence, duplicate combining, guest merge with stock adjustments
ok 4 - Checkout: fee calculation, due date, idempotency, concurrency, rollback, email
ok 5 - imageSignature: JPEG, PNG, WebP headers; rejects SVG/text/EXE
ok 6 - escapeRegex and formatMinorCurrency
ok 7 - auth rate limiter returns 429
```

You can also point tests at your own replica set with `TEST_MONGODB_URI`.

## Security notes

- Passwords hashed with bcrypt (cost 12), hash never included in API responses
- CSRF with double-submit cookies, checked using `crypto.timingSafeEqual`
- NoSQL injection sanitization on all inputs, MongoDB regex characters escaped
- Cover uploads validated by reading magic bytes (first 12 bytes), not trusting the file extension
- Cart and rental queries always filtered by the logged-in user's ID
- Helmet headers, CORS restricted to `CLIENT_ORIGIN`, rate limiting on login/register

## Some design decisions

- Fees stored as integers in minor units (15000 = LKR 150.00) to avoid floating-point issues
- `$elemMatch` for filtering so that format and stock availability match on the same inventory entry
- Stock decrements use `findOneAndUpdate` with `$elemMatch` + `$inc` inside a transaction, so concurrent checkouts can't oversell
- Idempotency key with a unique index prevents duplicate orders if someone double-clicks checkout
- Emails sent after the transaction commits, so a failed email doesn't roll back a valid order

## Limitations

- No admin dashboard. To use the admin endpoints, set a user's role to `"admin"` directly in MongoDB.
- Mock checkout only. No real payments or book return flow.
- Needs a MongoDB replica set for checkout. A standalone `mongod` won't work for transactions.

## Cover images

The 24 covers in `server/src/scripts/demo-covers/` are generated placeholder graphics (geometric shapes and colors) created by `generateDemoCovers.js`. They don't use any copyrighted artwork. You can upload real covers through the admin endpoint if needed.
