const mongoose = require('mongoose');

const COVER_BUCKET_NAME = 'bookCovers';

let cachedBucket = null;
let cachedDb = null;

function getCoverBucket() {
  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('MongoDB connection is not initialized. Cannot access GridFS bucket.');
  }

  // Re-create the bucket handle if Mongoose reconnected to a new db instance.
  if (!cachedBucket || cachedDb !== db) {
    cachedBucket = new mongoose.mongo.GridFSBucket(db, {
      bucketName: COVER_BUCKET_NAME,
    });
    cachedDb = db;
  }

  return cachedBucket;
}

module.exports = {
  COVER_BUCKET_NAME,
  getCoverBucket,
};
