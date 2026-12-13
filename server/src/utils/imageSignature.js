const fs = require('fs');

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/**
 * Inspects only the first 12 bytes of a file to determine its real image format.
 * Avoids buffering full image uploads in RAM and prevents MIME/extension spoofing.
 */
async function detectImageSignature(filePath) {
  let handle;
  try {
    handle = await fs.promises.open(filePath, 'r');
    const header = Buffer.alloc(12);
    const { bytesRead } = await handle.read(header, 0, 12, 0);

    if (bytesRead < 3) {
      return null;
    }

    // JPEG: FF D8 FF
    if (header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
      return { mimeType: 'image/jpeg', extension: '.jpg' };
    }

    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      bytesRead >= 8 &&
      PNG_SIGNATURE.every((byte, index) => header[index] === byte)
    ) {
      return { mimeType: 'image/png', extension: '.png' };
    }

    // WebP: "RIFF" .... "WEBP"
    if (
      bytesRead >= 12 &&
      header.toString('ascii', 0, 4) === 'RIFF' &&
      header.toString('ascii', 8, 12) === 'WEBP'
    ) {
      return { mimeType: 'image/webp', extension: '.webp' };
    }

    return null;
  } finally {
    if (handle) {
      await handle.close();
    }
  }
}

module.exports = {
  detectImageSignature,
};
