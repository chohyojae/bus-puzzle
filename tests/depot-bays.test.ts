import { expect, it } from 'vitest';
import { stageOrder } from '../src/game/depot/campaign/progression';
import { bayGeometry, dispatchBus, getBlockers, recommendBus, tickDepot } from '../src/game/depot/logic';
import {
  checkpoint,
  type DepotSession,
  expandPlatform,
  newSession,
  openDepot,
  storeDepotRun,
  undoDispatch,
} from '../src/game/depot/session';
import { exportBackup, parseBackup } from '../src/storage/import-export';
import { createEmptySave, saveSchema } from '../src/storage/save-schema';

// Fill the bays with accessible vehicles from the opposite end of the lot to the solution.
function fillUntilStuck(session: DepotSession) {
  for (let i = 0; i < session.game.buses.length && session.game.status === 'playing'; i++) {
    const game = session.game;
    const hint = recommendBus(game);
    const available = game.buses.filter(
      (bus) => bus.phase === 'parked' && getBlockers(game, bus.id).length === 0,
    );
    const bus = available.filter((candidate) => candidate.id !== hint).at(-1) ?? available.at(-1);
    if (!bus) throw Error('출차할 차량이 없습니다.');
    const result = dispatchBus(game, bus.id);
    expect(result.reason).toBeUndefined();
    session.moves.push({ id: bus.id, at: game.elapsed });
    session.previous.push(game);
    session.game = tickDepot(result.state, 30);
  }
  expect(session.game.status).toBe('lost');
}

it('4칸에서 막힐 때마다 한 칸씩 열고 8번째 칸까지 실제로 출차한다', () => {
  let session = newSession(stageOrder.indexOf(18) + 1);
  expect(session.game.activeBays).toBe(4);
  expect(session.game.minimumBays).toBe(4);
  expect(bayGeometry('compact', 4).xs).toHaveLength(7);
  expect(bayGeometry('promenade', 1).xs).toHaveLength(3);
  expect(bayGeometry('compact', 5).xs).toHaveLength(8);
  for (let bays = 4; bays <= 8; bays++) {
    expect(expandPlatform(session)).toBeUndefined();
    fillUntilStuck(session);
    expect(session.game.buses.filter((bus) => bus.bay !== null)).toHaveLength(bays);
    const saved = storeDepotRun(createEmptySave(), checkpoint(session));
    const restored = openDepot(parseBackup(exportBackup(saved)));
    expect(restored.game).toEqual(session.game);
    expect(restored.bayExpansions).toEqual(session.bayExpansions);
    const expanded = expandPlatform(restored);
    if (bays === 8) {
      expect(expanded).toBeUndefined();
      expect(session.game.buses.find((bus) => bus.bay === 7)?.route.at(-1)?.x).toBe(
        bayGeometry('compact', 5).xs[7],
      );
    } else {
      if (!expanded) throw Error('승강장을 열 수 없습니다.');
      expect(expanded.game).toMatchObject({ activeBays: bays + 1, minimumBays: 4, status: 'playing' });
      expect(expanded.bayExpansions).toHaveLength(bays - 3);
      session = expanded;
    }
  }
});

it('출차를 모두 되돌리고 저장해도 추가한 승강장을 유지하고, 재도전은 최소 칸으로 시작한다', () => {
  let session = newSession(stageOrder.indexOf(18) + 1);
  fillUntilStuck(session);
  const expanded = expandPlatform(session);
  if (!expanded) throw Error('승강장을 열 수 없습니다.');
  session = expanded;
  while (session.moves.length) {
    const undone = undoDispatch(session);
    if (!undone) throw Error('출차를 되돌릴 수 없습니다.');
    session = undone;
    const saved = storeDepotRun(createEmptySave(), checkpoint(session));
    expect(openDepot(parseBackup(exportBackup(saved)))).toEqual(session);
    expect(session.game.activeBays - session.game.minimumBays).toBe(1);
  }
  expect(session.bayExpansions).toEqual([{ afterMoves: 0, at: 0 }]);
  expect(newSession(session.game.level).game.activeBays).toBe(4);
});

it('백업에서 출차와 승강장 추가 시점의 순서를 확인한다', () => {
  const run = { ...checkpoint(newSession()), elapsed: 2, moves: [{ id: 'bus-1', at: 1 }] };
  const saved = { ...createEmptySave(), depotRun: { ...run, bayExpansions: [{ afterMoves: 0, at: 2 }] } };
  expect(saveSchema.safeParse(saved).success).toBe(false);
  const sevenBayRun = checkpoint(newSession(stageOrder.indexOf(1) + 1));
  expect(
    saveSchema.safeParse({
      ...saved,
      depotRun: { ...sevenBayRun, bayExpansions: Array(2).fill({ afterMoves: 0, at: 0 }) },
    }).success,
  ).toBe(false);
  expect(
    saveSchema.safeParse({ ...saved, depotRun: { ...run, bayExpansions: [{ afterMoves: 1, at: 1 }] } })
      .success,
  ).toBe(true);
});
