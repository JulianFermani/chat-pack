import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';

import { SessionManager } from './session-manager';
import { getSessionChatId } from './session-key';
import { WhatsappService } from '@client/whatsapp.service';

@Injectable()
export class SessionCleaner {
  private readonly logger = new Logger(SessionCleaner.name);

  constructor(
    private readonly sessionManager: SessionManager,
    private readonly whatsappService: WhatsappService,
  ) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async handleCleanup(): Promise<void> {
    const removed = this.sessionManager.cleanInactiveSessions(5 * 60 * 1000);
    for (const sessionKey of removed) {
      await this.whatsappService.sendMessage(
        getSessionChatId(sessionKey),
        '🚮 Tu sesión expiró por inactividad. Si querés empezar de nuevo, enviá un comando.',
      );
    }
  }
}
