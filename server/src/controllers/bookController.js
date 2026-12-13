const env = require('../config/env');
const { Book, BOOK_CATEGORIES, BOOK_FORMATS } = require('../models/Book');
const coverImageService = require('../services/CoverImageService');
const { safeUnlink } = require('../services/CoverImageService');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { escapeRegex } = require('../utils/regex');
const { formatMinorCurrency } = require('../utils/currency');
const {
  validateBookListQuery,
  validateCreateBookInput,
} = require('../validators/bookValidator');

function serializeBook(book) {
  const totalAvailableCopies = Array.isArray(book.formats)
    ? book.formats.reduce((sum, entry) => sum + (entry.availableCopies || 0), 0)
    : 0;
  const rentalFeeMinor = Number.isInteger(book.rentalFeeMinor)
    ? book.rentalFeeMinor
    : env.rentalFeeMinor;

  return {
    id: String(book._id),
    slug: book.slug,
    title: book.title,
    author: book.author,
    description: book.description,
    category: book.category,
    formats: book.formats,
    totalAvailableCopies,
    inStock: totalAvailableCopies > 0,
    hasCover: Boolean(book.coverImageId),
    coverUrl: book.coverImageId ? `/api/books/${book._id}/cover` : null,
    rentalFeeMinor,
    rentalFeeFormatted: formatMinorCurrency(rentalFeeMinor, env.rentalCurrency),
    currency: env.rentalCurrency,
    rentalPeriodDays: env.rentalPeriodDays,
    createdAt: book.createdAt,
  };
}

const listBooks = asyncHandler(async (req, res) => {
  const { search, category, format, availability, page, limit } = validateBookListQuery(req.query);

  const filter = {};

  if (search) {
    const safePattern = new RegExp(escapeRegex(search), 'i');
    filter.$or = [
      { title: safePattern },
      { author: safePattern },
      { description: safePattern },
    ];
  }

  if (category) {
    filter.category = category;
  }

  // Use $elemMatch so format and availability=available always evaluate on the same format entry.
  if (format && availability === 'available') {
    filter.formats = {
      $elemMatch: {
        format,
        availableCopies: { $gt: 0 },
      },
    };
  } else if (format) {
    filter.formats = {
      $elemMatch: { format },
    };
  } else if (availability === 'available') {
    filter.formats = {
      $elemMatch: { availableCopies: { $gt: 0 } },
    };
  }

  const skip = (page - 1) * limit;

  const [books, totalBooks] = await Promise.all([
    Book.find(filter)
      .select('slug title author description category formats coverImageId rentalFeeMinor createdAt')
      .sort({ title: 1, _id: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Book.countDocuments(filter),
  ]);

  const totalPages = totalBooks === 0 ? 0 : Math.ceil(totalBooks / limit);

  res.status(200).json({
    success: true,
    data: {
      books: books.map(serializeBook),
      pagination: {
        page,
        limit,
        totalBooks,
        totalPages,
      },
      meta: {
        categories: BOOK_CATEGORIES,
        formats: BOOK_FORMATS,
        rentalCurrency: env.rentalCurrency,
        defaultRentalFeeMinor: env.rentalFeeMinor,
        rentalPeriodDays: env.rentalPeriodDays,
      },
    },
  });
});

const getBookById = asyncHandler(async (req, res) => {
  const book = await Book.findById(req.params.id)
    .select('slug title author description category formats coverImageId rentalFeeMinor createdAt')
    .lean();

  if (!book) {
    throw new AppError(404, 'Book not found.', { code: 'BOOK_NOT_FOUND' });
  }

  res.status(200).json({
    success: true,
    data: {
      book: serializeBook(book),
    },
  });
});

const getBookCover = asyncHandler(async (req, res, next) => {
  const book = await Book.findById(req.params.id).select('coverImageId').lean();

  if (!book || !book.coverImageId) {
    throw new AppError(404, 'Book cover image not found.', { code: 'COVER_NOT_FOUND' });
  }

  await coverImageService.streamCoverToResponse(book.coverImageId, res, next);
});

const createBook = asyncHandler(async (req, res) => {
  const payload = validateCreateBookInput(req.body);
  const book = await Book.create(payload);

  res.status(201).json({
    success: true,
    message: 'Book created successfully.',
    data: {
      book: serializeBook(book.toObject()),
    },
  });
});

const uploadBookCover = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new AppError(400, 'A cover image file is required in the "cover" field.', {
      code: 'COVER_FILE_REQUIRED',
    });
  }

  let book;
  try {
    book = await Book.findById(req.params.id).select('_id slug coverImageId');
  } catch (error) {
    await safeUnlink(req.file.path);
    throw error;
  }

  if (!book) {
    await safeUnlink(req.file.path);
    throw new AppError(404, 'Book not found.', { code: 'BOOK_NOT_FOUND' });
  }

  const previousCoverId = book.coverImageId;
  const uploaded = await coverImageService.uploadCoverFromFile(req.file.path, {
    bookSlug: book.slug,
    originalName: req.file.originalname,
    cleanupTempFile: true,
  });

  try {
    book.coverImageId = uploaded.fileId;
    await book.save();
  } catch (error) {
    // Clean up newly uploaded GridFS file if database update fails.
    await coverImageService.deleteCoverById(uploaded.fileId);
    throw error;
  }

  // Delete the previous GridFS cover only after the book document is saved.
  if (previousCoverId && String(previousCoverId) !== String(uploaded.fileId)) {
    await coverImageService.deleteCoverById(previousCoverId);
  }

  res.status(200).json({
    success: true,
    message: 'Book cover uploaded successfully.',
    data: {
      bookId: String(book._id),
      coverImageId: String(uploaded.fileId),
      coverUrl: `/api/books/${book._id}/cover`,
      contentType: uploaded.contentType,
    },
  });
});

module.exports = {
  listBooks,
  getBookById,
  getBookCover,
  createBook,
  uploadBookCover,
  serializeBook,
};
