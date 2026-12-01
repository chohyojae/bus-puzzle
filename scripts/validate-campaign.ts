import assert from 'node:assert/strict';
import { availableParallelism } from 'node:os';
import { campaign } from '../src/game/depot/campaign';
import { stageMinimum, stageOrder, stageScores } from '../src/game/depot/campaign/progression';
import { campaignTypes } from '../src/game/depot/campaign/types';
import {
  bayGeometry,
  createDepot,
  type DepotState,
  dispatchBus,
  getBlockers,
  LEVEL_COUNT,
  ORIGINAL_LEVEL_COUNT,
  recommendBus,
  tickDepot,
} from '../src/game/depot/logic';
import { hitsOnExit, roads } from '../src/game/depot/parking-geometry';
import { originalStops, stops } from '../src/game/depot/stages';

function parkingSignature({ buses }: DepotState) {
  const left = Math.min(...buses.map((b) => b.x));
  const top = Math.min(...buses.map((b) => b.y));
  // Moving the whole lot, reversing arrows, repainting or resizing the same
  // parked vehicles does not make a second parking layout.
  return buses
    .map(({ x, y, angle }) =>
      [(x - left).toFixed(2), (y - top).toFixed(2), (((angle % 180) + 180) % 180).toFixed(2)].join(','),
    )
    .sort()
    .join(';');
}

function validateCatalog() {
  assert.equal(campaign.length, 100, '신규 스테이지 수');
  assert.equal(LEVEL_COUNT, ORIGINAL_LEVEL_COUNT + campaign.length, '플레이 가능한 단계 수');
  assert.equal(stops.length, LEVEL_COUNT, '화면의 단계 수');
  assert.equal(new Set(stops.map((stop) => stop.id)).size, stops.length, '단계 ID 중복');
  assert.equal(new Set(stops.map((stop) => stop.name)).size, stops.length, '단계 이름 중복');
  for (const kind of Object.keys(campaignTypes)) {
    const variants = campaign.filter((design) => design.kind === kind).map((stage) => stage.variant);
    assert.deepEqual(
      variants.toSorted((a, b) => a - b),
      Array.from({ length: 10 }, (_, i) => i + 1),
      kind,
    );
  }
  assert.deepEqual(
    stageOrder.toSorted((a, b) => a - b),
    Array.from(stops.keys()),
    '정렬에서 누락되거나 중복된 정류장',
  );
  assert.equal(stageScores.length, LEVEL_COUNT, '난이도 측정값 수');
  assert.deepEqual(new Set(stageOrder.map(stageMinimum)), new Set([4, 5, 6, 7]), '캠페인의 최소 승강장 수');
  let previousScore = -Infinity;
  for (const [i, source] of stageOrder.entries()) {
    const score = stageScores[source];
    const stop = stops[i];
    assert(Number.isFinite(score) && score >= 0 && score <= 100, `${i + 1}단계 난이도 점수 범위`);
    assert(score >= previousScore, `${i + 1}단계 점수 ${score}가 이전 단계 ${previousScore}보다 낮음`);
    assert.equal(stop.score, score, `${stop.name} 표시 점수 불일치`);
    assert(
      stop.grade !== undefined && Number.isInteger(stop.grade) && stop.grade >= 1 && stop.grade <= 10,
      `${stop.name}의 등급이 1~10 범위를 벗어남`,
    );
    previousScore = score;
  }
  const signatures = new Map<string, string>();
  let diagonal = false;
  for (const [i, stop] of stops.entries()) {
    const game = createDepot(i + 1);
    const signature = parkingSignature(game);
    assert(!signatures.has(signature), `${stop.name}: ${signatures.get(signature)}와 같은 주차 배치`);
    signatures.set(signature, stop.name);
    diagonal ||= game.buses.some((bus) => bus.angle % 90 !== 0);
  }
  assert(diagonal, '대각선 주차 배치 누락');
}

