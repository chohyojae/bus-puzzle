import { arcStages } from './arcs';
import { blockStages } from './blocks';
import { districtStages } from './districts';
import { shoreStages } from './shores';
import { type CampaignDesign, campaignTypes } from './types';

const byId = new Map(
  [...blockStages, ...arcStages, ...shoreStages, ...districtStages].map((stage) => [
    `${stage.kind}-${stage.variant}`,
    stage,
  ]),
);
// Each chapter visits every type once. Save IDs are independent of display names.
export const campaign: CampaignDesign[] = Array.from({ length: 10 }, (_, chapter) =>
  Object.keys(campaignTypes).map((kind) => {
    const stage = byId.get(`${kind}-${chapter + 1}`);
    if (!stage) throw new Error(`정류장 정의 누락: ${kind} ${chapter + 1}`);
    return stage;
  }),
).flat();
