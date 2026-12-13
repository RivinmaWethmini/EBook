process.env.NODE_ENV = 'test';
process.env.BCRYPT_ROUNDS = '6';
process.env.DISABLE_RATE_LIMIT_FOR_TESTS = 'true';
process.env.EMAIL_MODE = 'json';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const jwt = require('jsonwebtoken');
const request = require('supertest');

const env = require('../src/config/env');
const { connectDatabase } = require('../src/config/db');
const { getCoverBucket } = require('../src/config/gridfs');
const { User } = require('../src/models/User');
const { Book } = require('../src/models/Book');
const { Cart } = require('../src/models/Cart');
const { RentalOrder } = require('../src/models/RentalOrder');
const { seedCatalog } = require('../src/scripts/seedBooks');
const { EmailService } = require('../src/services/EmailService');
const { RentalService } = require('../src/services/RentalService');
const createApp = require('../src/app');
const {
  startTestMongoReplSet,
  extractCookies,
  formatCookieHeader,
} = require('./helpers/testEnv');

let mongoInstance;
let app;

async function registerAndLoginAgent(userData) {
  const res = await request(app).post('/api/auth/register').send(userData);
  assert.equal(res.status, 201, `Expected 201 registering ${userData.email}, got ${res.status}`);
  const cookies = extractCookies(res.headers['set-cookie']);
  return {
    user: res.body.data.user,
    cookies,
    cookieHeader: formatCookieHeader(cookies),
    csrfToken: cookies.csrf_token,
  };
}

test.before(async () => {
  mongoInstance = await startTestMongoReplSet();
  await connectDatabase(mongoInstance.uri);
  // Ensure unique indexes are built before concurrent tests run.
  await Promise.all([
    User.init(),
    Book.init(),
    Cart.init(),
    RentalOrder.init(),
  ]);
  app = createApp();
});

test.after(async () => {
  if (mongoInstance) {
    await mongoInstance.stop();
  }
});

