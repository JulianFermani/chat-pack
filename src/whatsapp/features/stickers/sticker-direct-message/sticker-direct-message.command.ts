import { Message } from 'whatsapp-web.js';

import { Injectable } from '@nestjs/common';

import { StickerDirectMessageHandler } from './sticker-direct-message.handler';
import { CommandRegistry } from '@command-registry/command-registry';
import { UserSession } from '@session/user-session.interface';
import { AbstractCommand } from '@shared/interfaces/abstract-command.interface';

@Injectable()
export class StickerDirectMessageCommand extends AbstractCommand {
  name = 'stickerDirectMessage';
  description = [
    'En privado, mandame una foto o un video y te devuelvo un sticker sin que tengas que escribir un comando.',
    'Si el video tiene sonido, uso los primeros cinco segundos. Para ponerle otro audio, respondé al video con */agregaraudio*.',
    'Si me mandás un sticker, te lo devuelvo como imagen.',
  ].join('\n');
  usesSession = false;

  constructor(
    registry: CommandRegistry,
    private readonly handler: StickerDirectMessageHandler,
  ) {
    super(registry);
  }

  async execute(message: Message): Promise<UserSession | void> {
    await this.handler.handle(message);
  }
}
