// Angles use the depot convention: up is 0°, right is 90°.
export type Stall = readonly [
  x: number,
  y: number,
  heading: number,
  capacity: 16 | 24 | 32 | 48,
  colorBand?: number,
];

export const campaignTypes = {
  pinwheel: '바람개비',
  wedge: '쐐기',
  comb: '빗살',
  branch: '갈림길',
  fan: '부채꼴',
  twin: '쌍둥이 부두',
  ring: '고리',
  islands: '군도',
  bands: '색 구역',
  satellite: '중앙광장',
} as const;
export type CampaignKind = keyof typeof campaignTypes;

export interface CampaignDesign {
  name: string;
  kind: CampaignKind;
  variant: number;
  stalls: Stall[];
}