test('1. Authentication: register, duplicate email, login, invalid credentials, validation, JWT, CSRF, logout', async () => {
  // Successful registration
  const regRes = await request(app).post('/api/auth/register').send({
    name: 'Amaya Perera',
    email: '  Amaya.Perera@Example.com ',
    password: 'StrongPassword123',
  });
  assert.equal(regRes.status, 201);
  assert.equal(regRes.body.success, true);
  assert.equal(regRes.body.data.user.email, 'amaya.perera@example.com');
  assert.equal('passwordHash' in regRes.body.data.user, false);
  assert.equal('password' in regRes.body.data.user, false);

  const cookies = extractCookies(regRes.headers['set-cookie']);
  assert.ok(cookies.auth_token, 'HTTP-only auth cookie must be set');
  assert.ok(cookies.csrf_token, 'CSRF cookie must be set');
  assert.ok(
    regRes.headers['set-cookie'].some((c) => c.startsWith('auth_token=') && /HttpOnly/i.test(c)),
    'auth_token cookie must be HttpOnly'
  );

  // Duplicate email (case-insensitive)
  const dupRes = await request(app).post('/api/auth/register').send({
    name: 'Another User',
    email: 'amaya.perera@example.com',
    password: 'AnotherPassword123',
  });
  assert.equal(dupRes.status, 409);

  // Invalid input validation
  const badInputRes = await request(app).post('/api/auth/register').send({
    name: 'A',
    email: 'not-an-email',
    password: '123',
  });
  assert.equal(badInputRes.status, 400);
  assert.equal(badInputRes.body.code, 'VALIDATION_ERROR');
  assert.ok(Array.isArray(badInputRes.body.details) && badInputRes.body.details.length === 3);

  // NoSQL injection rejection
  const noSqlRes = await request(app).post('/api/auth/login').send({
    email: { $ne: '' },
    password: 'StrongPassword123',
  });
  assert.equal(noSqlRes.status, 400);
  assert.equal(noSqlRes.body.code, 'INVALID_INPUT');

  // Invalid credentials return generic message for both wrong password and unknown email
  const wrongPwRes = await request(app).post('/api/auth/login').send({
    email: 'amaya.perera@example.com',
    password: 'WrongPassword999',
  });
  const unknownEmailRes = await request(app).post('/api/auth/login').send({
    email: 'nobody@example.com',
    password: 'StrongPassword123',
  });
  assert.equal(wrongPwRes.status, 401);
  assert.equal(unknownEmailRes.status, 401);
  assert.equal(wrongPwRes.body.message, unknownEmailRes.body.message);

  // Successful login
  const loginRes = await request(app).post('/api/auth/login').send({
    email: 'AMAYA.PERERA@EXAMPLE.COM',
    password: 'StrongPassword123',
  });
  assert.equal(loginRes.status, 200);
  const loginCookies = extractCookies(loginRes.headers['set-cookie']);

  // Authenticated profile retrieval
  const meRes = await request(app)
    .get('/api/auth/me')
    .set('Cookie', formatCookieHeader(loginCookies));
  assert.equal(meRes.status, 200);
  assert.equal(meRes.body.data.user.email, 'amaya.perera@example.com');

  // Unauthorized access without token
  const unauthMe = await request(app).get('/api/auth/me');
  assert.equal(unauthMe.status, 401);
  const unauthCart = await request(app).get('/api/cart');
  assert.equal(unauthCart.status, 401);

  // Expired JWT rejected
  const expiredToken = jwt.sign({ sub: regRes.body.data.user.id, role: 'member' }, env.jwtSecret, {
    expiresIn: '-10s',
  });
  const expiredRes = await request(app)
    .get('/api/auth/me')
    .set('Cookie', `auth_token=${expiredToken}`);
  assert.equal(expiredRes.status, 401);

  // Invalid JWT rejected
  const badJwtRes = await request(app)
    .get('/api/auth/me')
    .set('Cookie', 'auth_token=not.a.valid.jwt');
  assert.equal(badJwtRes.status, 401);

  // CSRF check blocks state-changing cookie request without X-CSRF-Token
  const missingCsrfLogout = await request(app)
    .post('/api/auth/logout')
    .set('Cookie', formatCookieHeader(loginCookies));
  assert.equal(missingCsrfLogout.status, 403);
  assert.equal(missingCsrfLogout.body.code, 'CSRF_TOKEN_INVALID');

  // Logout succeeds with matching CSRF token
  const logoutRes = await request(app)
    .post('/api/auth/logout')
    .set('Cookie', formatCookieHeader(loginCookies))
    .set('X-CSRF-Token', loginCookies.csrf_token);
  assert.equal(logoutRes.status, 200);
});

