const mongoose = require('mongoose');
const env = require('../config/env');

const BOOK_CATEGORIES = Object.freeze(['Fiction', 'Non-Fiction', 'Academic', 'Comics']);
const BOOK_FORMATS = Object.freeze(['Hardcover', 'Paperback', 'E-Book']);

const formatInventorySchema = new mongoose.Schema(
  {
    format: {
      type: String,
      required: true,
      enum: BOOK_FORMATS,
    },
    availableCopies: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'availableCopies must be a non-negative integer.',
      },
    },
  },
  { _id: false }
);

const bookSchema = new mongoose.Schema(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: 160,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    author: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    category: {
      type: String,
      required: true,
      enum: BOOK_CATEGORIES,
    },
    formats: {
      type: [formatInventorySchema],
      required: true,
      validate: [
        {
          validator(value) {
            return Array.isArray(value) && value.length > 0;
          },
          message: 'A book must support at least one format.',
        },
        {
          validator(value) {
            if (!Array.isArray(value)) return false;
            const seen = new Set(value.map((entry) => entry.format));
            return seen.size === value.length;
          },
          message: 'Duplicate format entries are not allowed for the same book.',
        },
      ],
    },
    coverImageId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    rentalFeeMinor: {
      type: Number,
      required: true,
      default: () => env.rentalFeeMinor,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'rentalFeeMinor must be an integer in minor currency units.',
      },
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

bookSchema.index({ category: 1, 'formats.format': 1, 'formats.availableCopies': 1 });
bookSchema.index({ title: 1 });
bookSchema.index({ author: 1 });
bookSchema.index({ createdAt: -1 });

const Book = mongoose.model('Book', bookSchema);

module.exports = {
  Book,
  BOOK_CATEGORIES,
  BOOK_FORMATS,
};
