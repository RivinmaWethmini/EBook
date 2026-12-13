const express = require('express');
const {
  listBooks,
  getBookById,
  getBookCover,
} = require('../controllers/bookController');
const validateObjectId = require('../middleware/validateObjectId');

const router = express.Router();

router.get('/', listBooks);
router.get('/:id', validateObjectId('id'), getBookById);
router.get('/:id/cover', validateObjectId('id'), getBookCover);

module.exports = router;
