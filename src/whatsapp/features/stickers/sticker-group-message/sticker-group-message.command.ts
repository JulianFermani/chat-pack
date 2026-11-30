import { Message } from 'whatsapp-web.js';

import { Injectable } from '@nestjs/common';

import { StickerGroupMessageHandler } from './sticker-group-message.handler';
import { CommandRegistry } from '@command-registry/command-registry';
import { UserSession } from '@session/user-session.interface';
import { AbstractCommand } from '@shared/interfaces/abstract-command.interface';

@Injectable()
export class StickerGroupMessageCommand extends AbstractCommand {
  name = 'stickerGroupMessage';
  description = [
    'En grupos, respondé *sticker* a una foto o un video, o poné *sticker* en el texto al enviarlo. Si el video tiene sonido, uso los primeros cinco segundos.',
    'Para elegir otro audio, respondé con */agregaraudio*. Para convertir un sticker en imagen, respondé con *imagen*.',
  ].join('\n');
  usesSession = false;

  constructor(
    registry: CommandRegistry,
    private readonly handler: StickerGroupMessageHandler,
  ) {
    super(registry);
  }

  async execute(message: Message): Promise<UserSession | void> {
    await this.handler.handle(message);
  }
}
