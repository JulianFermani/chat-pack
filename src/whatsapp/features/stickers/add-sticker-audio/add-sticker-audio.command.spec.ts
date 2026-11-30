import { Message, MessageMedia, MessageTypes } from 'whatsapp-web.js';

import type { WhatsappService } from '@client/whatsapp.service';
import { CommandHandlerService } from '@command-handler/command-handler.service';
import {
  CommandExecuterService,
  CommandResolverService,
  SessionFlowService,
} from '@command-handler/services';
import { CommandRegistry } from '@command-registry/command-registry';
import { getCommandBuilderMessage } from '@features/get-commands/presenter/get-commands.presenter';
import { SocialLinkDetectorService } from '@features/social-media-downloader/services/social-link-detector.service';
import { SessionManager } from '@session/session-manager';
import { encodeStickerAudio } from '../shared/services/sticker-audio.service';
import { AddStickerAudioCommand } from './add-sticker-audio.command';

jest.mock('../shared/services/sticker-audio.service');

describe('/agregaraudio', () => {
  const whatsapp = {
    sendMessage: jest.fn(),
    sendMediaToSticker: jest.fn(),
    sendSeen: jest.fn(),
  };
  const audio = { data: 'b2dn', mimetype: 'audio/ogg; codecs=opus' };
  const recording = new MessageMedia('audio/ogg', 'cmF3');
  const sticker = new MessageMedia('image/webp', 'd2VicA==');
  const group = 'group@g.us';
  const alice = 'alice@c.us';
  const bob = 'bob@c.us';
  let handler: CommandHandlerService;
  let registry: CommandRegistry;

  function message(fields: Partial<Message>): Message {
    return {
      from: group,
      author: alice,
      body: '',
      type: MessageTypes.TEXT,
      ...fields,
    } as Message;
  }

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(encodeStickerAudio).mockResolvedValue(audio);
    const client = whatsapp as unknown as WhatsappService;
    registry = new CommandRegistry();
    new AddStickerAudioCommand(registry, client).onModuleInit();
    const sessions = new SessionManager();
    const executer = new CommandExecuterService(sessions, client);
    handler = new CommandHandlerService(
      sessions,
      client,
      new SessionFlowService(registry, client, sessions, executer),
      new CommandResolverService(
        registry,
        client,
        new SocialLinkDetectorService(),
      ),
      executer,
    );
  });

  it('adds audio to a quoted sticker and ignores another group member’s voice note', async () => {
    const source = message({
      type: MessageTypes.STICKER,
      hasMedia: true,
      hasStickerAudio: true,
      downloadMedia: jest.fn().mockResolvedValue(sticker),
      downloadStickerAudio: jest.fn(),
    });
    const command = message({
      body: '/agregaraudio',
      hasQuotedMsg: true,
      getQuotedMessage: jest.fn().mockResolvedValue(source),
    });
    const voiceNote = message({
      type: MessageTypes.VOICE,
      hasMedia: true,
      downloadMedia: jest.fn().mockResolvedValue(recording),
    });

    await Promise.all([
      handler.handle(command),
      handler.handle({ ...voiceNote, author: bob }),
    ]);
    expect(whatsapp.sendMediaToSticker).not.toHaveBeenCalled();

    await handler.handle(voiceNote);

    expect(source.downloadStickerAudio).not.toHaveBeenCalled();
    expect(encodeStickerAudio).toHaveBeenCalledWith(recording, 10);
    expect(whatsapp.sendMediaToSticker).toHaveBeenCalledWith(
      group,
      sticker,
      expect.objectContaining({
        sendMediaAsSticker: true,
        stickerAudio: audio,
      }),
    );

    await handler.handle(voiceNote);
    expect(whatsapp.sendMediaToSticker).toHaveBeenCalledTimes(1);
  });

  it('collects a photo and an audio document after a standalone command', async () => {
    const photo = new MessageMedia('image/jpeg', 'cGhvdG8=');
    await Promise.all([
      handler.handle(message({ body: '/agregaraudio' })),
      handler.handle(
        message({
          type: MessageTypes.IMAGE,
          hasMedia: true,
          downloadMedia: jest.fn().mockResolvedValue(photo),
        }),
      ),
      handler.handle(message({ body: 'esto no es audio' })),
      handler.handle(
        message({
          type: MessageTypes.DOCUMENT,
          hasMedia: true,
          downloadMedia: jest.fn().mockResolvedValue(recording),
        }),
      ),
    ]);

    expect(whatsapp.sendMessage).toHaveBeenCalledWith(
      group,
      expect.stringContaining('No pude usar ese mensaje como audio'),
    );
    expect(whatsapp.sendMediaToSticker).toHaveBeenCalledWith(
      group,
      photo,
      expect.objectContaining({ stickerAudio: audio }),
    );
  });

  it('cancels the request and lists instructions in the command menu', async () => {
    await handler.handle(message({ body: '/agregaraudio' }));
    await handler.handle(message({ body: '/cancelar' }));
    await handler.handle(message({ type: MessageTypes.VOICE, hasMedia: true }));

    expect(whatsapp.sendMessage).toHaveBeenLastCalledWith(
      group,
      'Listo, cancelé el sticker.',
    );
    expect(whatsapp.sendMediaToSticker).not.toHaveBeenCalled();
    const menu = getCommandBuilderMessage(registry.getAll());
    expect(menu).toContain('*/agregaraudio*');
    expect(menu).toContain('nota de voz o un archivo de audio');
    expect(menu).toContain('*/cancelar*');
  });
});
