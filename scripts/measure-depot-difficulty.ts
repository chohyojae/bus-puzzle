import assert from 'node:assert/strict';
import {
  activeQueueSide,
  canAdvance,
  createDepot,
  type DepotBus,
  type DepotColor,
  type DepotState,
  dispatchBus,
  getBlockers,
  isBlindBus,
  LEVEL_COUNT,
  queuePoses,
  recommendBus,
  tickDepot,
} from '../src/game/depot/logic';
import { stops } from '../src/game/depot/stages';

const stepSeconds = 0.5;
const seeds = 32;
const policies = [
  { name: 'color-wait', planning: false, fast: false },
  { name: 'plan-wait', planning: true, fast: false },
  { name: 'color-fast', planning: false, fast: true },
  { name: 'plan-fast', planning: true, fast: true },
] as const;
type Policy = (typeof policies)[number];
type Trial = { status: 'won' | 'lost'; S: number; P: number };

function occupiedBays(game: DepotState) {
  return game.buses.filter((bus) => bus.bay !== null).length;
}

// A moving belt can turn indefinitely with no arrivals, departures or admissions.
function settle(game: DepotState, maxSteps = 1200): DepotState | undefined {
  for (let steps = 0; game.status === 'playing' && canAdvance(game); steps++) {
    if (steps >= maxSteps) return;
    game = tickDepot(game, stepSeconds);
  }
  return game;
}

function dispatch(game: DepotState, id: string) {
  const result = dispatchBus(game, id);
  assert(!result.reason, `${game.level}단계 ${id} 출차 실패 (${result.reason})`);
  return result.state;
}

function openingChoices(initial: DepotState) {
  const counts = { full: 0, partial: 0, zero: 0, unknown: 0 };
  for (const [index, bus] of initial.buses.entries()) {
    if (getBlockers(initial, bus.id).length) continue;
    const settled = settle(dispatch(initial, bus.id));
    if (!settled) counts.unknown++;
    else {
      const { boarded, capacity } = settled.buses[index];
      if (boarded === capacity) counts.full++;
      else if (boarded === 0) counts.zero++;
      else counts.partial++;
    }
  }
  return counts;
}

// Restrict dispatches to k occupied bays, preserving the actual bay geometry and timing.
// The first successful hint run is an observed upper bound on the optimum.
function hintBays(initial: DepotState) {
  const bays = initial.activeBays;
  for (let k = 1; k <= bays; k++) {
    let game = initial;
    while (game.status === 'playing' && game.elapsed < 600) {
      const id = occupiedBays(game) < k ? recommendBus(game) : undefined;
      if (id) game = dispatch(game, id);
      else if (!canAdvance(game)) break;
      game = tickDepot(game, stepSeconds);
    }
    if (game.status === 'won') return k;
  }
  return null;
}

function tieBreaker(seed: number) {
  let word = Math.imul(seed, 0x9e3779b1) >>> 0;
  return (count: number) => {
    if (count === 1) return 0;
    word ^= word << 13;
    word ^= word >>> 17;
    word ^= word << 5;
    return Math.floor(((word >>> 0) / 2 ** 32) * count);
  };
}

function addCount<K>(counts: Map<K, number>, key: K, count: number) {
  counts.set(key, (counts.get(key) ?? 0) + count);
}

function visibleHead(game: DepotState) {
  const counts = new Map<DepotColor, number>();
  const headId = game.totalPassengers - game.queue.length;
  const side = activeQueueSide(game);
  let length = 0;
  for (const person of queuePoses(game)) {
    if (length === 16 || person.id !== headId + length || person.side !== side) break;
    if (person.x < 0 || person.x > 400 || person.y < 0 || person.y > 760) break;
    addCount(counts, person.color, 1);
    length++;
  }
  return counts;
}

function compareRanks(a: number[], b: number[]) {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return b[i] - a[i];
  }
  return 0;
}

