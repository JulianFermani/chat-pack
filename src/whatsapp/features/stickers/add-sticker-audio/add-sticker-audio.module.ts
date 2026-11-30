import { Module } from '@nestjs/common';

import { WhatsappModule } from '@client/whatsapp.module';
import { CommandRegistryModule } from '@command-registry/command-registry.module';
import { AddStickerAudioCommand } from './add-sticker-audio.command';

@Module({
  imports: [WhatsappModule, CommandRegistryModule],
  providers: [AddStickerAudioCommand],
})
export class AddStickerAudioModule {}
