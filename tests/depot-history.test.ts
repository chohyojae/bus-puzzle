import { describe, expect, it } from 'vitest';
import { newDepotClear, recordDepotClear } from '../src/storage/depot-history';
import { exportBackup, mergeSaves, parseBackup } from '../src/storage/import-export';
import { createEmptySave, migrateSave, saveSchema } from '../src/storage/save-schema';

const id = 'depot-lighthouse';

describe('승강장 클리어 기록', () => {
  it('같은 완료 이벤트를 한 번만 저장하고 재도전 기록을 따로 남긴다', () => {
    const first = newDepotClear(id, 4, 8, 0);
    const second = newDepotClear(id, 4, 4);
    const once = recordDepotClear(createEmptySave(), first);
    const twice = recordDepotClear(recordDepotClear(once, first), second);
    const restored = parseBackup(exportBackup(twice));
    expect(restored.roundProgressById[id].clearCount).toBe(2);
    expect(restored.depotClearHistory?.map((entry) => entry.usedBays - entry.startingBays)).toEqual([4, 0]);
    expect(restored.depotClearHistory?.map((entry) => entry.difficulty)).toEqual([0, undefined]);
  });

  it('이전 버전에서 1점으로 저장한 클리어 기록과 해금 상태를 보존한다', () => {
    const oldClear = newDepotClear(id, 4, 4, 1);
    const save = recordDepotClear(createEmptySave(), oldClear);
    const migrated = migrateSave({ ...save, saveSchemaVersion: 7 });
    expect(migrated).toEqual(save);
  });

  it('두 기기에서 따로 깬 판을 합치고 이전 기록과 공통 기록은 한 번씩만 센다', () => {
    const older = createEmptySave();
    older.roundProgressById[id] = {
      cleared: true,
      clearCount: 3,
      clearedRevision: 1,
      firstClearedAt: '2026-01-01T00:00:00.000Z',
      lastClearedAt: '2026-01-03T00:00:00.000Z',
    };
    const shared = recordDepotClear(older, newDepotClear(id, 5, 6));
    const left = recordDepotClear(shared, newDepotClear(id, 5, 7));
    const right = recordDepotClear(shared, newDepotClear(id, 5, 5));
    const merged = mergeSaves(left, right);
    expect(merged.roundProgressById[id].clearCount).toBe(6);
    expect(merged.depotClearHistory).toHaveLength(3);
    expect(merged.roundProgressById[id].firstClearedAt).toBe('2026-01-01T00:00:00.000Z');
    expect(mergeSaves(merged, older)).toEqual(merged);
    expect(mergeSaves(merged, right)).toEqual(merged);
  });

  it('기본 칸 수보다 적거나 상한을 넘는 기록은 백업에서 거부한다', () => {
    for (const clear of [newDepotClear(id, 7, 6), newDepotClear(id, 4, 9), newDepotClear(id, 8, 8)]) {
      expect(saveSchema.safeParse({ ...createEmptySave(), depotClearHistory: [clear] }).success).toBe(false);
    }
  });
});