test('2. Catalog & GridFS: repeatable seed (24 books), cover streaming, invalid uploads, search, filters, $elemMatch, pagination', async () => {
  // First seed run
  const firstSeed = await seedCatalog({ silent: true });
  assert.ok(firstSeed.createdCount >= 20, 'Must seed at least 20 books');
  const initialBookCount = await Book.countDocuments();
  assert.equal(initialBookCount, 24);

  const bucket = getCoverBucket();
  const initialCoverCount = await bucket.find({}).toArray().then((files) => files.length);
  assert.equal(initialCoverCount, 24);

  // Second seed run must be idempotent (no duplicate books or orphaned GridFS files)
  const secondSeed = await seedCatalog({ silent: true });
  assert.equal(secondSeed.createdCount, 0);
  assert.equal(secondSeed.uploadedCoverCount, 0);
  assert.equal(await Book.countDocuments(), 24);
  const secondCoverCount = await bucket.find({}).toArray().then((files) => files.length);
  assert.equal(secondCoverCount, 24);

  // Public book listing + pagination boundaries
  const page1 = await request(app).get('/api/books?page=1&limit=10');
  assert.equal(page1.status, 200);
  assert.equal(page1.body.data.books.length, 10);
  assert.equal(page1.body.data.pagination.totalBooks, 24);
  assert.equal(page1.body.data.pagination.totalPages, 3);

  const page3 = await request(app).get('/api/books?page=3&limit=10');
  assert.equal(page3.status, 200);
  assert.equal(page3.body.data.books.length, 4);

  const beyondPage = await request(app).get('/api/books?page=99&limit=10');
  assert.equal(beyondPage.status, 200);
  assert.equal(beyondPage.body.data.books.length, 0);

  const invalidPage = await request(app).get('/api/books?page=0');
  assert.equal(invalidPage.status, 400);

  // Page size capped at MAX_LIMIT (24)
  const hugeLimit = await request(app).get('/api/books?limit=500');
  assert.equal(hugeLimit.status, 200);
  assert.equal(hugeLimit.body.data.pagination.limit, 24);

  // GridFS image retrieval streams valid JPEG or PNG cover
  const sampleBook = page1.body.data.books[0];
  const coverRes = await request(app).get(`/api/books/${sampleBook.id}/cover`);
  assert.equal(coverRes.status, 200);
  assert.ok(
    ['image/jpeg', 'image/png', 'image/webp'].includes(coverRes.headers['content-type']),
    `Unexpected cover content-type: ${coverRes.headers['content-type']}`
  );
  const isJpeg =
    coverRes.body[0] === 0xff && coverRes.body[1] === 0xd8 && coverRes.body[2] === 0xff;
  const isPng =
    coverRes.body[0] === 0x89 &&
    coverRes.body[1] === 0x50 &&
    coverRes.body[2] === 0x4e &&
    coverRes.body[3] === 0x47;
  assert.ok(isJpeg || isPng, 'Streamed GridFS cover must start with valid JPEG or PNG magic bytes');

  // Public detail endpoint + ObjectId validation
  const detailRes = await request(app).get(`/api/books/${sampleBook.id}`);
  assert.equal(detailRes.status, 200);
  assert.equal(detailRes.body.data.book.title, sampleBook.title);

  const badIdRes = await request(app).get('/api/books/not-an-objectid');
  assert.equal(badIdRes.status, 400);

  // Search by title, author, and description + combined filters
  const combinedRes = await request(app).get(
    '/api/books?search=java&category=Academic&format=Paperback&availability=available&page=1&limit=10'
  );
  assert.equal(combinedRes.status, 200);
  assert.ok(combinedRes.body.data.books.length >= 1);
  assert.ok(
    combinedRes.body.data.books.some((b) => b.slug === 'effective-java'),
    'Combined search+category+format+availability must find Effective Java'
  );

  // Search by author
  const authorRes = await request(app).get('/api/books?search=Fitzgerald');
  assert.equal(authorRes.status, 200);
  assert.equal(authorRes.body.data.books.length, 1);
  assert.equal(authorRes.body.data.books[0].slug, 'the-great-gatsby');

  // Search by description keyword with regex special chars escaped safely
  const regexEscapeRes = await request(app).get('/api/books?search=TCP/IP');
  assert.equal(regexEscapeRes.status, 200);
  assert.equal(regexEscapeRes.body.data.books.length, 1);

  // Format + availability MUST match the SAME format entry ($elemMatch check):
  // "Designing Data-Intensive Applications" has Hardcover: 4, Paperback: 0, E-Book: 8.
  const sameEntryAvailable = await request(app).get(
    '/api/books?search=Data-Intensive&format=Paperback&availability=available'
  );
  assert.equal(sameEntryAvailable.status, 200);
  assert.equal(
    sameEntryAvailable.body.data.books.length,
    0,
    'Book with 0 Paperback copies must NOT match format=Paperback&availability=available'
  );

  const sameEntryAll = await request(app).get(
    '/api/books?search=Data-Intensive&format=Paperback&availability=all'
  );
  assert.equal(sameEntryAll.status, 200);
  assert.equal(sameEntryAll.body.data.books.length, 1);

  // No matching books
  const emptySearch = await request(app).get('/api/books?search=nonexistentxyztitle999');
  assert.equal(emptySearch.status, 200);
  assert.equal(emptySearch.body.data.books.length, 0);
  assert.equal(emptySearch.body.data.pagination.totalBooks, 0);
  assert.equal(emptySearch.body.data.pagination.totalPages, 0);

  // Admin cover upload authorization & invalid image signature validation
  const memberAgent = await registerAndLoginAgent({
    name: 'Regular Member',
    email: 'member.upload@example.com',
    password: 'Password123!',
  });

  // Non-admin blocked with 403
  const forbiddenUpload = await request(app)
    .post(`/api/admin/books/${sampleBook.id}/cover`)
    .set('Cookie', memberAgent.cookieHeader)
    .set('X-CSRF-Token', memberAgent.csrfToken)
    .attach('cover', Buffer.from('<svg></svg>'), { filename: 'evil.svg', contentType: 'image/svg+xml' });
  assert.equal(forbiddenUpload.status, 403);

  // Promote a dedicated admin user directly in DB to test protected upload pipeline
  const adminAgent = await registerAndLoginAgent({
    name: 'Catalog Admin',
    email: 'admin.upload@example.com',
    password: 'Password123!',
  });
  await User.updateOne({ _id: adminAgent.user.id }, { $set: { role: 'admin' } });

  // Spoofed PNG (wrong magic bytes, declared image/png) rejected by signature check
  const spoofedRes = await request(app)
    .post(`/api/admin/books/${sampleBook.id}/cover`)
    .set('Cookie', adminAgent.cookieHeader)
    .set('X-CSRF-Token', adminAgent.csrfToken)
    .attach('cover', Buffer.from('MZ_FAKE_EXECUTABLE_CONTENT'), {
      filename: 'spoofed.png',
      contentType: 'image/png',
    });
  assert.equal(spoofedRes.status, 400);
  assert.equal(spoofedRes.body.code, 'INVALID_IMAGE_SIGNATURE');

  // SVG file rejected
  const svgRes = await request(app)
    .post(`/api/admin/books/${sampleBook.id}/cover`)
    .set('Cookie', adminAgent.cookieHeader)
    .set('X-CSRF-Token', adminAgent.csrfToken)
    .attach('cover', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), {
      filename: 'vector.svg',
      contentType: 'image/svg+xml',
    });
  assert.equal(svgRes.status, 400);

  // Oversized file (>2MB) rejected with 413
  const bigBuffer = Buffer.alloc(env.maxCoverSizeBytes + 1024, 0x41);
  const bigRes = await request(app)
    .post(`/api/admin/books/${sampleBook.id}/cover`)
    .set('Cookie', adminAgent.cookieHeader)
    .set('X-CSRF-Token', adminAgent.csrfToken)
    .attach('cover', bigBuffer, { filename: 'huge.png', contentType: 'image/png' });
  assert.equal(bigRes.status, 413);

  // Valid JPEG cover upload replaces existing GridFS cover without leaving orphans
  const validCoverPath = path.join(
    __dirname,
    '../src/scripts/demo-covers/effective-java.jpg'
  );
  const validUpload = await request(app)
    .post(`/api/admin/books/${sampleBook.id}/cover`)
    .set('Cookie', adminAgent.cookieHeader)
    .set('X-CSRF-Token', adminAgent.csrfToken)
    .attach('cover', validCoverPath);
  assert.equal(validUpload.status, 200);
  const postUploadCoverCount = await bucket.find({}).toArray().then((files) => files.length);
  assert.equal(postUploadCoverCount, 24, 'Old GridFS cover must be deleted on replacement');
});

