import { Injectable } from '@nestjs/common';

import { WhatsappService } from '@client/whatsapp.service';
import { MessageContext } from '@command-handler/interfaces/message-context.interface';
import { CommandRegistry } from '@command-registry/command-registry';
import { SocialLinkDetectorService } from '@features/social-media-downloader/services/social-link-detector.service';

@Injectable()
export class CommandResolverService {
  constructor(
    private readonly commandRegistry: CommandRegistry,
    private readonly whatsappClient: WhatsappService,
    private readonly socialLinkDetector: SocialLinkDetectorService,
  ) {}

  async resolve(ctx: MessageContext) {
    if (ctx.isCommand && ctx.commandName) {
      const cmd = this.commandRegistry.get(ctx.commandName);
      if (!cmd) {
        await this.whatsappClient.sendMessage(
          ctx.userId,
          `Comando desconocido: ${ctx.commandName}, para ver la lista de comandos envie */comandos*`,
        );
        return undefined;
      }
      return cmd;
    }

    const isGroupStickerReply =
      ctx.isGroup &&
      ctx.message.hasQuotedMsg &&
      (ctx.normalizedText === 'sticker' || ctx.normalizedText === 'imagen');
    if (ctx.isMedia || isGroupStickerReply) {
      const key = ctx.isGroup ? 'stickergroupmessage' : 'stickerdirectmessage';
      return this.commandRegistry.get(key);
    }

    if (this.socialLinkDetector.extractFirstSupportedUrl(ctx.body)) {
      return this.commandRegistry.get('socialdownload');
    }

    return undefined;
  }
}