function bestChoices(game: DepotState, planning: boolean) {
  const surplus = new Map<DepotColor, number>();
  for (const bus of game.buses) {
    if (bus.bay !== null) addCount(surplus, bus.color, bus.boarded - bus.capacity);
  }
  // Each walking passenger already covers one reserved seat of the same color.
  // Each free rider can fill one of the remaining seats.
  for (const person of game.passengers) addCount(surplus, person.color, 1);
  const visible = planning ? visibleHead(game) : new Map<DepotColor, number>();
  const withQueue = (color: DepotColor) => (surplus.get(color) ?? 0) + (visible.get(color) ?? 0);
  const parked = game.buses
    .filter((bus) => bus.phase === 'parked')
    .map((bus) => ({ bus, blockers: getBlockers(game, bus.id) }));
  function rank(bus: DepotBus) {
    const now = surplus.get(bus.color) ?? 0;
    if (!planning) return [Number(now > 0)];
    const fill = (riders: number) => Math.min(1, Math.max(0, riders) / bus.capacity);
    const unlocked = parked.filter(
      (other) =>
        other.blockers.length === 1 &&
        other.blockers[0] === bus.id &&
        !isBlindBus(game, other.bus) &&
        withQueue(other.bus.color) > 0,
    ).length;
    return [fill(now), fill(withQueue(bus.color)), unlocked];
  }
  const candidates = parked
    .filter(({ blockers }) => !blockers.length)
    .map(({ bus }) => ({ index: game.buses.indexOf(bus), rank: rank(bus) }))
    .sort((a, b) => compareRanks(a.rank, b.rank));
  return candidates.filter(({ rank }) => compareRanks(rank, candidates[0].rank) === 0);
}

interface Sample {
  index: number;
  policy: Policy;
  choose: ReturnType<typeof tieBreaker>;
}

// Explore each distinct sequence of decisions once. Seeds carry their own random state,
// and results are later added in seed order so both choices and rounding stay reproducible.
function runPolicies(initial: DepotState) {
  const results = Array<Trial | undefined>(policies.length * seeds).fill(undefined);
  const samples = policies.flatMap((policy, p) =>
    Array.from({ length: seeds }, (_, i) => ({
      index: p * seeds + i,
      policy,
      choose: tieBreaker(i + 1),
    })),
  );
  const bays = initial.activeBays;
  function follow(game: DepotState, group: Sample[], missingSeats: number, occupancy: number[]) {
    while (game.status === 'playing') {
      if (game.elapsed > 3000) return;
      if (occupiedBays(game) < bays) {
        const choicesByPolicy = new Map<boolean, ReturnType<typeof bestChoices>>();
        const branches = new Map<number, Sample[]>();
        for (const sample of group) {
          const { planning } = sample.policy;
          let choices = choicesByPolicy.get(planning);
          if (!choices) {
            choices = bestChoices(game, planning);
            choicesByPolicy.set(planning, choices);
          }
          if (!choices.length) break;
          const { index } = choices[sample.choose(choices.length)];
          const branch = branches.get(index);
          if (branch) branch.push(sample);
          else branches.set(index, [sample]);
        }
        if (branches.size) {
          for (const [index, branch] of branches) {
            const dispatched = dispatch(game, game.buses[index].id);
            // A dispatched vehicle is driving, so the first tick is always part of settling.
            const firstTick = tickDepot(dispatched, stepSeconds);
            const settled = settle(firstTick, 1199);
            if (!settled) continue;
            const { boarded, capacity } = settled.buses[index];
            const missing = missingSeats + (1 - boarded / capacity);
            const loads = [...occupancy, occupiedBays(settled) / bays];
            if (firstTick === settled) {
              follow(settled, branch, missing, loads);
            } else {
              const waiting = branch.filter((sample) => !sample.policy.fast);
              const fast = branch.filter((sample) => sample.policy.fast);
              if (waiting.length) follow(settled, waiting, missing, loads);
              if (fast.length) follow(firstTick, fast, missing, loads);
            }
          }
          return;
        }
      }
      if (!canAdvance(game)) return;
      game = tickDepot(game, stepSeconds);
    }
    if (!occupancy.length) return;
    const sorted = occupancy.toSorted((a, b) => a - b);
    const P = sorted[Math.ceil(0.9 * sorted.length) - 1];
    const trial = { status: game.status, S: missingSeats / occupancy.length, P };
    for (const sample of group) results[sample.index] = trial;
  }
  const stable = settle(initial);
  if (stable === initial) follow(initial, samples, 0, []);
  else {
    if (stable && stable.elapsed <= 3000)
      follow(
        stable,
        samples.filter((s) => !s.policy.fast),
        0,
        [],
      );
    follow(
      initial,
      samples.filter((s) => s.policy.fast),
      0,
      [],
    );
  }
  return policies.map((policy, i) => summarize(policy, results.slice(i * seeds, (i + 1) * seeds)));
}

