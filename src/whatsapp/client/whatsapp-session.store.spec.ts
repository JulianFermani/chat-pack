import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable, Writable } from 'node:stream';
import { mongo } from 'mongoose';

import { createWhatsappSessionStore } from './whatsapp-session.store';

jest.mock('mongoose', () => ({
  mongo: { GridFSBucket: jest.fn() },
}));

describe('WhatsApp session store', () => {
  const session = 'RemoteAuth-cliente';
  const filename = `${session}.zip`;
  const previousId = 'previous';
  let dataPath: string;
  let backup: Buffer;
  let bucket: {
    find: jest.Mock;
    openUploadStream: jest.Mock;
    openDownloadStreamByName: jest.Mock;
    delete: jest.Mock;
  };

  beforeEach(async () => {
    dataPath = await mkdtemp(join(tmpdir(), 'whatsapp-session-'));
    backup = Buffer.from('previous backup');
    const previousFile = { _id: previousId };
    bucket = {
      find: jest.fn().mockReturnValue({
        next: jest.fn().mockResolvedValue(previousFile),
        toArray: jest.fn().mockResolvedValue([previousFile]),
      }),
      openUploadStream: jest.fn().mockImplementation(
        () =>
          new Writable({
            write(chunk: Buffer, _encoding, callback) {
              backup = chunk;
              callback();
            },
          }),
      ),
      openDownloadStreamByName: jest
        .fn()
        .mockImplementation(() => Readable.from([backup])),
      delete: jest.fn().mockResolvedValue(undefined),
    };
    jest
      .mocked(mongo.GridFSBucket)
      .mockImplementation(() => bucket as unknown as mongo.GridFSBucket);
  });

  afterEach(async () => {
    await rm(dataPath, { recursive: true, force: true });
  });

  it('reads the archive from RemoteAuth’s data path and restores it from the same GridFS bucket', async () => {
    const archivePath = join(dataPath, filename);
    const restoredArchivePath = join(dataPath, 'clean-container', filename);
    const contents = Buffer.from('new backup');
    const database = {} as mongo.Db;
    const store = createWhatsappSessionStore(database, dataPath);
    await writeFile(archivePath, contents);

    await store.save({ session });
    expect(mongo.GridFSBucket).toHaveBeenCalledWith(database, {
      bucketName: `whatsapp-${session}`,
    });
    expect(bucket.openUploadStream).toHaveBeenCalledWith(filename);
    expect(bucket.delete).toHaveBeenCalledWith(previousId);

    await rm(archivePath);
    expect(await store.sessionExists({ session })).toBe(true);
    await store.extract({ session, path: restoredArchivePath });
    expect(bucket.openDownloadStreamByName).toHaveBeenCalledWith(filename);
    expect(await readFile(restoredArchivePath)).toEqual(contents);
  });

  it('keeps the previous backup when the source archive is missing', async () => {
    const store = createWhatsappSessionStore({} as mongo.Db, dataPath);

    await expect(store.save({ session })).rejects.toMatchObject({
      code: 'ENOENT',
    });
    expect(bucket.delete).not.toHaveBeenCalled();
  });
});
