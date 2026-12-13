const mongoose = require('mongoose');
const env = require('../config/env');
const { Cart } = require('../models/Cart');
const { Book, BOOK_FORMATS } = require('../models/Book');
const AppError = require('../utils/AppError');
const { formatMinorCurrency } = require('../utils/currency');
const { MAX_ITEM_QUANTITY } = require('../validators/cartValidator');

class CartService {
  async hydrateCart(cartDoc) {
    const rawItems = cartDoc && Array.isArray(cartDoc.items) ? cartDoc.items : [];
    if (rawItems.length === 0) {
      return {
        items: [],
        totalItems: 0,
        totalQuantity: 0,
        rentalFeePerBookMinor: env.rentalFeeMinor,
        totalFeeMinor: 0,
        totalFeeFormatted: formatMinorCurrency(0, env.rentalCurrency),
        currency: env.rentalCurrency,
        rentalPeriodDays: env.rentalPeriodDays,
        hasStockIssues: false,
      };
    }

    const bookIds = [...new Set(rawItems.map((item) => String(item.book)))];
    const books = await Book.find({ _id: { $in: bookIds } })
      .select('slug title author category formats coverImageId rentalFeeMinor')
      .lean();
    const bookMap = new Map(books.map((book) => [String(book._id), book]));

    let totalQuantity = 0;
    let totalFeeMinor = 0;
    let hasStockIssues = false;

    const items = rawItems.map((item) => {
      const bookId = String(item.book);
      const book = bookMap.get(bookId);
      const formatEntry = book
        ? book.formats.find((entry) => entry.format === item.format)
        : null;
      const availableCopies = formatEntry ? formatEntry.availableCopies : 0;
      const rentalFeeMinor =
        book && Number.isInteger(book.rentalFeeMinor)
          ? book.rentalFeeMinor
          : env.rentalFeeMinor;
      const lineTotalMinor = rentalFeeMinor * item.quantity;

      let stockIssue = null;
      if (!book) {
        stockIssue = 'This book is no longer available in the catalog.';
      } else if (!formatEntry) {
        stockIssue = `Format "${item.format}" is no longer supported for this book.`;
      } else if (availableCopies === 0) {
        stockIssue = 'Currently out of stock.';
      } else if (item.quantity > availableCopies) {
        stockIssue = `Only ${availableCopies} ${availableCopies === 1 ? 'copy' : 'copies'} currently available.`;
      }

      if (stockIssue) {
        hasStockIssues = true;
      }

      totalQuantity += item.quantity;
      totalFeeMinor += lineTotalMinor;

      return {
        id: String(item._id),
        bookId,
        title: book ? book.title : 'Unavailable Book',
        author: book ? book.author : 'Unknown Author',
        category: book ? book.category : null,
        coverUrl: book && book.coverImageId ? `/api/books/${book._id}/cover` : null,
        format: item.format,
        quantity: item.quantity,
        availableCopies,
        supportedFormats: book ? book.formats : [],
        rentalFeeMinor,
        rentalFeeFormatted: formatMinorCurrency(rentalFeeMinor, env.rentalCurrency),
        lineTotalMinor,
        lineTotalFormatted: formatMinorCurrency(lineTotalMinor, env.rentalCurrency),
        isAvailable: !stockIssue,
        stockIssue,
      };
    });

    return {
      items,
      totalItems: items.length,
      totalQuantity,
      rentalFeePerBookMinor: env.rentalFeeMinor,
      totalFeeMinor,
      totalFeeFormatted: formatMinorCurrency(totalFeeMinor, env.rentalCurrency),
      currency: env.rentalCurrency,
      rentalPeriodDays: env.rentalPeriodDays,
      hasStockIssues,
    };
  }

  async getOrCreateCart(userId) {
    return Cart.findOneAndUpdate(
      { user: userId },
      { $setOnInsert: { user: userId, items: [] } },
      { upsert: true, returnDocument: 'after' }
    );
  }

  async getCart(userId) {
    const cart = await Cart.findOne({ user: userId }).lean();
    return this.hydrateCart(cart);
  }

