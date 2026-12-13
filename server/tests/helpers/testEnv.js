const fs = require('fs');
const os = require('os');
const net = require('net');
const path = require('path');
const { spawn } = require('child_process');
const mongoose = require('mongoose');

function findFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
    server.on('error', reject);
  });
}

function resolveMongodBinary() {
  if (process.env.MONGOD_BIN && fs.existsSync(process.env.MONGOD_BIN)) {
    return process.env.MONGOD_BIN;
  }

  if (process.platform === 'win32') {
    const mongoRoot = 'C:\\Program Files\\MongoDB\\Server';
    if (fs.existsSync(mongoRoot)) {
      const versions = fs
        .readdirSync(mongoRoot)
        .sort()
        .reverse();
      for (const ver of versions) {
        const candidate = path.join(mongoRoot, ver, 'bin', 'mongod.exe');
        if (fs.existsSync(candidate)) {
          return candidate;
        }
      }
    }
  }

  return 'mongod';
}

function waitForPort(port, timeoutMs = 15000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    function attempt() {
      const socket = net.createConnection({ host: '127.0.0.1', port }, () => {
        socket.end();
        resolve();
      });
      socket.on('error', () => {
        socket.destroy();
        if (Date.now() - start > timeoutMs) {
          reject(new Error(`Timed out waiting for mongod on port ${port}`));
        } else {
          setTimeout(attempt, 200);
        }
      });
    }
    attempt();
  });
}

async function initiateReplicaSet(port) {
  const directUri = `mongodb://127.0.0.1:${port}/admin?directConnection=true`;
  const client = new mongoose.mongo.MongoClient(directUri, {
    serverSelectionTimeoutMS: 5000,
  });

  try {
    await client.connect();
    const adminDb = client.db('admin');
    try {
      await adminDb.command({
        replSetInitiate: {
          _id: 'rs0',
          members: [{ _id: 0, host: `127.0.0.1:${port}` }],
        },
      });
    } catch (error) {
      if (!/already initialized/i.test(error.message || '')) {
        throw error;
      }
    }

    // Poll until node becomes writable primary.
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      const hello = await adminDb.command({ hello: 1 });
      if (hello.isWritablePrimary) {
        return;
      }
      await new Promise((r) => setTimeout(r, 250));
    }
    throw new Error('Replica set did not elect a primary within timeout.');
  } finally {
    await client.close();
  }
}

async function startTestMongoReplSet() {
  if (process.env.TEST_MONGODB_URI) {
    return {
      uri: process.env.TEST_MONGODB_URI,
      async stop() {},
    };
  }

  const mongodBin = resolveMongodBinary();
  const port = await findFreePort();
  const dbPath = fs.mkdtempSync(path.join(os.tmpdir(), 'reading-room-mongo-'));
  const logPath = path.join(dbPath, 'mongod.log');

  const child = spawn(
    mongodBin,
    [
      '--dbpath',
      dbPath,
      '--port',
      String(port),
      '--bind_ip',
      '127.0.0.1',
      '--replSet',
      'rs0',
      '--logpath',
      logPath,
      '--wiredTigerCacheSizeGB',
      '0.25',
    ],
    {
      stdio: 'ignore',
      windowsHide: true,
    }
  );

  let exitedEarly = false;
  child.on('exit', () => {
    exitedEarly = true;
  });

  try {
    await waitForPort(port, 20000);
    if (exitedEarly) {
      throw new Error('mongod exited before accepting connections.');
    }
    await initiateReplicaSet(port);
  } catch (error) {
    child.kill();
    fs.rmSync(dbPath, { recursive: true, force: true });
    throw error;
  }

  const uri = `mongodb://127.0.0.1:${port}/reading_room_test?replicaSet=rs0`;

  return {
    uri,
    async stop() {
      await mongoose.disconnect();
      if (!child.killed) {
        child.kill('SIGTERM');
        await new Promise((resolve) => {
          const timer = setTimeout(() => {
            try {
              child.kill('SIGKILL');
            } catch {
              // ignore
            }
            resolve();
          }, 5000);
          child.once('exit', () => {
            clearTimeout(timer);
            resolve();
          });
        });
      }
      fs.rmSync(dbPath, { recursive: true, force: true });
    },
  };
}

function extractCookies(setCookieHeaders = []) {
  const cookies = {};
  for (const header of setCookieHeaders) {
    const [pair] = header.split(';');
    const eqIndex = pair.indexOf('=');
    if (eqIndex > 0) {
      const name = pair.slice(0, eqIndex).trim();
      const value = pair.slice(eqIndex + 1).trim();
      cookies[name] = value;
    }
  }
  return cookies;
}

function formatCookieHeader(cookies) {
  return Object.entries(cookies)
    .filter(([, val]) => val !== '')
    .map(([name, val]) => `${name}=${val}`)
    .join('; ');
}

module.exports = {
  startTestMongoReplSet,
  extractCookies,
  formatCookieHeader,
};
