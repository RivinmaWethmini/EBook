const mongoose = require('mongoose');
const env = require('./env');

async function connectDatabase(uri = env.mongodbUri) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  await mongoose.connect(uri, {
    maxPoolSize: env.mongodbMaxPoolSize,
    minPoolSize: env.mongodbMinPoolSize,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 30000,
  });

  return mongoose.connection;
}

async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

module.exports = {
  connectDatabase,
  disconnectDatabase,
};
