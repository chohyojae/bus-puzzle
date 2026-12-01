import { useMemo, useState } from 'react';
import { Icon } from '../../app/icons';
import { Modal } from '../../app/Modal';
import { countDepotClears } from '../../storage/depot-history';
import type { SaveData } from '../../storage/save-schema';
import { DifficultyLabel } from './DifficultyLabel';
import { stops } from './stages';

const stageById = new Map(stops.map((stop, index) => [stop.id, { ...stop, level: index + 1 }]));
const dates = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short' });
const pageSize = 15;

function historyRows(save: SaveData) {
  const known = save.depotClearHistory ?? [];
  const counts = countDepotClears(known);
  const rows = known.map((entry) => ({
    key: entry.id,
    stageId: entry.stageId,
    date: entry.clearedAt,
    difficulty: entry.difficulty,
    detail: `기본 ${entry.startingBays}칸 · 사용 ${entry.usedBays}칸`,
    extra: `+${entry.usedBays - entry.startingBays}`,
    earlier: false,
  }));
  for (const [id, progress] of Object.entries(save.roundProgressById)) {
    if (!progress.cleared || !stageById.has(id)) continue;
    const count = progress.clearCount - (counts.get(id) ?? 0);
    if (count <= 0) continue;
    rows.push({
      key: id,
      stageId: id,
      date: progress.firstClearedAt,
      difficulty: undefined,
      detail: `이전 기록 ${count}회 · 추가 칸 미기록`,
      extra: '',
      earlier: true,
    });
  }
  return rows.sort((a, b) => Date.parse(b.date) - Date.parse(a.date) || b.key.localeCompare(a.key));
}

export function ClearHistory({
  save,
  locked,
  onRetry,
  onClose,
}: {
  save: SaveData;
  locked: boolean;
  onRetry: (level: number) => void;
  onClose: () => void;
}) {
  const [page, setPage] = useState(0);
  const rows = useMemo(() => historyRows(save), [save]);
  const pages = Math.ceil(rows.length / pageSize);
  return (
    <Modal title="클리어 기록" onClose={onClose}>
      <div className="depot-picker">
        {rows.length ? (
          <ol className="depot-history-list" key={page}>
            {rows.slice(page * pageSize, (page + 1) * pageSize).map((row) => {
              const stage = stageById.get(row.stageId);
              return (
                <li key={row.key}>
                  <div className="depot-history-entry">
                    <strong>{stage ? `${stage.level}단계 · ${stage.name}` : row.stageId}</strong>
                    <span>
                      {row.difficulty !== undefined ? (
                        <DifficultyLabel grade={row.difficulty} />
                      ) : stage?.grade !== undefined ? (
                        <>
                          현재 <DifficultyLabel grade={stage.grade} />
                        </>
                      ) : (
                        '난이도 미기록'
                      )}
                    </span>
                    <time dateTime={row.date}>
                      {row.earlier && '첫 클리어 '}
                      {dates.format(new Date(row.date))}
                    </time>
                    <span>
                      {row.detail} {row.extra && <b className="depot-history-extra">{row.extra}</b>}
                    </span>
                  </div>
                  {stage && (
                    <button
                      type="button"
                      disabled={locked}
                      aria-label={`${stage.level}단계 재도전`}
                      onClick={() => onRetry(stage.level)}
                    >
                      재도전
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
        ) : (
          <p>아직 클리어 기록이 없습니다.</p>
        )}
        {pages > 1 && (
          <div className="depot-picker-nav depot-history-pages">
            <button
              type="button"
              aria-label="이전 기록 페이지"
              disabled={!page}
              onClick={() => setPage(page - 1)}
            >
              <Icon name="back" size={18} />
            </button>
            <span>
              {page + 1} / {pages}
            </span>
            <button
              type="button"
              aria-label="다음 기록 페이지"
              disabled={page + 1 >= pages}
              onClick={() => setPage(page + 1)}
            >
              <Icon name="back" size={18} style={{ transform: 'rotate(180deg)' }} />
            </button>
          </div>
        )}
        <button type="button" className="depot-picker-close" onClick={onClose}>
          닫기
        </button>
      </div>
    </Modal>
  );
}