  async addItem(userId, { bookId, format, quantity }) {
    const book = await Book.findById(bookId).select('title formats').lean();
    if (!book) {
      throw new AppError(404, 'Book not found.', { code: 'BOOK_NOT_FOUND' });
    }

    const formatEntry = book.formats.find((entry) => entry.format === format);
    if (!formatEntry) {
      throw new AppError(400, `"${book.title}" is not available in ${format} format.`, {
        code: 'FORMAT_UNAVAILABLE',
      });
    }

    if (formatEntry.availableCopies <= 0) {
      throw new AppError(409, `"${book.title}" (${format}) is currently out of stock.`, {
        code: 'OUT_OF_STOCK',
      });
    }

    const cart = await this.getOrCreateCart(userId);
    const existingItem = cart.items.find(
      (item) => String(item.book) === String(book._id) && item.format === format
    );

    const desiredQuantity = (existingItem ? existingItem.quantity : 0) + quantity;
    if (desiredQuantity > MAX_ITEM_QUANTITY) {
      throw new AppError(
        400,
        `Maximum quantity per book format is ${MAX_ITEM_QUANTITY}.`,
        { code: 'QUANTITY_LIMIT_EXCEEDED' }
      );
    }

    if (desiredQuantity > formatEntry.availableCopies) {
      throw new AppError(
        409,
        `Only ${formatEntry.availableCopies} ${
          formatEntry.availableCopies === 1 ? 'copy' : 'copies'
        } of "${book.title}" (${format}) available.`,
        { code: 'INSUFFICIENT_STOCK' }
      );
    }

    if (existingItem) {
      existingItem.quantity = desiredQuantity;
    } else {
      cart.items.push({
        book: book._id,
        format,
        quantity,
      });
    }

    await cart.save();
    return this.hydrateCart(cart);
  }

  async updateItem(userId, itemId, { quantity, format }) {
    // Strictly scope cart lookup to the authenticated owner.
    const cart = await Cart.findOne({ user: userId });
    if (!cart) {
      throw new AppError(404, 'Cart item not found.', { code: 'CART_ITEM_NOT_FOUND' });
    }

    const targetItem = cart.items.id(itemId);
    if (!targetItem) {
      throw new AppError(404, 'Cart item not found.', { code: 'CART_ITEM_NOT_FOUND' });
    }

    const nextFormat = format || targetItem.format;
    const book = await Book.findById(targetItem.book).select('title formats').lean();
    if (!book) {
      throw new AppError(404, 'Book is no longer available in the catalog.', {
        code: 'BOOK_NOT_FOUND',
      });
    }

    const formatEntry = book.formats.find((entry) => entry.format === nextFormat);
    if (!formatEntry) {
      throw new AppError(400, `"${book.title}" is not available in ${nextFormat} format.`, {
        code: 'FORMAT_UNAVAILABLE',
      });
    }

    // If switching format to one already present in the cart, merge quantities cleanly.
    const duplicateItem =
      nextFormat !== targetItem.format
        ? cart.items.find(
            (entry) =>
              String(entry._id) !== String(targetItem._id) &&
              String(entry.book) === String(targetItem.book) &&
              entry.format === nextFormat
          )
        : null;

    const finalQuantity = duplicateItem ? duplicateItem.quantity + quantity : quantity;

    if (finalQuantity > MAX_ITEM_QUANTITY) {
      throw new AppError(400, `Maximum quantity per book format is ${MAX_ITEM_QUANTITY}.`, {
        code: 'QUANTITY_LIMIT_EXCEEDED',
      });
    }

    if (finalQuantity > formatEntry.availableCopies) {
      throw new AppError(
        409,
        `Only ${formatEntry.availableCopies} ${
          formatEntry.availableCopies === 1 ? 'copy' : 'copies'
        } of "${book.title}" (${nextFormat}) available.`,
        { code: 'INSUFFICIENT_STOCK' }
      );
    }

    if (duplicateItem) {
      duplicateItem.quantity = finalQuantity;
      targetItem.deleteOne();
    } else {
      targetItem.format = nextFormat;
      targetItem.quantity = finalQuantity;
    }

    await cart.save();
    return this.hydrateCart(cart);
  }

