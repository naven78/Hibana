import localforage from 'localforage';
import { z } from 'zod';
import useStatsStore from '@/features/Progress/store/useStatsStore';
import useSetProgressStore from '@/features/Progress/store/useSetProgressStore';

const setStore = localforage.createInstance({ name: 'kanadojo', storeName: 'set_progress' });
const statKey = 'kanadojo-stats';
const achievementKey = 'kanadojo-achievements';
const reviewKey = 'kanadojo-auto-learning';
const sessionKey = 'kanadojo-session-history-v1';
const visitKey = 'kanadojo-visits';
const gauntletKey = 'kanadojo-gauntlet-stats';
const setKey = 'kanadojo-set-progress-v1';

const number = z.number().nonnegative();
const object = z.record(z.string(), z.unknown());
const session = z.looseObject({
  dojoType: z.enum(['kana', 'kanji', 'vocabulary']),
  sessionType: z.enum(['classic', 'blitz', 'gauntlet']),
  gameMode: z.string(),
  endedAt: number.max(8640000000000000),
  durationMs: number,
  summary: z.looseObject({ correct: number, wrong: number, accuracy: number.max(1) }),
});
const sessions = z.looseObject({
  version: z.literal(1),
  totalSessions: number,
  sessionOrder: z.array(z.string()),
  sessionsById: z.record(z.string(), session),
  activeSessionsById: object,
});
const backupSchema = z.object({
  format: z.literal('kanadojo-progress'),
  version: z.literal(1),
  createdAt: z.iso.datetime(),
  stats: z.looseObject({ state: z.looseObject({ allTimeStats: object }), version: number }),
  achievements: z.looseObject({ state: object, version: number }).nullable(),
  reviews: z.looseObject({ state: object, version: number }).nullable(),
  visits: z.array(z.string()).nullable(),
  sessions: sessions.nullable(),
  gauntlet: z.looseObject({ version: z.literal(1) }).nullable(),
  sets: z.object({
    version: z.literal(1),
    updatedAt: number,
    kanji: z.record(z.string(), z.object({ correct: number })),
    vocabulary: z.record(z.string(), z.object({ meaningCorrect: number, readingCorrect: number })),
  }),
});

export type ProgressBackupFile = z.infer<typeof backupSchema>;
export type SavedSession = z.infer<typeof session>;

function readLocal(key: string): unknown {
  return JSON.parse(localStorage.getItem(key) ?? 'null');
}

export async function readSavedSessions() {
  const history = sessions.nullable().parse(await localforage.getItem(sessionKey));
  return history?.sessionOrder.flatMap(id => {
    const record = history.sessionsById[id];
    return record ? [record] : [];
  }) ?? [];
}

export async function createProgressBackup() {
  const [, visits, history, gauntlet] = await Promise.all([
    useSetProgressStore.getState().hydrate(),
    localforage.getItem(visitKey),
    localforage.getItem(sessionKey),
    localforage.getItem(gauntletKey),
  ]);
  return backupSchema.parse({
    format: 'kanadojo-progress',
    version: 1,
    createdAt: new Date().toISOString(),
    stats: {
      state: { allTimeStats: useStatsStore.getState().allTimeStats },
      version: useStatsStore.persist.getOptions().version ?? 0,
    },
    achievements: readLocal(achievementKey),
    reviews: readLocal(reviewKey),
    visits,
    sessions: history,
    gauntlet,
    sets: useSetProgressStore.getState().data,
  });
}

export function parseProgressBackup(value: unknown) {
  return backupSchema.parse(value);
}

async function writeBackup(data: ProgressBackupFile) {
  await setStore.setItem(setKey, data.sets);
  for (const [key, value] of [
    [sessionKey, data.sessions],
    [visitKey, data.visits],
    [gauntletKey, data.gauntlet],
  ] as const) {
    if (value === null) await localforage.removeItem(key);
    else await localforage.setItem<unknown>(key, value);
  }
  for (const [key, value] of [
    [statKey, data.stats],
    [achievementKey, data.achievements],
    [reviewKey, data.reviews],
  ] as const) {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  }
}

export async function restoreProgressBackup(data: ProgressBackupFile) {
  const previous = await createProgressBackup();
  try {
    await writeBackup(data);
  } catch (error) {
    await writeBackup(previous);
    throw error;
  }
}
