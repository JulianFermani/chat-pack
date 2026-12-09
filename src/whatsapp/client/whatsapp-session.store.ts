import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { mongo } from 'mongoose';
import type { Store } from 'whatsapp-web.js';

export const createWhatsappSessionStore = (
  database: mongo.Db,
  dataPath: string,
): Store => {
  const sessionFiles = (session: string) => {
    const bucket = new mongo.GridFSBucket(database, {
      bucketName: `whatsapp-${session}`,
    });
    const filename = `${session}.zip`;

    return { bucket, filename };
  };

  return {
    async sessionExists({ session }) {
      const { bucket, filename } = sessionFiles(session);

      return (await bucket.find({ filename }).next()) !== null;
    },

    async save({ session }) {
      const { bucket, filename } = sessionFiles(session);
      const previousFiles = await bucket.find({ filename }).toArray();

      await pipeline(
        createReadStream(join(dataPath, filename)),
        bucket.openUploadStream(filename),
      );
      await Promise.all(previousFiles.map(({ _id }) => bucket.delete(_id)));
    },

    async extract({ session, path }) {
      const { bucket, filename } = sessionFiles(session);

      await mkdir(dirname(path), { recursive: true });
      await pipeline(
        bucket.openDownloadStreamByName(filename),
        createWriteStream(path),
      );
    },

    async delete({ session }) {
      const { bucket, filename } = sessionFiles(session);
      const files = await bucket.find({ filename }).toArray();

      await Promise.all(files.map(({ _id }) => bucket.delete(_id)));
    },
  };
};
