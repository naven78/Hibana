export type ClickSoundId =
  | 'click'
  | 'beep'
  | 'pop'
  | 'nk-creams'
  | 'typewriter'
  | 'osu'
  | 'hitmarker'
  | 'sine'
  | 'sawtooth'
  | 'square'
  | 'triangle'
  | 'pentatonic'
  | 'wholetone'
  | 'fist-fight'
  | 'rubber-keys'
  | 'fart'
  | 'chaos-burst'
  | 'reverse-suck'
  | 'ringmod-zap'
  | 'granular-shatter'
  | 'subdrop-thud'
  | 'silk-chime'
  | 'amber-pluck'
  | 'velvet-tap'
  | 'aqua-bloom'
  | 'luna-glint'
  | 'bamboo-whisper'
  | 'ceramic-kiss'
  | 'rain-glass'
  | 'satin-droplet'
  | 'starlit-ting';

export interface ClickSoundOption {
  id: ClickSoundId;
  label: string;
  monkeytypeId: string | null;
  sourceType: 'file' | 'synthetic-generated';
  variants: string[];
}

export const DEFAULT_CLICK_SOUND_ID:ClickSoundId='click';
export const CLICK_SOUND_OPTIONS:ClickSoundOption[] = ([{"id":"click","label":"Kiri"},{"id":"beep","label":"Hotaru"},{"id":"pop","label":"Mori"},{"id":"sine","label":"Sora"},{"id":"triangle","label":"Nami"},{"id":"square","label":"Hoshi"}]).map(({id,label})=>({id:id as ClickSoundId,label,variants:[id],sourceType:'synthetic-generated',monkeytypeId:null}));
export const CLICK_SOUND_OPTIONS_BY_ID=Object.fromEntries(CLICK_SOUND_OPTIONS.map(o=>[o.id,o])) as Record<ClickSoundId,ClickSoundOption>;
export function getClickSoundVariantBaseUrls(id:ClickSoundId){return ['/tones/'+(CLICK_SOUND_OPTIONS_BY_ID[id]?.id??DEFAULT_CLICK_SOUND_ID)]}
