import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

import type { MessageMedia, StickerAudio } from 'whatsapp-web.js';

const runFfmpeg = promisify(execFile);

export async function encodeStickerAudio(
  media: MessageMedia,
  maxSeconds: number,
): Promise<StickerAudio | undefined> {
  const tempDir = await mkdtemp(join(tmpdir(), 'chat-pack-sticker-'));

  try {
    // A local file lets FFmpeg seek in MP4s whose metadata is at the end.
    const inputPath = join(tempDir, 'media');
    await writeFile(inputPath, media.data, 'base64');

    const { stdout } = await runFfmpeg(
      process.env.FFMPEG_PATH?.trim() || 'ffmpeg',
      [
        '-nostdin',
        '-v',
        'error',
        '-protocol_whitelist',
        'file',
        '-i',
        inputPath,
        '-map',
        '0:a:0',
        '-t',
        String(maxSeconds),
        '-ac',
        '1',
        '-c:a',
        'libopus',
        '-b:a',
        '64k',
        '-f',
        'ogg',
        'pipe:1',
      ],
      { encoding: 'buffer', timeout: 15_000, maxBuffer: 1024 * 1024 },
    );

    return stdout.length
      ? { data: stdout.toString('base64'), mimetype: 'audio/ogg; codecs=opus' }
      : undefined;
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}