  async removeItem(userId, itemId) {
    const cart = await Cart.findOne({ user: userId });
    if (!cart) {
      throw new AppError(404, 'Cart item not found.', { code: 'CART_ITEM_NOT_FOUND' });
    }

    const targetItem = cart.items.id(itemId);
    if (!targetItem) {
      throw new AppError(404, 'Cart item not found.', { code: 'CART_ITEM_NOT_FOUND' });
    }

    targetItem.deleteOne();
    await cart.save();
    return this.hydrateCart(cart);
  }

  async mergeGuestCart(userId, guestItems) {
    const cart = await this.getOrCreateCart(userId);
    const adjustments = [];
    const combinedMap = new Map();

    // Seed map with existing authenticated DB cart items first.
    for (const existing of cart.items) {
      const key = `${String(existing.book)}::${existing.format}`;
      combinedMap.set(key, {
        bookId: String(existing.book),
        format: existing.format,
        quantity: existing.quantity,
      });
    }

    // Merge valid guest items into the map, combining duplicate book+format entries.
    for (const guestItem of guestItems) {
      if (
        !mongoose.Types.ObjectId.isValid(guestItem.bookId) ||
        !BOOK_FORMATS.includes(guestItem.format) ||
        !Number.isInteger(guestItem.quantity) ||
        guestItem.quantity < 1
      ) {
        adjustments.push({
          type: 'removed',
          bookId: guestItem.bookId || null,
          format: guestItem.format || null,
          message: 'Removed an invalid item from the guest cart during merge.',
        });
        continue;
      }

      const key = `${guestItem.bookId}::${guestItem.format}`;
      const current = combinedMap.get(key);
      if (current) {
        current.quantity += guestItem.quantity;
      } else {
        combinedMap.set(key, {
          bookId: guestItem.bookId,
          format: guestItem.format,
          quantity: guestItem.quantity,
        });
      }
    }

    const allBookIds = [...new Set([...combinedMap.values()].map((entry) => entry.bookId))];
    const books = allBookIds.length
      ? await Book.find({ _id: { $in: allBookIds } })
          .select('title formats')
          .lean()
      : [];
    const bookMap = new Map(books.map((book) => [String(book._id), book]));

    const validatedItems = [];

    for (const entry of combinedMap.values()) {
      const book = bookMap.get(entry.bookId);
      if (!book) {
        adjustments.push({
          type: 'removed',
          bookId: entry.bookId,
          format: entry.format,
          message: 'A book from your cart is no longer in the catalog and was removed.',
        });
        continue;
      }

      const formatEntry = book.formats.find((fmt) => fmt.format === entry.format);
      if (!formatEntry) {
        adjustments.push({
          type: 'removed',
          bookId: entry.bookId,
          title: book.title,
          format: entry.format,
          message: `"${book.title}" is not available in ${entry.format} format and was removed.`,
        });
        continue;
      }

      if (formatEntry.availableCopies <= 0) {
        adjustments.push({
          type: 'out_of_stock',
          bookId: entry.bookId,
          title: book.title,
          format: entry.format,
          message: `"${book.title}" (${entry.format}) is out of stock and was removed.`,
        });
        continue;
      }

      const maxAllowed = Math.min(formatEntry.availableCopies, MAX_ITEM_QUANTITY);
      let finalQuantity = entry.quantity;

      if (finalQuantity > maxAllowed) {
        finalQuantity = maxAllowed;
        adjustments.push({
          type: 'quantity_adjusted',
          bookId: entry.bookId,
          title: book.title,
          format: entry.format,
          requestedQuantity: entry.quantity,
          adjustedQuantity: finalQuantity,
          availableCopies: formatEntry.availableCopies,
          message: `Adjusted "${book.title}" (${entry.format}) from ${entry.quantity} to ${finalQuantity} based on available stock.`,
        });
      }

      validatedItems.push({
        book: book._id,
        format: entry.format,
        quantity: finalQuantity,
      });
    }

    cart.items = validatedItems;
    await cart.save();

    const hydratedCart = await this.hydrateCart(cart);
    return {
      cart: hydratedCart,
      adjustments,
    };
  }
}

module.exports = new CartService();
module.exports.CartService = CartService;