test('3. Cart: persistence, duplicate combining, validation, guest merge with stock adjustments, cross-user ownership', async () => {
  const userA = await registerAndLoginAgent({
    name: 'Cart User A',
    email: 'carta@example.com',
    password: 'Password123!',
  });
  const userB = await registerAndLoginAgent({
    name: 'Cart User B',
    email: 'cartb@example.com',
    password: 'Password123!',
  });

  const javaBook = await Book.findOne({ slug: 'effective-java' }).lean();
  const dbBook = await Book.findOne({ slug: 'designing-data-intensive-applications' }).lean();

  // Add item to authenticated cart
  const add1 = await request(app)
    .post('/api/cart/items')
    .set('Cookie', userA.cookieHeader)
    .set('X-CSRF-Token', userA.csrfToken)
    .send({ bookId: String(javaBook._id), format: 'Hardcover', quantity: 1 });
  assert.equal(add1.status, 200);
  assert.equal(add1.body.data.cart.totalQuantity, 1);

  // Duplicate book+format combines quantity
  const addDup = await request(app)
    .post('/api/cart/items')
    .set('Cookie', userA.cookieHeader)
    .set('X-CSRF-Token', userA.csrfToken)
    .send({ bookId: String(javaBook._id), format: 'Hardcover', quantity: 1 });
  assert.equal(addDup.status, 200);
  assert.equal(addDup.body.data.cart.items.length, 1);
  assert.equal(addDup.body.data.cart.items[0].quantity, 2);

  // Exceeding available stock (Hardcover has 2 copies) fails with 409
  const overStock = await request(app)
    .post('/api/cart/items')
    .set('Cookie', userA.cookieHeader)
    .set('X-CSRF-Token', userA.csrfToken)
    .send({ bookId: String(javaBook._id), format: 'Hardcover', quantity: 1 });
  assert.equal(overStock.status, 409);

  // Invalid quantity rejected
  const badQty = await request(app)
    .post('/api/cart/items')
    .set('Cookie', userA.cookieHeader)
    .set('X-CSRF-Token', userA.csrfToken)
    .send({ bookId: String(javaBook._id), format: 'Paperback', quantity: -2 });
  assert.equal(badQty.status, 400);

  const nonIntQty = await request(app)
    .post('/api/cart/items')
    .set('Cookie', userA.cookieHeader)
    .set('X-CSRF-Token', userA.csrfToken)
    .send({ bookId: String(javaBook._id), format: 'Paperback', quantity: 1.5 });
  assert.equal(nonIntQty.status, 400);

  // Unavailable format rejected
  const bookWithoutEbook = await Book.findOne({ slug: 'computer-networking-top-down' }).lean();
  const badFormat = await request(app)
    .post('/api/cart/items')
    .set('Cookie', userA.cookieHeader)
    .set('X-CSRF-Token', userA.csrfToken)
    .send({ bookId: String(bookWithoutEbook._id), format: 'E-Book', quantity: 1 });
  assert.equal(badFormat.status, 400);

  // Cross-user cart item modification/deletion blocked (User B cannot touch User A's itemId)
  const userAItemId = addDup.body.data.cart.items[0].id;
  const crossPatch = await request(app)
    .patch(`/api/cart/items/${userAItemId}`)
    .set('Cookie', userB.cookieHeader)
    .set('X-CSRF-Token', userB.csrfToken)
    .send({ quantity: 1 });
  assert.equal(crossPatch.status, 404);

  const crossDelete = await request(app)
    .delete(`/api/cart/items/${userAItemId}`)
    .set('Cookie', userB.cookieHeader)
    .set('X-CSRF-Token', userB.csrfToken);
  assert.equal(crossDelete.status, 404);

  // Guest cart merge: combines duplicate (javaBook Hardcover: 2 existing + 3 guest -> capped to 2),
  // removes out-of-stock (dbBook Paperback has 0 copies), and adds valid item (javaBook Paperback: 2)
  const mergeRes = await request(app)
    .post('/api/cart/merge')
    .set('Cookie', userA.cookieHeader)
    .set('X-CSRF-Token', userA.csrfToken)
    .send({
      items: [
        { bookId: String(javaBook._id), format: 'Hardcover', quantity: 3 },
        { bookId: String(dbBook._id), format: 'Paperback', quantity: 1 },
        { bookId: String(javaBook._id), format: 'Paperback', quantity: 2 },
      ],
    });
  assert.equal(mergeRes.status, 200);
  assert.equal(mergeRes.body.data.cart.items.length, 2);
  const mergedHardcover = mergeRes.body.data.cart.items.find((i) => i.format === 'Hardcover');
  const mergedPaperback = mergeRes.body.data.cart.items.find((i) => i.format === 'Paperback');
  assert.equal(mergedHardcover.quantity, 2);
  assert.equal(mergedPaperback.quantity, 2);
  assert.equal(mergeRes.body.data.adjustments.length, 2);

  // Update & delete item
  const patchRes = await request(app)
    .patch(`/api/cart/items/${mergedPaperback.id}`)
    .set('Cookie', userA.cookieHeader)
    .set('X-CSRF-Token', userA.csrfToken)
    .send({ quantity: 1 });
  assert.equal(patchRes.status, 200);
  assert.equal(patchRes.body.data.cart.totalQuantity, 3);

  const delRes = await request(app)
    .delete(`/api/cart/items/${mergedPaperback.id}`)
    .set('Cookie', userA.cookieHeader)
    .set('X-CSRF-Token', userA.csrfToken);
  assert.equal(delRes.status, 200);
  assert.equal(delRes.body.data.cart.items.length, 1);
});

