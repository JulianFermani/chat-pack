import type { Message } from 'whatsapp-web.js';

export function getSessionKey(message: Message): string {
  return message.from.endsWith('@g.us') && message.author
    ? `${message.from}/${message.author}`
    : message.from;
}

export function getSessionChatId(sessionKey: string): string {
  return sessionKey.split('/')[0];
}
