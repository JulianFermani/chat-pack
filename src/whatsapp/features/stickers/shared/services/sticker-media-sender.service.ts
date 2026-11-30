import { Message, MessageMedia, MessageSendOptions } from 'whatsapp-web.js';

import * as config from '../config/config.json';
import { WhatsappService } from '@client/whatsapp.service';
import { encodeStickerAudio } from './sticker-audio.service';

export async function stickerMediaSender(
  message: Message,
  whatsappClient: WhatsappService,
  isImage: boolean,
  chatId = message.from,
): Promise<void> {
  await whatsappClient.sendMessage(chatId, '*[⏳]* Cargando..');
  try {
    const media = await message.downloadMedia();
    if (!media) {
      throw new Error('No se pudo descargar el contenido del mensaje.');
    }

    if (isImage) {
      const options: MessageSendOptions = { ...config };
      const audio = await getStickerAudio(message, media);
      if (audio) {
        options.stickerAudio = audio;
      }
      await whatsappClient.sendMediaToSticker(chatId, media, options);
      console.log(
        `Imagen --> Sticker a ${message.from}: ${(await message.getContact()).pushname}`,
      );
    } else {
      await whatsappClient.sendPhotoWithCaption(chatId, media);
      console.log(
        `Sticker --> Imagen a ${message.from}: ${(await message.getContact()).pushname}`,
      );
    }
    await whatsappClient.sendMessage(chatId, '*[✅]* Servite pa');
  } catch (error) {
    console.error(`Error convirtiendole ${message.from}: ${error}`);
    await whatsappClient.sendMessage(chatId, '*[❎]* Uuuu algo falló');
  }
}

async function getStickerAudio(message: Message, media: MessageMedia) {
  try {
    if (message.hasStickerAudio) {
      return await message.downloadStickerAudio();
    }
    if (media.mimetype.startsWith('video/')) {
      // Match the animation length in whatsapp-web.js.
      return await encodeStickerAudio(media, 5);
    }
  } catch {
    console.warn('No se pudo obtener el audio. Enviando sticker sin sonido.');
  }
}
