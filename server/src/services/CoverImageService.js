const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const env = require('../config/env');
const { getCoverBucket } = require('../config/gridfs');
const AppError = require('../utils/AppError');
const { detectImageSignature } = require('../utils/imageSignature');

async function safeUnlink(filePath) {
  if (!filePath) return;
  try {
    await fs.promises.unlink(filePath);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.error('[CoverImageService] Failed to remove temporary file:', error.message);
    }
  }
}

class CoverImageService {
  /**
   * Validates image size and magic bytes, then streams directly from disk into GridFS
   * without buffering the entire image in RAM. Used by both Multer uploads and seeding.
   */
  async uploadCoverFromFile(
    filePath,
    { bookSlug = 'book', originalName = 'cover.png', cleanupTempFile = false } = {}
  ) {
    try {
      const stats = await fs.promises.stat(filePath);
      if (stats.size === 0) {
        throw new AppError(400, 'Uploaded image file is empty.', {
          code: 'EMPTY_IMAGE',
        });
      }
      if (stats.size > env.maxCoverSizeBytes) {
        throw new AppError(
          413,
          `Cover image exceeds maximum allowed size of ${Math.round(
            env.maxCoverSizeBytes / (1024 * 1024)
          )} MB.`,
          { code: 'FILE_TOO_LARGE' }
        );
      }

      const detected = await detectImageSignature(filePath);
      if (!detected) {
        throw new AppError(
          400,
          'Invalid image content. Only valid JPEG, PNG, and WebP files are accepted.',
          { code: 'INVALID_IMAGE_SIGNATURE' }
        );
      }

      const bucket = getCoverBucket();
      const safeSlug = String(bookSlug).replace(/[^a-z0-9-_]/gi, '-').toLowerCase();
      const storedFilename = `${safeSlug}${detected.extension}`;

      const uploadedId = await new Promise((resolve, reject) => {
        const readStream = fs.createReadStream(filePath);
        const uploadStream = bucket.openUploadStream(storedFilename, {
          contentType: detected.mimeType,
          metadata: {
            bookSlug: safeSlug,
            originalName: path.basename(originalName || storedFilename),
            contentType: detected.mimeType,
          },
        });

        let settled = false;
        const fail = (err) => {
          if (settled) return;
          settled = true;
          readStream.destroy();
          uploadStream.destroy();
          reject(err);
        };

        readStream.on('error', fail);
        uploadStream.on('error', fail);
        uploadStream.on('finish', () => {
          if (settled) return;
          settled = true;
          resolve(uploadStream.id);
        });

        readStream.pipe(uploadStream);
      });

      return {
        fileId: uploadedId,
        contentType: detected.mimeType,
        filename: storedFilename,
      };
    } finally {
      if (cleanupTempFile) {
        await safeUnlink(filePath);
      }
    }
  }

  async findCoverByBookSlug(bookSlug) {
    const bucket = getCoverBucket();
    const safeSlug = String(bookSlug).replace(/[^a-z0-9-_]/gi, '-').toLowerCase();
    const cursor = bucket.find({ 'metadata.bookSlug': safeSlug }).limit(1);
    try {
      const fileDoc = await cursor.next();
      return fileDoc || null;
    } finally {
      await cursor.close();
    }
  }

  async deleteCoverById(fileId) {
    if (!fileId || !mongoose.Types.ObjectId.isValid(fileId)) {
      return;
    }
    try {
      const bucket = getCoverBucket();
      await bucket.delete(new mongoose.Types.ObjectId(fileId));
    } catch (error) {
      if (!/FileNotFound/i.test(error.message || '')) {
        console.error('[CoverImageService] Failed to delete GridFS file:', error.message);
      }
    }
  }

  async streamCoverToResponse(fileId, res, next) {
    if (!fileId || !mongoose.Types.ObjectId.isValid(fileId)) {
      return next(new AppError(404, 'Book cover image not found.', { code: 'COVER_NOT_FOUND' }));
    }

    const objectId = new mongoose.Types.ObjectId(fileId);
    const bucket = getCoverBucket();
    const cursor = bucket.find({ _id: objectId }).limit(1);
    let fileDoc = null;
    try {
      fileDoc = await cursor.next();
    } finally {
      await cursor.close();
    }

    if (!fileDoc) {
      return next(new AppError(404, 'Book cover image not found.', { code: 'COVER_NOT_FOUND' }));
    }

    const contentType =
      fileDoc.contentType ||
      (fileDoc.metadata && fileDoc.metadata.contentType) ||
      'application/octet-stream';

    res.setHeader('Content-Type', contentType);
    if (typeof fileDoc.length === 'number') {
      res.setHeader('Content-Length', String(fileDoc.length));
    }
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

    const downloadStream = bucket.openDownloadStream(objectId);

    res.on('close', () => {
      if (!res.writableEnded) {
        downloadStream.destroy();
      }
    });

    downloadStream.on('error', (error) => {
      if (!res.headersSent) {
        return next(new AppError(404, 'Unable to stream book cover image.', { code: 'COVER_STREAM_ERROR' }));
      }
      res.destroy(error);
    });

    downloadStream.pipe(res);
  }
}

module.exports = new CoverImageService();
module.exports.CoverImageService = CoverImageService;
module.exports.safeUnlink = safeUnlink;