// Before the first full bus leaves, every dispatched bus occupies one bay.
// With k bays a bus with k distinct predecessors cannot enter. All riders for
// colors that *can* enter must run out before even the smallest such bus fills.
function proveMinimumBays(game: DepotState) {
  const smaller = game.minimumBays - 1;
  const direct = new Map(game.buses.map((bus) => [bus.id, getBlockers(game, bus.id)]));
  const depthByColor = new Map<string, number>();
  const smallest = new Map<string, number>();
  for (const bus of game.buses) {
    const ancestors = new Set<string>();
    const pending = [...(direct.get(bus.id) ?? [])];
    while (pending.length) {
      const id = pending.pop();
      if (!id || ancestors.has(id)) continue;
      ancestors.add(id);
      pending.push(...(direct.get(id) ?? []));
    }
    assert(!ancestors.has(bus.id), `${bus.id} 출차 순환`);
    depthByColor.set(bus.color, Math.min(ancestors.size, depthByColor.get(bus.color) ?? Infinity));
    smallest.set(bus.color, Math.min(bus.capacity, smallest.get(bus.color) ?? Infinity));
  }
  const opening = new Map<string, number>();
  for (const p of game.passengers) opening.set(p.color, (opening.get(p.color) ?? 0) + 1);
  let boardable = 0;
  for (const [color, depth] of depthByColor) {
    if (depth >= smaller) continue;
    const count = opening.get(color) ?? 0;
    assert(count < (smallest.get(color) ?? 0), `${smaller}칸에서 ${color} 승객 ${count}명으로 만석 가능`);
    boardable += count;
  }
  assert(game.queue.length >= boardable, '대기열에 필요한 승객 수가 부족합니다.');
  for (const color of game.queue.slice(0, boardable))
    assert((depthByColor.get(color) ?? 0) >= smaller, `${smaller}칸에서 대기 중인 ${color} 승객도 탑승 가능`);
}

