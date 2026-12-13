const crypto = require('crypto');
const mongoose = require('mongoose');
const env = require('../config/env');
const { Cart } = require('../models/Cart');
const { Book } = require('../models/Book');
const { RentalOrder } = require('../models/RentalOrder');
const defaultEmailService = require('./EmailService');
const AppError = require('../utils/AppError');
const { formatMinorCurrency } = require('../utils/currency');

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function generateOrderNumber(orderDate) {
  const datePart = orderDate.toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `RR-${datePart}-${randomPart}`;
}

function serializeOrder(order) {
  const currency = order.currency || env.rentalCurrency;
  return {
    id: String(order._id),
    orderNumber: order.orderNumber,
    userId: String(order.user),
    status: order.status,
    currency,
    rentalFeePerBookMinor: order.rentalFeePerBookMinor,
    rentalFeePerBookFormatted: formatMinorCurrency(order.rentalFeePerBookMinor, currency),
    totalFeeMinor: order.totalFeeMinor,
    totalFeeFormatted: formatMinorCurrency(order.totalFeeMinor, currency),
    orderDate: order.orderDate,
    dueDate: order.dueDate,
    emailStatus: order.emailStatus,
    items: order.items.map((item) => ({
      bookId: String(item.book),
      title: item.titleSnapshot,
      author: item.authorSnapshot,
      format: item.format,
      quantity: item.quantity,
      rentalFeeMinor: item.rentalFeeMinor,
      rentalFeeFormatted: formatMinorCurrency(item.rentalFeeMinor, currency),
      lineTotalMinor: item.lineTotalMinor,
      lineTotalFormatted: formatMinorCurrency(item.lineTotalMinor, currency),
    })),
    createdAt: order.createdAt,
  };
}

class RentalService {
  constructor({ emailService = defaultEmailService } = {}) {
    this.emailService = emailService;
  }

