import { Injectable, Logger } from '@nestjs/common';
import { Message, MessageTypes, type StickerAudio } from 'whatsapp-web.js';

import { WhatsappService } from '@client/whatsapp.service';
import { CommandRegistry } from '@command-registry/command-registry';
import { UserSession } from '@session/user-session.interface';
import { AbstractCommand } from '@shared/interfaces/abstract-command.interface';
import * as stickerOptions from '../shared/config/config.json';
import { encodeStickerAudio } from '../shared/services/sticker-audio.service';

interface AddStickerAudioData {
  source?: Message;
}

const MAX_AUDIO_SECONDS = 10;
const SOURCE_PROMPT =
  'Mandame la foto, el video o el sticker al que querés ponerle sonido. Para salir, escribí */cancelar*.';
const AUDIO_PROMPT = `Ahora mandame una nota de voz o un archivo de audio. Uso hasta los primeros ${MAX_AUDIO_SECONDS} segundos. Para salir, escribí */cancelar*.`;
const SOURCE_TYPES: MessageTypes[] = [
  MessageTypes.IMAGE,
  MessageTypes.VIDEO,
  MessageTypes.STICKER,
];
const AUDIO_TYPES: MessageTypes[] = [
  MessageTypes.VOICE,
  MessageTypes.AUDIO,
  MessageTypes.DOCUMENT,
];

@Injectable()
export class AddStickerAudioCommand extends AbstractCommand<AddStickerAudioData> {
  name = 'agregaraudio';
  description = [
    'Agregá o reemplazá el sonido de una foto, un video o un sticker.',
    '1. Respondé a ese mensaje con */agregaraudio*, o escribí el comando solo y mandame la foto, el video o el sticker cuando te lo pida.',
    `2. Mandame una nota de voz o un archivo de audio. Uso hasta los primeros ${MAX_AUDIO_SECONDS} segundos y te devuelvo el sticker con el nuevo sonido.`,
    'Para salir, escribí */cancelar*.',
  ].join('\n');
  usesSession = true;
  firstStep = 'source';
  backSteps = { audio: this.firstStep };

  private readonly logger = new Logger(AddStickerAudioCommand.name);

  constructor(
    registry: CommandRegistry,
    private readonly whatsapp: WhatsappService,
  ) {
    super(registry);
  }

  async execute(
    message: Message,
    session: UserSession<AddStickerAudioData>,
  ): Promise<UserSession<AddStickerAudioData> | void> {
    const text = message.body.trim().toLowerCase();
    if (text === '/cancelar') {
      await this.whatsapp.sendMessage(
        message.from,
        'Listo, cancelé el sticker.',
      );
      return;
    }

    const startsCommand = text.split(/\s+/, 1)[0] === `/${this.name}`;
    if (session.back || startsCommand) {
      session.back = false;
      session.data = {};
      session.steps = [this.firstStep];
    }

    const source = session.data.source;
    if (source) {
      return this.addAudio(message, source, session);
    }

    const candidate =
      startsCommand && message.hasQuotedMsg
        ? await message.getQuotedMessage()
        : message;
    if (candidate?.hasMedia && SOURCE_TYPES.includes(candidate.type)) {
      session.data.source = candidate;
      session.steps.push('audio');
      await this.whatsapp.sendMessage(message.from, AUDIO_PROMPT);
    } else {
      await this.whatsapp.sendMessage(message.from, SOURCE_PROMPT);
    }
    return session;
  }

  private async addAudio(
    message: Message,
    source: Message,
    session: UserSession<AddStickerAudioData>,
  ): Promise<UserSession<AddStickerAudioData> | void> {
    const stickerAudio = await this.readAudio(message);
    if (!stickerAudio) {
      await this.whatsapp.sendMessage(
        message.from,
        `No pude usar ese mensaje como audio. ${AUDIO_PROMPT}`,
      );
      return session;
    }

    const media = await source.downloadMedia();
    if (!media) {
      session.data = {};
      session.steps = [this.firstStep];
      await this.whatsapp.sendMessage(
        message.from,
        `No pude descargar el original. ${SOURCE_PROMPT}`,
      );
      return session;
    }

    await this.whatsapp.sendMediaToSticker(message.from, media, {
      ...stickerOptions,
      stickerAudio,
    });
  }

  private async readAudio(message: Message): Promise<StickerAudio | undefined> {
    if (!message.hasMedia || !AUDIO_TYPES.includes(message.type)) {
      return;
    }
    try {
      const audio = await message.downloadMedia();
      if (
        audio?.mimetype.startsWith('audio/') ||
        audio?.mimetype === 'application/ogg'
      ) {
        return await encodeStickerAudio(audio, MAX_AUDIO_SECONDS);
      }
    } catch {
      this.logger.warn('No se pudo preparar el audio del sticker.');
    }
  }
}
