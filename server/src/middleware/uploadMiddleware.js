const os = require('os');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const env = require('../config/env');
const AppError = require('../utils/AppError');

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const storage = multer.diskStorage({
  destination(_req, _file, cb) {
    cb(null, os.tmpdir());
  },
  filename(_req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '.bin';
    const randomName = crypto.randomBytes(16).toString('hex');
    cb(null, `reading-room-cover-${randomName}${safeExt}`);
  },
});

function fileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();

  // Reject unsafe formats (such as SVG or executables) early before saving to disk.
  // Real file signatures (magic bytes) are verified again in CoverImageService.
  if (!ALLOWED_MIME_TYPES.has(mime) || !ALLOWED_EXTENSIONS.has(ext)) {
    return cb(
      new AppError(400, 'Only JPEG, PNG, and WebP cover images are allowed.', {
        code: 'INVALID_IMAGE_TYPE',
      })
    );
  }

  return cb(null, true);
}

const coverUpload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: env.maxCoverSizeBytes,
    files: 1,
  },
});

module.exports = {
  coverUpload,
  ALLOWED_MIME_TYPES,
  ALLOWED_EXTENSIONS,
};
