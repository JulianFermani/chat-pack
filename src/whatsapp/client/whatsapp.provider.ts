import { resolve } from 'node:path';
import { ConfigService } from '@nestjs/config';
import type { Connection } from 'mongoose';
import { Client, LocalAuth, RemoteAuth } from 'whatsapp-web.js';

import { DATABASE_CONNECTION } from '@database/database.constants';
import { createWhatsappSessionStore } from './whatsapp-session.store';

export const WHATSAPP_CLIENT = 'WHATSAPP_CLIENT';

type WhatsappAuthMode = 'local' | 'remote';

const DEFAULT_CLIENT_ID = 'cliente';
const DEFAULT_REMOTE_BACKUP_SYNC_INTERVAL_MS = 60000;

const getRequiredConfig = (
  configService: ConfigService,
  key: string,
): string => {
  const value = configService.get<string>(key)?.trim();

  if (!value) {
    throw new Error(`Falta la variable de entorno requerida: ${key}`);
  }

  return value;
};

const getWhatsappAuthMode = (
  configService: ConfigService,
): WhatsappAuthMode => {
  const authMode = configService.get<string>('WHATSAPP_AUTH_MODE')?.trim();

  if (authMode === 'local' || authMode === 'remote') {
    return authMode;
  }

  throw new Error('WHATSAPP_AUTH_MODE debe ser "local" o "remote".');
};

const getWhatsappClientId = (configService: ConfigService): string =>
  configService.get<string>('WHATSAPP_CLIENT_ID')?.trim() || DEFAULT_CLIENT_ID;

const getRemoteBackupSyncIntervalMs = (
  configService: ConfigService,
): number => {
  const configuredValue = configService
    .get<string>('WHATSAPP_REMOTE_BACKUP_SYNC_INTERVAL_MS')
    ?.trim();

  if (!configuredValue) {
    return DEFAULT_REMOTE_BACKUP_SYNC_INTERVAL_MS;
  }

  const backupSyncIntervalMs = Number(configuredValue);

  if (
    !Number.isInteger(backupSyncIntervalMs) ||
    backupSyncIntervalMs < DEFAULT_REMOTE_BACKUP_SYNC_INTERVAL_MS
  ) {
    throw new Error(
      'WHATSAPP_REMOTE_BACKUP_SYNC_INTERVAL_MS debe ser un entero de al menos 60000.',
    );
  }

  return backupSyncIntervalMs;
};

const buildAuthStrategy = (
  configService: ConfigService,
  connection: Connection,
) => {
  const authMode = getWhatsappAuthMode(configService);
  const clientId = getWhatsappClientId(configService);

  if (authMode === 'local') {
    return new LocalAuth({
      clientId,
    });
  }

  const database = connection.db;
  if (!database) {
    throw new Error('La conexión a MongoDB para WhatsApp no está disponible.');
  }

  const dataPath = resolve('.wwebjs_auth');

  return new RemoteAuth({
    clientId,
    dataPath,
    store: createWhatsappSessionStore(database, dataPath),
    backupSyncIntervalMs: getRemoteBackupSyncIntervalMs(configService),
  });
};

export const whatsappClientProvider = {
  provide: WHATSAPP_CLIENT,
  inject: [ConfigService, DATABASE_CONNECTION],
  useFactory: (configService: ConfigService, connection: Connection) => {
    const client = new Client({
      authStrategy: buildAuthStrategy(configService, connection),
      puppeteer: {
        executablePath: getRequiredConfig(configService, 'CHROMIUM_DIR'),
        headless: true,
        ignoreHTTPSErrors: true,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-accelerated-2d-canvas',
          '--no-first-run',
          '--no-zygote',
          '--disable-gpu',
        ],
      },
      ffmpegPath: configService.get<string>('FFMPEG_PATH')?.trim() || 'ffmpeg',
    });
    return client;
  },
};
