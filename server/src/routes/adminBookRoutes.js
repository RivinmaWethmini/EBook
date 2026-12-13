const express = require('express');
const { createBook, uploadBookCover } = require('../controllers/bookController');
const { requireAuth, requireAdmin } = require('../middleware/authMiddleware');
const { verifyCsrf } = require('../middleware/csrfMiddleware');
const validateObjectId = require('../middleware/validateObjectId');
const { coverUpload } = require('../middleware/uploadMiddleware');

const router = express.Router();

router.use(requireAuth, requireAdmin, verifyCsrf);

router.post('/', createBook);
router.post('/:id/cover', validateObjectId('id'), coverUpload.single('cover'), uploadBookCover);

module.exports = router;