  /**
   * Executes an atomic, stock-safe mock checkout using a MongoDB replica-set transaction,
   * conditional inventory decrements, and idempotency protection.
   * Sends confirmation email only after the transaction commits.
   */
  async checkout(user, { idempotencyKey, simulatePostStockFailure = false }) {
    const existingOrder = await RentalOrder.findOne({
      user: user._id,
      idempotencyKey,
    }).lean();

    if (existingOrder) {
      return {
        order: serializeOrder(existingOrder),
        idempotentReplay: true,
        emailDelivery: {
          status: existingOrder.emailStatus,
          previewUrl: null,
        },
      };
    }

    const session = await mongoose.startSession();
    let committedOrderDoc = null;

    try {
      await session.withTransaction(async () => {
        const cart = await Cart.findOne({ user: user._id }).session(session);
        if (!cart || cart.items.length === 0) {
          throw new AppError(400, 'Your rental cart is empty.', { code: 'EMPTY_CART' });
        }

        // Load all referenced books in one batched query inside the transaction.
        const uniqueBookIds = [...new Set(cart.items.map((item) => String(item.book)))];
        const books = await Book.find({ _id: { $in: uniqueBookIds } })
          .select('title author formats rentalFeeMinor')
          .session(session);
        const bookMap = new Map(books.map((book) => [String(book._id), book]));

        // Sort deterministically by bookId + format to avoid multi-item lock deadlocks.
        const sortedCartItems = [...cart.items].sort((a, b) => {
          const left = `${String(a.book)}::${a.format}`;
          const right = `${String(b.book)}::${b.format}`;
          return left.localeCompare(right);
        });

        const orderItems = [];
        let totalFeeMinor = 0;

        for (const item of sortedCartItems) {
          const book = bookMap.get(String(item.book));
          if (!book) {
            throw new AppError(404, 'One of the books in your cart is no longer available.', {
              code: 'BOOK_NOT_FOUND',
            });
          }

          if (!Number.isInteger(item.quantity) || item.quantity < 1) {
            throw new AppError(400, `Invalid quantity for "${book.title}".`, {
              code: 'INVALID_QUANTITY',
            });
          }

          const formatEntry = book.formats.find((entry) => entry.format === item.format);
          if (!formatEntry) {
            throw new AppError(
              400,
              `"${book.title}" is no longer available in ${item.format} format.`,
              { code: 'FORMAT_UNAVAILABLE' }
            );
          }

          // Conditional atomic stock update prevents concurrent checkouts from overselling.
          const updatedBook = await Book.findOneAndUpdate(
            {
              _id: book._id,
              formats: {
                $elemMatch: {
                  format: item.format,
                  availableCopies: { $gte: item.quantity },
                },
              },
            },
            {
              $inc: { 'formats.$.availableCopies': -item.quantity },
            },
            { returnDocument: 'after', session }
          );

          if (!updatedBook) {
            throw new AppError(
              409,
              `Insufficient stock for "${book.title}" (${item.format}). Please update your cart and try again.`,
              { code: 'INSUFFICIENT_STOCK' }
            );
          }

          const unitFeeMinor = Number.isInteger(book.rentalFeeMinor)
            ? book.rentalFeeMinor
            : env.rentalFeeMinor;
          const lineTotalMinor = unitFeeMinor * item.quantity;
          totalFeeMinor += lineTotalMinor;

          orderItems.push({
            book: book._id,
            titleSnapshot: book.title,
            authorSnapshot: book.author,
            format: item.format,
            quantity: item.quantity,
            rentalFeeMinor: unitFeeMinor,
            lineTotalMinor,
          });
        }

        // Internal hook used solely by automated tests to verify full transaction rollback.
        if (env.isTest && simulatePostStockFailure) {
          throw new AppError(500, 'Simulated transaction failure after stock update.', {
            code: 'SIMULATED_TX_FAILURE',
          });
        }

        const orderDate = new Date();
        const dueDate = new Date(orderDate.getTime() + env.rentalPeriodDays * MS_PER_DAY);

        const [createdOrder] = await RentalOrder.create(
          [
            {
              orderNumber: generateOrderNumber(orderDate),
              user: user._id,
              idempotencyKey,
              items: orderItems,
              rentalFeePerBookMinor: env.rentalFeeMinor,
              totalFeeMinor,
              currency: env.rentalCurrency,
              orderDate,
              dueDate,
              status: 'CONFIRMED',
              emailStatus: 'PENDING',
            },
          ],
          { session }
        );

        cart.items = [];
        await cart.save({ session });

        committedOrderDoc = createdOrder.toObject();
      });
    } catch (error) {
      // Handle concurrent duplicate submission with the exact same idempotencyKey.
      if (error && error.code === 11000 && error.keyPattern && error.keyPattern.idempotencyKey) {
        const replayedOrder = await RentalOrder.findOne({
          user: user._id,
          idempotencyKey,
        }).lean();

        if (replayedOrder) {
          return {
            order: serializeOrder(replayedOrder),
            idempotentReplay: true,
            emailDelivery: {
              status: replayedOrder.emailStatus,
              previewUrl: null,
            },
          };
        }
      }
      throw error;
    } finally {
      await session.endSession();
    }

    // Send confirmation email strictly AFTER the database transaction commits.
    const serializedBeforeEmail = serializeOrder(committedOrderDoc);
    const emailResult = await this.emailService.sendRentalConfirmation({
      user,
      order: serializedBeforeEmail,
    });

    try {
      await RentalOrder.updateOne(
        { _id: committedOrderDoc._id },
        {
          $set: {
            emailStatus: emailResult.status,
            emailError: emailResult.error,
          },
        }
      );
      committedOrderDoc.emailStatus = emailResult.status;
    } catch (updateError) {
      if (!env.isTest) {
        console.error('[RentalService] Failed to persist email delivery status:', updateError.message);
      }
    }

    return {
      order: serializeOrder(committedOrderDoc),
      idempotentReplay: false,
      emailDelivery: {
        status: emailResult.status,
        previewUrl: emailResult.previewUrl,
        message:
          emailResult.status === 'SENT'
            ? 'Rental confirmation email sent.'
            : 'Your rental is confirmed, but the confirmation email could not be delivered.',
      },
    };
  }

  async listUserRentals(userId, { page = 1, limit = 10 } = {}) {
    const filter = { user: userId };
    const skip = (page - 1) * limit;

    const [orders, totalOrders] = await Promise.all([
      RentalOrder.find(filter)
        .sort({ orderDate: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      RentalOrder.countDocuments(filter),
    ]);

    return {
      orders: orders.map(serializeOrder),
      pagination: {
        page,
        limit,
        totalOrders,
        totalPages: totalOrders === 0 ? 0 : Math.ceil(totalOrders / limit),
      },
    };
  }

  async getUserRentalById(userId, orderId) {
    // Scope lookup by both order _id and authenticated user to prevent cross-user access.
    const order = await RentalOrder.findOne({ _id: orderId, user: userId }).lean();
    if (!order) {
      throw new AppError(404, 'Rental order not found.', { code: 'ORDER_NOT_FOUND' });
    }
    return serializeOrder(order);
  }
}

module.exports = new RentalService();
module.exports.RentalService = RentalService;
module.exports.serializeOrder = serializeOrder;