test('4. Checkout: server fee calculation, 14-day due date, empty cart, idempotency, concurrency, rollback, email success & failure', async () => {
  const sentEmails = [];
  const captureTransporter = {
    async sendMail(mailOptions) {
      sentEmails.push(mailOptions);
      return { messageId: 'test-msg-001' };
    },
  };
  const testRentalService = new RentalService({
    emailService: new EmailService({ transporter: captureTransporter }),
  });
  const testApp = createApp({ rentalService: testRentalService });

  const regRes = await request(testApp).post('/api/auth/register').send({
    name: 'Checkout Reader',
    email: 'checkout.reader@example.com',
    password: 'Password123!',
  });
  assert.equal(regRes.status, 201);
  const cookies = extractCookies(regRes.headers['set-cookie']);
  const cookieHeader = formatCookieHeader(cookies);
  const csrfToken = cookies.csrf_token;

  // Empty cart checkout -> 400
  const emptyCheckout = await request(testApp)
    .post('/api/rentals/checkout')
    .set('Cookie', cookieHeader)
    .set('X-CSRF-Token', csrfToken)
    .set('Idempotency-Key', 'empty_cart_key_001')
    .send({});
  assert.equal(emptyCheckout.status, 400);
  assert.equal(emptyCheckout.body.code, 'EMPTY_CART');

  // Add 2 copies of Paperback + 1 copy of Hardcover (3 copies total -> LKR 450.00 = 45000 minor units)
  const book = await Book.findOne({ slug: 'the-great-gatsby' }).lean();
  const initialPaperbackStock = book.formats.find((f) => f.format === 'Paperback').availableCopies;
  const initialHardcoverStock = book.formats.find((f) => f.format === 'Hardcover').availableCopies;

  await request(testApp)
    .post('/api/cart/items')
    .set('Cookie', cookieHeader)
    .set('X-CSRF-Token', csrfToken)
    .send({ bookId: String(book._id), format: 'Paperback', quantity: 2 });
  await request(testApp)
    .post('/api/cart/items')
    .set('Cookie', cookieHeader)
    .set('X-CSRF-Token', csrfToken)
    .send({ bookId: String(book._id), format: 'Hardcover', quantity: 1 });

  // Submit checkout with tampered client price (must be ignored by backend!)
  const idemKey = 'checkout_idem_key_0001';
  const checkoutRes = await request(testApp)
    .post('/api/rentals/checkout')
    .set('Cookie', cookieHeader)
    .set('X-CSRF-Token', csrfToken)
    .set('Idempotency-Key', idemKey)
    .send({ totalFeeMinor: 1, rentalFeeMinor: 1 });
  assert.equal(checkoutRes.status, 201);
  assert.equal(checkoutRes.body.data.idempotentReplay, false);

  const order = checkoutRes.body.data.order;
  assert.equal(order.totalFeeMinor, 45000);
  assert.equal(order.totalFeeFormatted, 'LKR 450.00');
  assert.equal(order.emailStatus, 'SENT');

  // Verify exact 14-day rental due date
  const diffDays =
    (new Date(order.dueDate).getTime() - new Date(order.orderDate).getTime()) /
    (24 * 60 * 60 * 1000);
  assert.equal(diffDays, 14);

  // Verify stock decremented accurately
  const updatedBook = await Book.findById(book._id).lean();
  assert.equal(
    updatedBook.formats.find((f) => f.format === 'Paperback').availableCopies,
    initialPaperbackStock - 2
  );
  assert.equal(
    updatedBook.formats.find((f) => f.format === 'Hardcover').availableCopies,
    initialHardcoverStock - 1
  );

  // Verify confirmation email contains all mandatory fields
  assert.equal(sentEmails.length, 1);
  const emailText = sentEmails[0].text;
  assert.match(emailText, /Checkout Reader/);
  assert.match(emailText, new RegExp(order.orderNumber));
  assert.match(emailText, /The Great Gatsby/);
  assert.match(emailText, /Paperback/);
  assert.match(emailText, /Hardcover/);
  assert.match(emailText, /LKR 450\.00/);

  // Duplicate submission with the same Idempotency-Key replays existing order without double decrement
  const replayRes = await request(testApp)
    .post('/api/rentals/checkout')
    .set('Cookie', cookieHeader)
    .set('X-CSRF-Token', csrfToken)
    .set('Idempotency-Key', idemKey)
    .send({});
  assert.equal(replayRes.status, 200);
  assert.equal(replayRes.body.data.idempotentReplay, true);
  assert.equal(replayRes.body.data.order.id, order.id);
  assert.equal(sentEmails.length, 1, 'Replay must not re-send email');

  // Rental history + order detail ownership check
  const historyRes = await request(testApp)
    .get('/api/rentals')
    .set('Cookie', cookieHeader);
  assert.equal(historyRes.status, 200);
  assert.equal(historyRes.body.data.orders.length, 1);

  const otherUserRes = await request(testApp).post('/api/auth/register').send({
    name: 'Other Reader',
    email: 'other.reader@example.com',
    password: 'Password123!',
  });
  const otherCookies = extractCookies(otherUserRes.headers['set-cookie']);
  const crossOrderRes = await request(testApp)
    .get(`/api/rentals/${order.id}`)
    .set('Cookie', formatCookieHeader(otherCookies));
  assert.equal(crossOrderRes.status, 404);

  // Concurrent checkout race for last 1 copy: exactly 1 succeeds, 1 gets 409, stock never < 0
  const scarceBook = await Book.findOne({ slug: 'spider-man-blue' }).lean();
  // Spider-Man: Blue has Hardcover: 1 copy!
  assert.equal(scarceBook.formats.find((f) => f.format === 'Hardcover').availableCopies, 1);

  const racer1Res = await request(testApp).post('/api/auth/register').send({
    name: 'Racer One',
    email: 'racer1@example.com',
    password: 'Password123!',
  });
  const racer2Res = await request(testApp).post('/api/auth/register').send({
    name: 'Racer Two',
    email: 'racer2@example.com',
    password: 'Password123!',
  });
  const r1Cookies = extractCookies(racer1Res.headers['set-cookie']);
  const r2Cookies = extractCookies(racer2Res.headers['set-cookie']);

  await Promise.all([
    request(testApp)
      .post('/api/cart/items')
      .set('Cookie', formatCookieHeader(r1Cookies))
      .set('X-CSRF-Token', r1Cookies.csrf_token)
      .send({ bookId: String(scarceBook._id), format: 'Hardcover', quantity: 1 }),
    request(testApp)
      .post('/api/cart/items')
      .set('Cookie', formatCookieHeader(r2Cookies))
      .set('X-CSRF-Token', r2Cookies.csrf_token)
      .send({ bookId: String(scarceBook._id), format: 'Hardcover', quantity: 1 }),
  ]);

  const [raceA, raceB] = await Promise.all([
    request(testApp)
      .post('/api/rentals/checkout')
      .set('Cookie', formatCookieHeader(r1Cookies))
      .set('X-CSRF-Token', r1Cookies.csrf_token)
      .set('Idempotency-Key', 'race_key_user_1'),
    request(testApp)
      .post('/api/rentals/checkout')
      .set('Cookie', formatCookieHeader(r2Cookies))
      .set('X-CSRF-Token', r2Cookies.csrf_token)
      .set('Idempotency-Key', 'race_key_user_2'),
  ]);

  const statuses = [raceA.status, raceB.status].sort();
  assert.deepEqual(statuses, [201, 409], 'Exactly one concurrent checkout must succeed and one fail with 409');

  const postRaceBook = await Book.findById(scarceBook._id).lean();
  assert.equal(
    postRaceBook.formats.find((f) => f.format === 'Hardcover').availableCopies,
    0,
    'Stock must end at 0 and never go negative'
  );

  // Transaction failure and rollback verification
  const rollbackBook = await Book.findOne({ slug: '1984' }).lean();
  const beforeRollbackStock = rollbackBook.formats.find((f) => f.format === 'Paperback').availableCopies;

  await request(testApp)
    .post('/api/cart/items')
    .set('Cookie', cookieHeader)
    .set('X-CSRF-Token', csrfToken)
    .send({ bookId: String(rollbackBook._id), format: 'Paperback', quantity: 2 });

  const checkoutUserDoc = await User.findById(regRes.body.data.user.id).lean();
  await assert.rejects(
    () =>
      testRentalService.checkout(checkoutUserDoc, {
        idempotencyKey: 'rollback_test_key_01',
        simulatePostStockFailure: true,
      }),
    /Simulated transaction failure/
  );

  const afterRollbackBook = await Book.findById(rollbackBook._id).lean();
  assert.equal(
    afterRollbackBook.formats.find((f) => f.format === 'Paperback').availableCopies,
    beforeRollbackStock,
    'Stock must be rolled back completely on transaction failure'
  );
  const rolledBackOrder = await RentalOrder.findOne({ idempotencyKey: 'rollback_test_key_01' }).lean();
  assert.equal(rolledBackOrder, null, 'No order should persist after rollback');
  const intactCart = await Cart.findOne({ user: checkoutUserDoc._id }).lean();
  assert.equal(intactCart.items.length, 1, 'Cart must remain intact after rollback');

  // Email delivery failure MUST NOT roll back a committed rental order
  const failingEmailService = new EmailService({
    transporter: {
      async sendMail() {
        throw new Error('SMTP connection refused');
      },
    },
  });
  const failingEmailRentalService = new RentalService({ emailService: failingEmailService });
  const failingEmailApp = createApp({ rentalService: failingEmailRentalService });

  const emailFailCheckout = await request(failingEmailApp)
    .post('/api/rentals/checkout')
    .set('Cookie', cookieHeader)
    .set('X-CSRF-Token', csrfToken)
    .set('Idempotency-Key', 'email_fail_checkout_01')
    .send({});

  assert.equal(emailFailCheckout.status, 201, 'Committed rental must succeed even when email fails');
  assert.equal(emailFailCheckout.body.data.order.emailStatus, 'FAILED');
  assert.equal(emailFailCheckout.body.data.emailDelivery.status, 'FAILED');

  const afterEmailFailBook = await Book.findById(rollbackBook._id).lean();
  assert.equal(
    afterEmailFailBook.formats.find((f) => f.format === 'Paperback').availableCopies,
    beforeRollbackStock - 2,
    'Stock must remain decremented when only email delivery fails'
  );
  const persistedOrder = await RentalOrder.findById(emailFailCheckout.body.data.order.id).lean();
  assert.ok(persistedOrder);
  assert.equal(persistedOrder.emailStatus, 'FAILED');
});
