import { useState } from 'react';
import { Icon } from '../../app/icons';
import { Modal } from '../../app/Modal';
import type { SaveData } from '../../storage/save-schema';
import { campaignTypes } from './campaign/types';
import { originalStops, stops } from './stages';

const chapterSize = Object.keys(campaignTypes).length;
const chapters: { start: number; end: number; name: string }[] = [
  { start: 0, end: originalStops.length, name: '첫 정류장' },
];
for (let start = originalStops.length; start < stops.length; start += chapterSize) {
  chapters.push({ start, end: Math.min(start + chapterSize, stops.length), name: `${chapters.length}장` });
}

interface StageSelectorProps {
  currentLevel: number;
  progress: SaveData['roundProgressById'];
  locked: boolean;
  onSelect: (level: number) => void;
  onClose: () => void;
}

export function StageSelector({ currentLevel, progress, locked, onSelect, onClose }: StageSelectorProps) {
  const [page, setPage] = useState(() => chapters.findIndex(({ end }) => currentLevel <= end));
  const { start, end } = chapters[page];
  return (
    <Modal title="단계 선택" onClose={onClose}>
      <div className="depot-picker">
        <div className="depot-picker-nav">
          <button type="button" aria-label="이전 장" disabled={page === 0} onClick={() => setPage(page - 1)}>
            <Icon name="back" size={18} />
          </button>
          <select aria-label="장 선택" value={page} onChange={(event) => setPage(Number(event.target.value))}>
            {chapters.map((chapter, index) => (
              <option key={chapter.start} value={index}>
                {chapter.name} · {chapter.start + 1}~{chapter.end}단계
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-label="다음 장"
            disabled={page + 1 === chapters.length}
            onClick={() => setPage(page + 1)}
          >
            <Icon name="back" size={18} style={{ transform: 'rotate(180deg)' }} />
          </button>
        </div>
        <div key={start} className={`depot-picker-list${page === 0 ? ' intro' : ''}`}>
          {stops.slice(start, end).map((stop, i) => {
            const level = start + i + 1;
            const current = level === currentLevel;
            const cleared = progress[stop.id]?.cleared;
            const unlocked = level === 1 || current || cleared || progress[stops[level - 2].id]?.cleared;
            const status = cleared ? '클리어' : current ? '현재 단계' : unlocked ? '열림' : '잠김';
            return (
              <button
                type="button"
                key={stop.id}
                className="depot-picker-stop"
                aria-current={current ? 'step' : undefined}
                aria-label={`${level}단계 ${stop.name}`}
                aria-description={[stop.typeLabel, status].filter(Boolean).join(' · ')}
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
                {stop.typeLabel && <small>{stop.typeLabel}</small>}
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
