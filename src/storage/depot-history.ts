import { z } from 'zod';
import type { SaveData } from './save-schema';

const bayCount = z.number().int().min(3).max(7);
export const depotClearSchema = z
  .object({
    id: z.string().regex(/^[0-9a-f]{32}$/),
    stageId: z.string().regex(/^[a-z][a-z0-9-]{0,79}$/),
    clearedAt: z.string().datetime(),
    startingBays: bayCount,
    usedBays: z.number().int().min(3).max(8),
    difficulty: z.number().int().min(1).max(10).optional(),
  })
  .strict()
  .refine((entry) => entry.startingBays <= entry.usedBays, '승강장 수를 확인해 주세요.');

export type DepotClear = z.infer<typeof depotClearSchema>;
export const depotClearHistorySchema = z
  .array(depotClearSchema)
  .refine((rows) => new Set(rows.map(({ id }) => id)).size === rows.length, '중복된 클리어 기록입니다.');

export function newDepotClear(
  stageId: string,
  startingBays: number,
  usedBays: number,
  difficulty?: number,
): DepotClear {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const id = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return { id, stageId, clearedAt: new Date().toISOString(), startingBays, usedBays, difficulty };
}

export function recordDepotClear(save: SaveData, clear: DepotClear): SaveData {
  const history = save.depotClearHistory ?? [];
  if (history.some(({ id }) => id === clear.id)) return save;
  const previous = save.roundProgressById[clear.stageId];
  return {
    ...save,
    depotClearHistory: [...history, clear],
    roundProgressById: {
      ...save.roundProgressById,
      [clear.stageId]: {
        cleared: true,
        firstClearedAt:
          previous && previous.firstClearedAt < clear.clearedAt ? previous.firstClearedAt : clear.clearedAt,
        lastClearedAt:
          previous && previous.lastClearedAt > clear.clearedAt ? previous.lastClearedAt : clear.clearedAt,
        clearCount: (previous?.clearCount ?? 0) + 1,
        clearedRevision: previous?.clearedRevision ?? 1,
      },
    },
  };
}

export function countDepotClears(entries: DepotClear[] = []) {
  const counts = new Map<string, number>();
  for (const { stageId } of entries) counts.set(stageId, (counts.get(stageId) ?? 0) + 1);
  return counts;
}

export function mergeDepotHistory(merged: SaveData, current: SaveData, incoming: SaveData) {
  if (!incoming.depotClearHistory?.length && !current.depotClearHistory?.length) return;
  const records = new Map<string, DepotClear>();
  for (const entry of [...(current.depotClearHistory ?? []), ...(incoming.depotClearHistory ?? [])]) {
    const previous = records.get(entry.id);
    if (!previous || Date.parse(entry.clearedAt) > Date.parse(previous.clearedAt))
      records.set(entry.id, entry);
  }
  merged.depotClearHistory = [...records.values()].sort(
    (a, b) => Date.parse(a.clearedAt) - Date.parse(b.clearedAt) || a.id.localeCompare(b.id),
  );
  const currentCount = countDepotClears(current.depotClearHistory);
  const incomingCount = countDepotClears(incoming.depotClearHistory);
  for (const [id, count] of countDepotClears(merged.depotClearHistory)) {
    const progress = merged.roundProgressById[id];
    if (!progress) continue;
    // Older saves only recorded a count. Shared pre-upgrade clears must be counted once.
    const earlier = Math.max(
      0,
      (current.roundProgressById[id]?.clearCount ?? 0) - (currentCount.get(id) ?? 0),
      (incoming.roundProgressById[id]?.clearCount ?? 0) - (incomingCount.get(id) ?? 0),
    );
    progress.clearCount = earlier + count;
  }
}
