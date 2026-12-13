const mongoose = require('mongoose');
const { BOOK_FORMATS } = require('./Book');

const EMAIL_STATUSES = Object.freeze(['PENDING', 'SENT', 'FAILED']);

const rentalOrderItemSchema = new mongoose.Schema(
  {
    book: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Book',
      required: true,
    },
    titleSnapshot: {
      type: String,
      required: true,
      trim: true,
    },
    authorSnapshot: {
      type: String,
      required: true,
      trim: true,
    },
    format: {
      type: String,
      required: true,
      enum: BOOK_FORMATS,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'Order item quantity must be a positive integer.',
      },
    },
    rentalFeeMinor: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'rentalFeeMinor must be an integer.',
      },
    },
    lineTotalMinor: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'lineTotalMinor must be an integer.',
      },
    },
  },
  { _id: false }
);

const rentalOrderSchema = new mongoose.Schema(
  {
    orderNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    idempotencyKey: {
      type: String,
      required: true,
      trim: true,
      maxlength: 128,
    },
    items: {
      type: [rentalOrderItemSchema],
      required: true,
      validate: {
        validator(value) {
          return Array.isArray(value) && value.length > 0;
        },
        message: 'A rental order must contain at least one item.',
      },
    },
    rentalFeePerBookMinor: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'rentalFeePerBookMinor must be an integer.',
      },
    },
    totalFeeMinor: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'totalFeeMinor must be an integer.',
      },
    },
    currency: {
      type: String,
      required: true,
      default: 'LKR',
    },
    orderDate: {
      type: Date,
      required: true,
    },
    dueDate: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: ['CONFIRMED'],
      default: 'CONFIRMED',
    },
    emailStatus: {
      type: String,
      enum: EMAIL_STATUSES,
      default: 'PENDING',
    },
    emailError: {
      type: String,
      default: null,
      maxlength: 300,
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

rentalOrderSchema.index({ user: 1, idempotencyKey: 1 }, { unique: true });
rentalOrderSchema.index({ user: 1, orderDate: -1 });

const RentalOrder = mongoose.model('RentalOrder', rentalOrderSchema);

module.exports = {
  RentalOrder,
  EMAIL_STATUSES,
};
