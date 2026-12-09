import { open } from 'node:fs/promises';

/** Read exactly one bounded regular-file snapshot; reject growth or truncation. */
export async function readBoundedLocalFile(path, minBytes, maxBytes, sizeError) {
  const handle = await open(path, 'r');
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size < minBytes || stat.size > maxBytes) {
      throw Error(sizeError);
    }
    const bytes = Buffer.alloc(stat.size);
    let offset = 0;
    while (offset < bytes.length) {
      const { bytesRead } = await handle.read(bytes, offset, bytes.length - offset, offset);
      if (bytesRead === 0) throw Error(sizeError);
      offset += bytesRead;
    }
    const probe = Buffer.alloc(1);
    if ((await handle.read(probe, 0, 1, offset)).bytesRead !== 0) {
      throw Error(sizeError);
    }
    return bytes;
  } finally {
    await handle.close();
  }
}
