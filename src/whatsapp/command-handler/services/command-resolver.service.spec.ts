import { CommandResolverService } from './command-resolver.service';
import { MessageContext } from '@command-handler/interfaces/message-context.interface';

describe('CommandResolverService', () => {
  const commandRegistry = {
    get: jest.fn(),
  };

  const whatsappClient = {
    sendMessage: jest.fn(),
  };

  const socialLinkDetector = {
    extractFirstSupportedUrl: jest.fn(),
  };

  let service: CommandResolverService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new CommandResolverService(
      commandRegistry as any,
      whatsappClient as any,
      socialLinkDetector as any,
    );
  });

  function buildContext(partial?: Partial<MessageContext>): MessageContext {
    return {
      userId: 'user-1',
      body: '/hola',
      normalizedText: '/hola',
      isCommand: true,
      commandName: 'hola',
      isGroup: false,
      isMedia: false,
      message: { from: 'user-1', body: '/hola' } as any,
      ...partial,
    };
  }

  it('returns command when slash command exists', async () => {
    const command = { name: 'hola' };
    commandRegistry.get.mockReturnValue(command);
    socialLinkDetector.extractFirstSupportedUrl.mockReturnValue(
      'https://x.com/user/status/1',
    );

    const result = await service.resolve(buildContext());

    expect(commandRegistry.get).toHaveBeenCalledWith('hola');
    expect(result).toBe(command);
    expect(socialLinkDetector.extractFirstSupportedUrl).not.toHaveBeenCalled();
    expect(whatsappClient.sendMessage).not.toHaveBeenCalled();
  });

  it('sends unknown command message when command does not exist', async () => {
    commandRegistry.get.mockReturnValue(undefined);

    const result = await service.resolve(
      buildContext({ commandName: 'inexistente' }),
    );

    expect(result).toBeUndefined();
    expect(whatsappClient.sendMessage).toHaveBeenCalledWith(
      'user-1',
      'Comando desconocido: inexistente, para ver la lista de comandos envie */comandos*',
    );
  });

  it('resolves media command for group chats', async () => {
    const mediaCommand = { name: 'sticker-group' };
    commandRegistry.get.mockReturnValue(mediaCommand);

    const result = await service.resolve(
      buildContext({ isCommand: false, isMedia: true, isGroup: true }),
    );

    expect(commandRegistry.get).toHaveBeenCalledWith('stickergroupmessage');
    expect(result).toBe(mediaCommand);
  });

  it('resolves media command for direct chats', async () => {
    const mediaCommand = { name: 'sticker-direct' };
    commandRegistry.get.mockReturnValue(mediaCommand);

    const result = await service.resolve(
      buildContext({ isCommand: false, isMedia: true, isGroup: false }),
    );

    expect(commandRegistry.get).toHaveBeenCalledWith('stickerdirectmessage');
    expect(result).toBe(mediaCommand);
  });

  it('routes a plain text group reply to the sticker command', async () => {
    const mediaCommand = { name: 'sticker-group' };
    commandRegistry.get.mockReturnValue(mediaCommand);

    const result = await service.resolve(
      buildContext({
        isCommand: false,
        isGroup: true,
        body: 'Sticker',
        normalizedText: 'sticker',
        message: { hasQuotedMsg: true } as Message,
      }),
    );

    expect(result).toBe(mediaCommand);
  });

  it('resolves social download command after command and media resolution', async () => {
    const socialCommand = { name: 'socialDownload' };
    socialLinkDetector.extractFirstSupportedUrl.mockReturnValue(
      'https://www.instagram.com/reel/abc/',
    );
    commandRegistry.get.mockReturnValue(socialCommand);

    const result = await service.resolve(
      buildContext({
        isCommand: false,
        isMedia: false,
        commandName: undefined,
        body: 'mira https://www.instagram.com/reel/abc/',
        normalizedText: 'mira https://www.instagram.com/reel/abc/',
      }),
    );

    expect(socialLinkDetector.extractFirstSupportedUrl).toHaveBeenCalledWith(
      'mira https://www.instagram.com/reel/abc/',
    );
    expect(commandRegistry.get).toHaveBeenCalledWith('socialdownload');
    expect(result).toBe(socialCommand);
  });

  it('keeps media command priority over social links', async () => {
    const mediaCommand = { name: 'sticker-direct' };
    commandRegistry.get.mockReturnValue(mediaCommand);

    const result = await service.resolve(
      buildContext({
        isCommand: false,
        isMedia: true,
        body: 'https://x.com/user/status/1',
        normalizedText: 'https://x.com/user/status/1',
      }),
    );

    expect(commandRegistry.get).toHaveBeenCalledWith('stickerdirectmessage');
    expect(socialLinkDetector.extractFirstSupportedUrl).not.toHaveBeenCalled();
    expect(result).toBe(mediaCommand);
  });

  it('returns undefined when message is neither command nor media', async () => {
    socialLinkDetector.extractFirstSupportedUrl.mockReturnValue(undefined);

    const result = await service.resolve(
      buildContext({
        isCommand: false,
        isMedia: false,
        commandName: undefined,
        body: 'hola',
        normalizedText: 'hola',
      }),
    );

    expect(result).toBeUndefined();
    expect(commandRegistry.get).not.toHaveBeenCalledWith('hola');
  });
});
import type { Message } from 'whatsapp-web.js';
