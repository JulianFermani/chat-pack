import { Message, MessageMedia } from 'whatsapp-web.js';

import type { WhatsappService } from '@client/whatsapp.service';
import { stickerMediaSender } from './sticker-media-sender.service';
import { encodeStickerAudio } from './sticker-audio.service';

jest.mock('./sticker-audio.service');

describe('stickerMediaSender', () => {
  const whatsapp = {
    sendMessage: jest.fn(),
    sendMediaToSticker: jest.fn<
      ReturnType<WhatsappService['sendMediaToSticker']>,
      Parameters<WhatsappService['sendMediaToSticker']>
    >(),
    sendPhotoWithCaption: jest.fn(),
  };
  const client = whatsapp as unknown as WhatsappService;
  const extractAudio = jest.mocked(encodeStickerAudio);
  const from = 'group@g.us';
  const audio = { data: 'b2dn', mimetype: 'audio/ogg; codecs=opus' };
  const video = new MessageMedia('video/mp4', 'dmlkZW8=');
  const sticker = new MessageMedia('image/webp', 'd2VicA==');

  function createMessage(media: MessageMedia, hasStickerAudio = false) {
    return {
      from,
      hasStickerAudio,
      downloadMedia: jest.fn().mockResolvedValue(media),
      downloadStickerAudio: jest.fn().mockResolvedValue(audio),
      getContact: jest.fn().mockResolvedValue({ pushname: 'Test' }),
    };
  }

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('attaches the video audio without leaking it into the next sticker', async () => {
    extractAudio.mockResolvedValueOnce(audio);
    const videoMessage = createMessage(video);
    const imageMessage = createMessage(sticker);

    await stickerMediaSender(videoMessage as unknown as Message, client, true);
    await stickerMediaSender(imageMessage as unknown as Message, client, true);

    expect(extractAudio).toHaveBeenCalledTimes(1);
    expect(extractAudio).toHaveBeenCalledWith(video, 5);
    expect(whatsapp.sendMediaToSticker).toHaveBeenNthCalledWith(
      1,
      from,
      video,
      expect.objectContaining({
        sendMediaAsSticker: true,
        stickerAudio: audio,
      }),
    );
    expect(whatsapp.sendMediaToSticker.mock.calls[1][2]).not.toHaveProperty(
      'stickerAudio',
    );
  });

  it('preserves the audio when recreating an existing sticker', async () => {
    const message = createMessage(sticker, true);

    await stickerMediaSender(message as unknown as Message, client, true);

    expect(message.downloadStickerAudio).toHaveBeenCalledTimes(1);
    expect(extractAudio).not.toHaveBeenCalled();
    expect(whatsapp.sendMediaToSticker).toHaveBeenCalledWith(
      from,
      sticker,
      expect.objectContaining({ stickerAudio: audio }),
    );
  });

  it('still sends a regular sticker when no audio can be extracted', async () => {
    extractAudio.mockRejectedValueOnce(new Error('No audio stream'));
    const message = createMessage(video);

    await stickerMediaSender(message as unknown as Message, client, true);

    expect(whatsapp.sendMediaToSticker).toHaveBeenCalledTimes(1);
    expect(whatsapp.sendMediaToSticker.mock.calls[0][2]).not.toHaveProperty(
      'stickerAudio',
    );
  });
});
