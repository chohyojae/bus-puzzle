import { arcStages } from './arcs';
import { blockStages } from './blocks';
import { districtStages } from './districts';
import { buildExpansion } from './expansion';
import { shoreStages } from './shores';
import { type CampaignDesign, campaignTypes } from './types';

const byId = new Map(
  [...blockStages, ...arcStages, ...shoreStages, ...districtStages].map((stage) => [
    `${stage.kind}-${stage.variant}`,
    stage,
  ]),
);
// The first 100 parking designs retain their original source indices and save IDs.
const originals: CampaignDesign[] = Array.from({ length: 10 }, (_, chapter) =>
  Object.keys(campaignTypes).map((kind) => {
    const stage = byId.get(`${kind}-${chapter + 1}`);
    if (!stage) throw new Error(`정류장 정의 누락: ${kind} ${chapter + 1}`);
    return stage;
  }),
).flat();

export const campaign = [...originals, ...buildExpansion(originals)];