function summarize(policy: Policy, trials: (Trial | undefined)[]) {
  let won = 0;
  let lost = 0;
  let unknown = 0;
  let missingSeats = 0;
  let occupancy = 0;
  for (const trial of trials) {
    if (!trial) {
      unknown++;
      continue;
    }
    if (trial.status === 'won') won++;
    else lost++;
    missingSeats += trial.S;
    occupancy += trial.P;
  }
  return {
    policy: policy.name,
    won,
    lost,
    unknown,
    R: unknown ? null : lost / seeds,
    S: unknown ? null : missingSeats / seeds,
    P: unknown ? null : occupancy / seeds,
  };
}

export function measureDepotDifficulty(level: number, baysOnly = false) {
  const initial = createDepot(level);
  const seatsByColor = new Map<DepotColor, number>();
  const ridersByColor = new Map<DepotColor, number>();
  const capacities = new Map<number, number>();
  for (const bus of initial.buses) {
    addCount(capacities, bus.capacity, 1);
    addCount(seatsByColor, bus.color, bus.capacity);
  }
  for (const color of initial.queue) addCount(ridersByColor, color, 1);
  for (const person of initial.passengers) addCount(ridersByColor, person.color, 1);
  assert.deepEqual(seatsByColor, ridersByColor, `${level}단계의 색별 승객 수와 정원이 다릅니다.`);
  const stage = {
    modelVersion: 2,
    minimumBays: initial.minimumBays,
    fleetVersion: initial.fleetVersion,
    level,
    stageId: stops[level - 1].id,
    vehicles: initial.buses.length,
    passengers: initial.totalPassengers,
    capacityCounts: Object.fromEntries(capacities),
    seatsByColor: Object.fromEntries(seatsByColor),
    ridersByColor: Object.fromEntries(ridersByColor),
    opening: openingChoices(initial),
    hintBays: hintBays(initial),
  };
  if (baysOnly) return stage;
  const trials = runPolicies(initial);
  const average = (key: 'R' | 'S' | 'P') => {
    let sum = 0;
    for (const policy of trials) {
      const value = policy[key];
      if (value === null) return null;
      sum += value;
    }
    return sum / trials.length;
  };
  const R = average('R');
  const S = average('S');
  const P = average('P');
  const solved = stage.hintBays !== null || trials.some((trial) => trial.won > 0);
  const rawScore =
    !solved || stage.opening.unknown || R === null || S === null || P === null
      ? null
      : 100 * (0.5 * R + 0.3 * P + 0.2 * S);
  return {
    ...stage,
    policies: trials,
    R,
    S,
    P,
    rawScore,
    score: rawScore === null ? null : Math.round(rawScore),
  };
}

if (import.meta.main) {
  const args = Bun.argv.slice(2);
  const baysOnly = args.includes('--bays-only');
  const requested = args.filter((arg) => arg !== '--bays-only');
  const levels =
    requested.length === 1 && requested[0] === '--all'
      ? Array.from({ length: LEVEL_COUNT }, (_, i) => i + 1)
      : requested.map((arg) => (/^[1-9]\d*$/.test(arg) ? Number(arg) : NaN));
  if (!levels.length || levels.some((level) => !Number.isSafeInteger(level) || level > LEVEL_COUNT)) {
    console.error(
      `사용법: bun scripts/measure-depot-difficulty.ts <1~${LEVEL_COUNT} 단계 번호... | --all> [--bays-only]`,
    );
    process.exit(1);
  }
  for (const level of new Set(levels)) console.log(JSON.stringify(measureDepotDifficulty(level, baysOnly)));
}