function validateStage(level: number) {
  assert(Number.isInteger(level) && level >= 1 && level <= LEVEL_COUNT, '캠페인 범위를 벗어난 단계');
  let game = createDepot(level);
  assert.equal(game.level, level, '다른 단계를 생성함');
  assert.equal(game.fleetVersion, 5, '새 게임 버전');
  const source = stageOrder[level - 1];
  assert.equal(game.minimumBays, stageMinimum(source), '스테이지에 필요한 최소 승강장 수');
  assert.equal(game.activeBays, game.minimumBays, '시작 시 열려 있는 승강장 수');
  assert.equal(bayGeometry(game.layout, game.fleetVersion).xs.length, 8, '확장 가능한 승강장 수');
  const design = campaign[source - ORIGINAL_LEVEL_COUNT];
  const expectedId = design ? `depot-${design.kind}-${design.variant}` : originalStops[source]?.id;
  assert.equal(stops[level - 1].id, expectedId, '저장 ID와 단계 정의 불일치');
  if (design) {
    const legacy = createDepot(level, 'compact', 'left-first', 4);
    assert.equal(legacy.buses.length, design.stalls.length, 'v4 차량 수 불일치');
    for (const [i, bus] of legacy.buses.entries())
      assert.deepEqual([bus.x, bus.y, bus.angle, bus.capacity], design.stalls[i].slice(0, 4), bus.id);
    const colors = new Set(legacy.buses.map((bus) => bus.color));
    assert.equal(colors.size, Math.min(10, 6 + Math.floor(design.variant / 2)), 'v4 차량 색 수');
    if (design.kind === 'bands') {
      const bands = new Set(design.stalls.map((stall) => stall[4]).filter((band) => band !== undefined));
      assert(bands.size >= 2, '색 구역형에 여러 구역이 필요합니다.');
    }
  }
  assert(game.buses.length <= 64, '저장할 수 있는 출차 기록 한도 초과');
  assert.equal(new Set(game.buses.map((b) => b.id)).size, game.buses.length, '차량 ID 중복');
  const capacities = new Set(game.buses.map((bus) => bus.capacity));
  assert.deepEqual(capacities, new Set([16, 24, 32, 48]), '차종 누락');
  const seats = new Map<string, number>();
  const road = roads[game.layout];
  for (const [i, bus] of game.buses.entries()) {
    const rad = (bus.angle * Math.PI) / 180;
    const dx = (Math.abs(Math.sin(rad)) * bus.length + Math.abs(Math.cos(rad)) * bus.width) / 2;
    const dy = (Math.abs(Math.cos(rad)) * bus.length + Math.abs(Math.sin(rad)) * bus.width) / 2;
    assert(
      bus.x - dx >= road.left &&
        bus.x + dx <= road.right &&
        bus.y - dy >= road.top &&
        bus.y + dy <= road.bottom,
      `${bus.id} 주차장 경계 이탈`,
    );
    for (const other of game.buses.slice(i + 1))
      assert(!hitsOnExit(bus, other, other, 1e-7), `${bus.id}·${other.id} 차체 겹침`);
    seats.set(bus.color, (seats.get(bus.color) ?? 0) + bus.capacity);
  }
  assert(seats.size >= 5 && seats.size <= 10, '현행 차량 색 수');
  if (level === 1) assert.equal(seats.size, 5, '첫 단계는 다섯 색으로 시작합니다.');
  const riders = new Map<string, number>();
  for (const color of [...game.queue, ...game.passengers.map((person) => person.color)])
    riders.set(color, (riders.get(color) ?? 0) + 1);
  assert.deepEqual(riders, seats, '색별 승객 수와 좌석 수 불일치');
  assert.equal(game.passengers.length, 168, '첫 순환 인원');
  assert(game.queue.length > game.passengers.length, '대기 줄에 순환로보다 더 많은 승객이 필요합니다.');
  assert.equal(game.queueMode, 'left-first', '대기 입장 순서');
  assert.equal(game.totalPassengers, game.queue.length + game.passengers.length, '초기 승객 합계');

  proveMinimumBays(game);
  let maxOccupied = 0;
  let dispatched = 0;
  while (game.status === 'playing' && game.elapsed < 600) {
    const id = recommendBus(game);
    if (id) {
      const result = dispatchBus(game, id);
      assert.equal(result.reason, undefined, `힌트로 선택한 ${id} 출차 실패`);
      game = result.state;
      dispatched++;
      maxOccupied = Math.max(maxOccupied, game.buses.filter((b) => b.bay !== null).length);
    }
    game = tickDepot(game, 0.5);
  }
  assert.equal(
    game.status,
    'won',
    `힌트 풀이 종료 상태 ${game.status}, 출차 ${dispatched}/${game.buses.length}대, 탑승 ${game.boardedCount}/${game.totalPassengers}명`,
  );
  assert.equal(maxOccupied, game.minimumBays, '실제 풀이의 최대 승강장 사용 수');
  assert.equal(game.activeBays, game.minimumBays, '기본 승강장으로 완주');
  assert.equal(dispatched, game.buses.length, '모든 차량이 출차해야 합니다.');
  assert(
    game.buses.every((bus) => bus.phase === 'gone' && bus.boarded === bus.capacity),
    '만석 출발 누락',
  );
  assert.equal(game.boardedCount, game.totalPassengers, '미탑승 승객');
  assert.equal(
    game.queue.length + game.passengers.length + game.entering.length,
    0,
    '대기·순환·합류 승객 잔류',
  );
}

const args = Bun.argv.slice(2);
if (args.length > 0) {
  // Each worker continues past a bad stage so the author sees every failing level.
  for (const arg of args) {
    const level = Number(arg);
    try {
      validateStage(level);
    } catch (error) {
      console.error(`${level}단계 · ${stops[level - 1]?.name ?? '알 수 없는 단계'}:`, error);
      process.exitCode = 1;
    }
  }
} else {
  const workers = Math.min(4, availableParallelism());
  const batches = Array.from({ length: workers }, () => [] as string[]);
  for (const i of stops.keys()) batches[i % workers].push(String(i + 1));
  const results = await Promise.all(
    batches.map(
      (levels) =>
        Bun.spawn([process.execPath, import.meta.path, ...levels], { stdout: 'inherit', stderr: 'inherit' })
          .exited,
    ),
  );
  if (results.some((code) => code !== 0)) process.exitCode = 1;
  else {
    validateCatalog();
    console.log(
      `v5 ${LEVEL_COUNT}단계 모두 기본 4~7칸으로 완주 · 한 칸 적은 풀이 불가 · ${Object.keys(campaignTypes).length}개 유형`,
    );
  }
}
