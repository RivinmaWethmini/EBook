const fs = require('fs');
const path = require('path');
const { connectDatabase, disconnectDatabase } = require('../config/db');
const { Book } = require('../models/Book');
const coverImageService = require('../services/CoverImageService');
const BOOK_SEED_DATA = require('./bookSeedData');
const { OUTPUT_DIR, generateAllDemoCovers } = require('./generateDemoCovers');

const COVER_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];

function resolveLocalCoverPath(slug) {
  for (const ext of COVER_EXTENSIONS) {
    const candidate = path.join(OUTPUT_DIR, `${slug}${ext}`);
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

/**
 * Idempotently seeds the book catalog and stores local cover images in MongoDB GridFS
 * using the exact same CoverImageService pipeline used by Multer uploads.
 * Never deletes or drops existing collections.
 */
async function seedCatalog({ silent = false } = {}) {
  if (!fs.existsSync(OUTPUT_DIR)) {
    generateAllDemoCovers();
  }

  let createdCount = 0;
  let existingCount = 0;
  let uploadedCoverCount = 0;

  for (const item of BOOK_SEED_DATA) {
    let coverPath = resolveLocalCoverPath(item.slug);
    if (!coverPath) {
      generateAllDemoCovers();
      coverPath = resolveLocalCoverPath(item.slug);
    }
    const coverFileName = path.basename(coverPath);
    const existingBook = await Book.findOne({ slug: item.slug });

    if (existingBook) {
      existingCount += 1;

      // Repair missing cover link without creating duplicate GridFS files.
      if (!existingBook.coverImageId) {
        const existingCover = await coverImageService.findCoverByBookSlug(item.slug);
        if (existingCover) {
          existingBook.coverImageId = existingCover._id;
        } else {
          const uploaded = await coverImageService.uploadCoverFromFile(coverPath, {
            bookSlug: item.slug,
            originalName: coverFileName,
            cleanupTempFile: false,
          });
          existingBook.coverImageId = uploaded.fileId;
          uploadedCoverCount += 1;
        }
        await existingBook.save();
      }
      continue;
    }

    // Check if an orphaned GridFS cover already exists for this slug before uploading.
    let coverId;
    const existingCover = await coverImageService.findCoverByBookSlug(item.slug);
    if (existingCover) {
      coverId = existingCover._id;
    } else {
      const uploaded = await coverImageService.uploadCoverFromFile(coverPath, {
        bookSlug: item.slug,
        originalName: coverFileName,
        cleanupTempFile: false,
      });
      coverId = uploaded.fileId;
      uploadedCoverCount += 1;
    }

    await Book.create({
      slug: item.slug,
      title: item.title,
      author: item.author,
      description: item.description,
      category: item.category,
      formats: item.formats,
      coverImageId: coverId,
    });
    createdCount += 1;
  }

  if (!silent) {
    console.log(
      `Seed complete: ${createdCount} books created, ${existingCount} already existed, ${uploadedCoverCount} GridFS covers uploaded.`
    );
  }

  return {
    totalCatalogSeedEntries: BOOK_SEED_DATA.length,
    createdCount,
    existingCount,
    uploadedCoverCount,
  };
}

async function runCli() {
  try {
    await connectDatabase();
    await seedCatalog();
  } catch (error) {
    console.error('Failed to seed books:', error);
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
}

if (require.main === module) {
  runCli();
}

module.exports = {
  seedCatalog,
};
