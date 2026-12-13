const express = require('express');
const {
  getCart,
  addCartItem,
  updateCartItem,
  removeCartItem,
  mergeGuestCart,
} = require('../controllers/cartController');
const { requireAuth } = require('../middleware/authMiddleware');
const { verifyCsrf } = require('../middleware/csrfMiddleware');
const validateObjectId = require('../middleware/validateObjectId');

const router = express.Router();

router.use(requireAuth);

router.get('/', getCart);
router.post('/items', verifyCsrf, addCartItem);
router.patch('/items/:itemId', verifyCsrf, validateObjectId('itemId'), updateCartItem);
router.delete('/items/:itemId', verifyCsrf, validateObjectId('itemId'), removeCartItem);
router.post('/merge', verifyCsrf, mergeGuestCart);

module.exports = router;
