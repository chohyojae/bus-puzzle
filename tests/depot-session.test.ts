import { zstdCompressSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { stageOrder } from '../src/game/depot/campaign/progression';
import {
  createDepot,
  dispatchBus,
  recommendBus,
  restoreLeftFirstQueue,
  startSteadyBelt,
  tickDepot,
  tickLiveDepot,
} from '../src/game/depot/logic';
import {
  checkpoint,
  newSession,
  openDepot,
  previousDepotRun,
  resumeSession,
  storeDepotRun,
  undoDispatch,
} from '../src/game/depot/session';
import { stops } from '../src/game/depot/stages';
import { exportBackup, parseBackup, readBackupFile } from '../src/storage/import-export';
import { createEmptySave, migrateSave, saveSchema } from '../src/storage/save-schema';

it('이전 캠페인 백업의 출차 기록과 이미 열린 다음 정류장을 ID로 보존한다', () => {
  const stageId = 'depot-pinwheel-4';
  const level = stops.findIndex((stop) => stop.id === stageId) + 1;
  expect(level).toBeGreaterThan(0);
  const before = createDepot(level, 'compact', 'left-first', 4);
  const id = recommendBus(before);
  if (!id) throw new Error('구형 캠페인 첫 차를 찾을 수 없습니다.');
  const dispatched = dispatchBus(before, id);
  expect(dispatched.reason).toBeUndefined();
  const saved = migrateSave({
    ...createEmptySave(),
    saveSchemaVersion: 5,
    roundProgressById: {
      [stageId]: {
        cleared: true,
        clearCount: 1,
        clearedRevision: 1,
        firstClearedAt: '2026-11-21T00:00:00Z',
        lastClearedAt: '2026-11-21T00:00:00Z',
      },
    },
    depotRun: {
      version: 1,
      fleetVersion: 4,
      stageId,
      layout: 'compact',
      elapsed: 0.5,
      moves: [{ id, at: 0 }],
      steadyBeltFrom: 0,
      orderedBoardingFrom: 0,
      fasterPaceFrom: 0,
    },
  });
  expect(saved.legacyUnlockedDepotIds).toContain('depot-wedge-4');
  const restored = openDepot(parseBackup(exportBackup(saved)));
  expect(restored.game).toEqual(tickDepot(dispatched.state, 0.5));
  expect(checkpoint(restored).stageId).toBe(stageId);
  expect(checkpoint(restored).fleetVersion).toBe(4);
});

it('103판 버전의 76단계 백업은 재배치 후에도 노을 부두의 탑승과 당시 열린 두 정류장을 보존한다', () => {
  const at = '2026-12-01T00:00:00.000Z';
  const stageId = 'depot-sunset';
  const saved = parseBackup(
    JSON.stringify({
      format: 'bus-puzzle-save',
      saveSchemaVersion: 6,
      exportedAt: at,
      data: {
        ...createEmptySave(),
        saveSchemaVersion: 6,
        legacyUnlockedDepotIds: ['depot-comb-7'],
        roundProgressById: {
          [stageId]: {
            cleared: true,
            clearCount: 1,
            clearedRevision: 1,
            firstClearedAt: at,
            lastClearedAt: at,
          },
        },
        depotRun: {
          version: 1,
          fleetVersion: 5,
          layout: 'compact',
          stageId,
          elapsed: 12,
          fasterPaceFrom: 0,
          orderedBoardingFrom: 0,
          steadyBeltFrom: 0,
          moves: [
            { id: 'bus-57', at: 0 },
            { id: 'bus-55', at: 4 },
            { id: 'bus-54', at: 8 },
          ],
        },
      },
    }),
  );
  expect(saved.legacyUnlockedDepotIds).toEqual(['depot-comb-7', 'depot-twin-4']);
  const restored = openDepot(saved);
  expect(stops[restored.game.level - 1].id).toBe(stageId);
  expect(restored.game.boardedCount).toBe(6);
  expect(restored.game.queue).toHaveLength(1584);
  expect(restored.game.buses.filter((b) => b.bay !== null).map((b) => [b.id, b.boarded, b.bay])).toEqual([
    ['bus-54', 4, 2],
    ['bus-55', 2, 1],
    ['bus-57', 0, 0],
  ]);
  expect(parseBackup(exportBackup(saved))).toEqual(saved);
});

it('이전 속도로 저장한 판을 이어서 플레이하고 다시 열어도 출차와 탑승 기록이 유지된다', () => {
  const session = resumeSession({
    version: 1,
    stageId: 'depot-lighthouse',
    moves: [{ id: 'bus-1', at: 0 }],
    elapsed: 2.37,
  });
  const before = tickDepot(session.game, 1);
  const dispatch = dispatchBus(before, 'bus-3');
  expect(dispatch.reason).toBeUndefined();
  session.previous.push(before);
  session.moves.push({ id: 'bus-3', at: before.elapsed });
  session.game = tickDepot(dispatch.state, 1);

  const saved = saveSchema.parse({ ...createEmptySave(), depotRun: checkpoint(session) });
  expect(saved.depotRun?.fasterPaceFrom).toBe(2.37);
  expect(resumeSession(saved.depotRun)).toEqual(session);
});

it('새 배치로 시작한 뒤에도 이전 배치의 출차 기록을 다시 열 수 있다', () => {
  const save = createEmptySave();
  save.depotRun = { version: 1, stageId: 'depot-lighthouse', elapsed: 2.37, moves: [{ id: 'bus-1', at: 0 }] };
  const original = resumeSession(save.depotRun);
  const updated = openDepot(save);
  expect(updated.game.layout).toBe('compact');
  const saved = saveSchema.parse(storeDepotRun(save, checkpoint(updated)));
  expect(openDepot(saved)).toEqual(updated);
  expect(previousDepotRun(saved)).toEqual(save.depotRun);
  expect(openDepot(saved, 'promenade')).toEqual(original);
  original.game = tickLiveDepot(original.game, 0.5);
  const afterLegacyPlay = storeDepotRun(saved, checkpoint(original));
  expect(openDepot(afterLegacyPlay, 'promenade')).toEqual(original);
  expect(openDepot(afterLegacyPlay)).toEqual(updated);
});

it.each([1, 4, 51, 103, 499, 500])(
  '%i단계 출차 직후 BPZ 백업에서 같은 판을 복원하고 첫 수를 되돌린다',
  async (level) => {
    const session = newSession(level);
    expect(session.game.level).toBe(level);
    expect(session.game.fleetVersion).toBe(5);
    const id = recommendBus(session.game);
    if (!id) throw new Error('첫 차를 찾을 수 없습니다.');
    const before = session.game;
    const dispatched = dispatchBus(before, id);
    expect(dispatched.reason).toBeUndefined();
    session.game = tickLiveDepot(dispatched.state, 0.56);
    session.previous.push(before);
    session.moves.push({ id, at: before.elapsed });
    const saved = storeDepotRun(createEmptySave(), checkpoint(session));
    const text = exportBackup(saved);
    const backup = await readBackupFile(new File([zstdCompressSync(text)], 'depot.bpz'));
    expect(backup).toEqual(parseBackup(text));
    const restored = openDepot(backup);
    expect(restored).toEqual(session);
    expect(undoDispatch(restored)).toEqual(newSession(level));
  },
);

it.each([1, 2, 3, 4] as const)(
  '이전 차량 구성 v%i의 출차 기록을 복원하고 빈 판부터 v5로 전환한다',
  (version) => {
    const level = stageOrder.indexOf(1) + 1;
    const session = newSession(level);
    const earlier = createDepot(level, 'compact', 'left-first', version);
    const first = dispatchBus(earlier, 'bus-1');
    expect(first.reason).toBeUndefined();
    session.game = tickLiveDepot(first.state, 1.37);
    session.previous = [earlier];
    session.moves = [{ id: 'bus-1', at: 0 }];
    const run = checkpoint(session);
    const data = migrateSave({
      ...createEmptySave(),
      saveSchemaVersion: version >= 3 ? 5 : 4,
      depotRun: run,
    });
    expect(earlier.buses.every((bus) => bus.angle % 90 === 0)).toBe(version <= 3);
    expect(openDepot(data)).toEqual(session);
    expect(resumeSession(checkpoint(openDepot(data)))).toEqual(session);

    const unplayed = newSession(level);
    expect(unplayed.game.fleetVersion).toBe(5);
    expect(openDepot({ ...data, depotRun: { ...run, moves: [] } })).toEqual(unplayed);
    expect(undoDispatch(session)).toEqual(unplayed);
    unplayed.game = tickLiveDepot(unplayed.game, 1.37);
    expect(resumeSession(checkpoint(unplayed))).toEqual(unplayed);
  },
);

it('진행 중인 구형 차량 판은 탑승 인원을 보존하고 이후부터 왼쪽 줄을 먼저 비운다', () => {
  const before = createDepot(stageOrder.indexOf(0) + 1, 'compact', 'alternating', 1, false);
  const elapsed = 1.6;
  const old = tickDepot(dispatchBus(before, 'bus-1').state, elapsed, { previousBoarding: true });
  const restored = resumeSession({
    version: 1,
    layout: 'compact',
    stageId: 'depot-lighthouse',
    fasterPaceFrom: 0,
    elapsed,
    moves: [{ id: 'bus-1', at: 0 }],
  });
  expect(restored.game).toEqual(startSteadyBelt(restoreLeftFirstQueue(old)));
  expect(restored.game.boardedCount).toBeGreaterThan(0);
  expect(restored.game.fleetVersion).toBe(1);
  const next = dispatchBus(restored.game, 'bus-3');
  expect(next.reason).toBeUndefined();
  restored.moves.push({ id: 'bus-3', at: elapsed });
  restored.previous.push(restored.game);
  restored.game = tickLiveDepot(next.state, 0.8);
  expect(
    resumeSession(saveSchema.parse({ ...createEmptySave(), depotRun: checkpoint(restored) }).depotRun),
  ).toEqual(restored);
});

it('v3 백업의 가속 구간을 복원하고 되돌린 시점부터 일정한 속도로 순환한다', async () => {
  const initial = createDepot(stageOrder.indexOf(0) + 1, 'compact', 'left-first', 2, false);
  const firstMove = { id: 'bus-1', at: 0 };
  const secondMove = { id: 'bus-3', at: 1.554 };
  const elapsed = 1.773;
  const beforeSecond = tickDepot(dispatchBus(initial, firstMove.id).state, secondMove.at, {
    previousBelt: true,
  });
  expect(beforeSecond.entering.length).toBeGreaterThan(0);
  expect(beforeSecond.boardedCount).toBeGreaterThan(0);
  const second = dispatchBus(beforeSecond, secondMove.id);
  expect(second.reason).toBeUndefined();
  const old = tickDepot(second.state, elapsed - secondMove.at, { previousBelt: true });
  const data = {
    ...createEmptySave(),
    saveSchemaVersion: 3,
    depotRun: {
      version: 1,
      layout: 'compact',
      fleetVersion: 2,
      stageId: 'depot-lighthouse',
      moves: [firstMove, secondMove],
      fasterPaceFrom: 0,
      orderedBoardingFrom: 0,
      elapsed,
    },
  };
  const content = JSON.stringify({
    format: 'bus-puzzle-save',
    saveSchemaVersion: 3,
    exportedAt: '2026-11-21T08:00:00Z',
    data,
  });
  const imported = await readBackupFile(new File([zstdCompressSync(content)], 'old.bpz'));
  expect(await readBackupFile(new File([content], 'old.json'))).toEqual(imported);
  const { legacyUnlockedDepotIds, ...migrated } = imported;
  expect(migrated).toEqual({ ...data, saveSchemaVersion: createEmptySave().saveSchemaVersion });
  expect(legacyUnlockedDepotIds ?? []).toEqual(
    stops[0].id === 'depot-lighthouse' ? [] : ['depot-lighthouse'],
  );
  const resumed = openDepot(imported);
  expect(resumed.game).toEqual(startSteadyBelt(old));
  expect(checkpoint(resumed).steadyBeltFrom).toBe(elapsed);
  resumed.game = tickLiveDepot(resumed.game, 0.36);
  expect(resumed.game.beltTime - old.beltTime).toBeCloseTo(0.36, 8);
  expect(resumeSession(checkpoint(resumed))).toEqual(resumed);

  const undone = undoDispatch(resumed);
  if (!undone) throw new Error('두 번째 출차를 되돌릴 수 없습니다.');
  expect(undone.game).toEqual(startSteadyBelt(beforeSecond));
  expect(checkpoint(undone).steadyBeltFrom).toBe(secondMove.at);
  expect(undone.moves).toEqual([firstMove]);
  undone.game = tickLiveDepot(undone.game, 0.36);
  expect(undone.game.beltTime - beforeSecond.beltTime).toBeCloseTo(0.36, 8);
  expect(resumeSession(checkpoint(undone))).toEqual(undone);
  expect(undoDispatch(undone)).toEqual(newSession(stageOrder.indexOf(0) + 1));
});
