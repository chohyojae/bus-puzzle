import assert from 'node:assert/strict';
import { availableParallelism } from 'node:os';
import { campaign } from '../src/game/depot/campaign';
import { type CampaignDesign, campaignTypes } from '../src/game/depot/campaign/types';
import {
  createDepot,
  dispatchBus,
  LEVEL_COUNT,
  ORIGINAL_LEVEL_COUNT,
  recommendBus,
  tickDepot,
} from '../src/game/depot/logic';
import { stops } from '../src/game/depot/stages';

function parkingSignature({ stalls }: CampaignDesign) {
  const left = Math.min(...stalls.map(([x]) => x));
  const top = Math.min(...stalls.map(([, y]) => y));
  // Moving the whole lot, reversing arrows, repainting or resizing the same
  // parked vehicles does not make a second parking layout.
  return stalls
    .map(([x, y, angle]) =>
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
  const signatures = new Map<string, string>();
  for (const design of campaign) {
    const signature = parkingSignature(design);
    assert(!signatures.has(signature), `${design.name}: ${signatures.get(signature)}와 같은 주차 배치`);
    signatures.set(signature, design.name);
  }
  assert(
    campaign.some((stage) => stage.stalls.some((stall) => stall[2] % 90 !== 0)),
    '대각선 주차 배치 누락',
  );
}

function validateStage(level: number) {
  const design = campaign[level - ORIGINAL_LEVEL_COUNT - 1];
  assert(design, `신규 캠페인 범위를 벗어난 단계 ${level}`);
  // createDepot runs the live parking geometry checks for every design.
  let game = createDepot(level);
  assert.equal(game.level, level, '다른 단계를 생성함');
  assert.equal(stops[level - 1].id, `depot-${design.kind}-${design.variant}`, '저장 ID와 단계 정의 불일치');
  assert.equal(game.buses.length, design.stalls.length, '차량 수 불일치');
  assert(game.buses.length <= 64, '저장할 수 있는 출차 기록 한도 초과');
  const capacities = new Set(game.buses.map((bus) => bus.capacity));
  assert.deepEqual(capacities, new Set([16, 24, 32, 48]), '차종 누락');
  const seats = new Map<string, number>();
  for (const [i, bus] of game.buses.entries()) {
    assert.deepEqual([bus.x, bus.y, bus.angle, bus.capacity], design.stalls[i].slice(0, 4), bus.id);
    seats.set(bus.color, (seats.get(bus.color) ?? 0) + bus.capacity);
  }
  assert.equal(seats.size, Math.min(10, 6 + Math.floor(design.variant / 2)), '난이도별 차량 색 수');
  if (design.kind === 'bands') {
    const bands = new Set(design.stalls.map((stall) => stall[4]).filter((band) => band !== undefined));
    assert(bands.size >= 2, '색 구역형에 여러 구역이 필요합니다.');
  }

  const riders = new Map<string, number>();
  for (const color of [...game.queue, ...game.passengers.map((person) => person.color)])
    riders.set(color, (riders.get(color) ?? 0) + 1);
  assert.deepEqual(riders, seats, '색별 승객 수와 좌석 수 불일치');
  assert.equal(game.passengers.length, 168, '첫 순환 인원');
  assert(game.queue.length > game.passengers.length, '대기 줄에 순환로보다 더 많은 승객이 필요합니다.');
  assert.equal(game.queueMode, 'left-first', '대기 입장 순서');
  assert.equal(game.totalPassengers, game.queue.length + game.passengers.length, '초기 승객 합계');

  let dispatched = 0;
  while (game.status === 'playing' && game.elapsed < 600) {
    const id = recommendBus(game);
    if (id) {
      const result = dispatchBus(game, id);
      assert.equal(result.reason, undefined, `힌트로 선택한 ${id} 출차 실패`);
      game = result.state;
      dispatched++;
    }
    game = tickDepot(game, 0.5);
  }
  assert.equal(
    game.status,
    'won',
    `힌트 풀이 종료 상태 ${game.status}, 출차 ${dispatched}/${game.buses.length}대, 탑승 ${game.boardedCount}/${game.totalPassengers}명`,
  );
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
  validateCatalog();
  const workers = Math.min(4, availableParallelism());
  const batches = Array.from({ length: workers }, () => [] as string[]);
  for (const [i] of campaign.entries()) batches[i % workers].push(String(ORIGINAL_LEVEL_COUNT + i + 1));
  const results = await Promise.all(
    batches.map(
      (levels) =>
        Bun.spawn([process.execPath, import.meta.path, ...levels], { stdout: 'inherit', stderr: 'inherit' })
          .exited,
    ),
  );
  if (results.some((code) => code !== 0)) process.exitCode = 1;
  else
    console.log(
      `신규 ${campaign.length}단계 전체 완주 · ${Object.keys(campaignTypes).length}개 유형 · ${workers}개 프로세스`,
    );
}
