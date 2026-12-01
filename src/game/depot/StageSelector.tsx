import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../app/icons';
import { Modal } from '../../app/Modal';
import type { SaveData } from '../../storage/save-schema';
import { CHAPTER_SIZE } from './campaign/progression';
import { DifficultyLabel, formatDifficulty } from './DifficultyLabel';
import { stops } from './stages';

const pages = Array.from({ length: Math.ceil(stops.length / CHAPTER_SIZE) }, (_, index) => ({
  start: index * CHAPTER_SIZE,
  end: Math.min((index + 1) * CHAPTER_SIZE, stops.length),
}));

interface StageSelectorProps {
  currentLevel: number;
  progress: SaveData['roundProgressById'];
  legacyUnlockedIds?: string[];
  locked: boolean;
  onSelect: (level: number) => void;
  onClose: () => void;
}

export function StageSelector({
  currentLevel,
  progress,
  legacyUnlockedIds,
  locked,
  onSelect,
  onClose,
}: StageSelectorProps) {
  const [page, setPage] = useState(() => Math.floor((currentLevel - 1) / CHAPTER_SIZE));
  const { start, end } = pages[page];
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (currentLevel > start && currentLevel <= end)
      list.current?.querySelector('[aria-current="step"]')?.scrollIntoView({ block: 'nearest' });
  }, [currentLevel, start, end]);
  return (
    <Modal title="단계 선택" onClose={onClose}>
      <div className="depot-picker">
        <div className="depot-picker-nav">
          <button
            type="button"
            aria-label="이전 구간"
            disabled={page === 0}
            onClick={() => setPage(page - 1)}
          >
            <Icon name="back" size={18} />
          </button>
          <select
            aria-label="단계 구간"
            value={page}
            onChange={(event) => setPage(Number(event.target.value))}
          >
            {pages.map((chapter, index) => (
              <option key={chapter.start} value={index}>
                {chapter.start + 1}~{chapter.end}단계
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-label="다음 구간"
            disabled={page + 1 === pages.length}
            onClick={() => setPage(page + 1)}
          >
            <Icon name="back" size={18} style={{ transform: 'rotate(180deg)' }} />
          </button>
        </div>
        <div ref={list} key={start} className="depot-picker-list">
          {stops.slice(start, end).map((stop, i) => {
            const level = start + i + 1;
            const current = level === currentLevel;
            const cleared = progress[stop.id]?.cleared;
            const unlocked =
              level === 1 ||
              current ||
              cleared ||
              legacyUnlockedIds?.includes(stop.id) ||
              progress[stops[level - 2].id]?.cleared;
            const detail = [stop.typeLabel, formatDifficulty(stop.grade), `기본 ${stop.minimumBays}칸`]
              .filter(Boolean)
              .join(' · ');
            const status = cleared ? '클리어' : current ? '현재 단계' : unlocked ? '열림' : '잠김';
            return (
              <button
                type="button"
                key={stop.id}
                className="depot-picker-stop"
                aria-current={current ? 'step' : undefined}
                aria-label={`${level}단계 ${stop.name}`}
                aria-description={[detail, status].filter(Boolean).join(' · ')}
                disabled={locked || !unlocked}
                onClick={() => onSelect(level)}
              >
                <span className="depot-picker-number">{level}단계</span>
                <span className="depot-picker-state">
                  {cleared ? (
                    <Icon name="check" size={15} />
                  ) : current ? (
                    '현재'
                  ) : (
                    !unlocked && <Icon name="lock" size={13} />
                  )}
                </span>
                <strong>{stop.name}</strong>
                <small>
                  {stop.typeLabel && `${stop.typeLabel} · `}
                  <DifficultyLabel grade={stop.grade} /> · 기본 {stop.minimumBays}칸
                </small>
              </button>
            );
          })}
        </div>
        <button type="button" className="depot-picker-close" onClick={onClose}>
          닫기
        </button>
      </div>
    </Modal>
  );
}
