const cartService = require('../services/CartService');
const asyncHandler = require('../utils/asyncHandler');
const {
  validateAddCartItemInput,
  validateUpdateCartItemInput,
  validateMergeCartInput,
} = require('../validators/cartValidator');

const getCart = asyncHandler(async (req, res) => {
  const cart = await cartService.getCart(req.user._id);
  res.status(200).json({
    success: true,
    data: { cart },
  });
});

const addCartItem = asyncHandler(async (req, res) => {
  const payload = validateAddCartItemInput(req.body);
  const cart = await cartService.addItem(req.user._id, payload);

  res.status(200).json({
    success: true,
    message: 'Book added to rental cart.',
    data: { cart },
  });
});

const updateCartItem = asyncHandler(async (req, res) => {
  const payload = validateUpdateCartItemInput(req.body);
  const cart = await cartService.updateItem(req.user._id, req.params.itemId, payload);

  res.status(200).json({
    success: true,
    message: 'Cart item updated.',
    data: { cart },
  });
});

const removeCartItem = asyncHandler(async (req, res) => {
  const cart = await cartService.removeItem(req.user._id, req.params.itemId);

  res.status(200).json({
    success: true,
    message: 'Item removed from rental cart.',
    data: { cart },
  });
});

const mergeGuestCart = asyncHandler(async (req, res) => {
  const guestItems = validateMergeCartInput(req.body);
  const { cart, adjustments } = await cartService.mergeGuestCart(req.user._id, guestItems);

  res.status(200).json({
    success: true,
    message:
      adjustments.length > 0
        ? 'Guest cart merged with stock adjustments.'
        : 'Guest cart merged successfully.',
    data: {
      cart,
      adjustments,
    },
  });
});

module.exports = {
  getCart,
  addCartItem,
  updateCartItem,
  removeCartItem,
  mergeGuestCart,
};
