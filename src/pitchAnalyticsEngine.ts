// Motor de visión por computador y análisis táctico en vivo (Pitch Replay + 3 Zonas)
// Funciona 100% en el navegador sobre cualquier vídeo cargado (Veo, cámara alta, partido real o vídeo demo)

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HsvColor {
  h: number; // 0..360
  s: number; // 0..1
  v: number; // 0..1
}

export interface TeamColorPreset {
  id: string;
  name: string;
  pluralLabel: string;
  hex: string;
  rgb: RgbColor;
  textHex: string;
}

export const TEAM_COLOR_PRESETS: TeamColorPreset[] = [
  { id: 'rojo', name: 'Rojo', pluralLabel: 'Rojos', hex: '#e11d48', rgb: { r: 220, g: 38, b: 56 }, textHex: '#ffffff' },
  { id: 'blanco', name: 'Blanco', pluralLabel: 'Blancos', hex: '#f8fafc', rgb: { r: 240, g: 242, b: 245 }, textHex: '#0f172a' },
  { id: 'azul', name: 'Azul', pluralLabel: 'Azules', hex: '#2563eb', rgb: { r: 37, g: 99, b: 235 }, textHex: '#ffffff' },
  { id: 'celeste', name: 'Celeste', pluralLabel: 'Celestes', hex: '#38bdf8', rgb: { r: 56, g: 189, b: 248 }, textHex: '#0f172a' },
  { id: 'amarillo', name: 'Amarillo', pluralLabel: 'Amarillos', hex: '#facc15', rgb: { r: 245, g: 204, b: 24 }, textHex: '#0f172a' },
  { id: 'verde', name: 'Verde', pluralLabel: 'Verdes', hex: '#16a34a', rgb: { r: 22, g: 163, b: 74 }, textHex: '#ffffff' },
  { id: 'negro', name: 'Negro', pluralLabel: 'Negros', hex: '#1e293b', rgb: { r: 28, g: 32, b: 38 }, textHex: '#ffffff' },
  { id: 'naranja', name: 'Naranja', pluralLabel: 'Naranjas', hex: '#f97316', rgb: { r: 245, g: 115, b: 22 }, textHex: '#ffffff' },
  { id: 'morado', name: 'Morado', pluralLabel: 'Morados', hex: '#9333ea', rgb: { r: 147, g: 51, b: 234 }, textHex: '#ffffff' },
  { id: 'granate', name: 'Granate', pluralLabel: 'Granates', hex: '#881337', rgb: { r: 136, g: 19, b: 55 }, textHex: '#ffffff' },
  { id: 'rosa', name: 'Rosa', pluralLabel: 'Rosas', hex: '#ec4899', rgb: { r: 236, g: 72, b: 153 }, textHex: '#ffffff' },
];

export type AttackDirection = 'left_to_right' | 'right_to_left';
export type PitchZoneIndex = 1 | 2 | 3; // 1 = Defensiva, 2 = Media, 3 = Ofensiva (de nuestro equipo)

export interface TeamKitConfig {
  ourTeamName: string;
  rivalTeamName: string;
  ourColorId: string;
  ourColorName: string;
  ourColorPlural: string;
  ourColorHex: string;
  ourSampledRgb?: RgbColor;
  rivalColorId: string;
  rivalColorName: string;
  rivalColorPlural: string;
  rivalColorHex: string;
  rivalSampledRgb?: RgbColor;
  attackDirection: AttackDirection;
  confirmed: boolean;
}

export type PlayerRole = 'our' | 'rival' | 'goalkeeper' | 'referee';

export interface DetectedPlayer {
  id: number;
  role: PlayerRole;
  videoX: number; // 0..1 (pies)
  videoY: number; // 0..1 (pies)
  videoW: number; // 0..1
  videoH: number; // 0..1
  pitchX: number; // 0..1
  pitchY: number; // 0..1
  confidence: number;
}

export interface DetectedBall {
  videoX: number; // 0..1
  videoY: number; // 0..1
  pitchX: number; // 0..1
  pitchY: number; // 0..1
  speed: number;
  visible: boolean;
}

export type BallStateType =
  | 'before_kickoff'
  | 'our_possession'
  | 'rival_possession'
  | 'divided'
  | 'pause';

export interface CameraFovPolygon {
  topLeftX: number;
  topRightX: number;
  bottomLeftX: number;
  bottomRightX: number;
}

export interface DisputeEvent {
  id: string;
  timestamp: number;
  ourPlayerNum: number;
  rivalPlayerNum: number;
  winner: 'our' | 'rival' | 'none';
  winnerPlayerNum?: number;
  pitchX: number;
  pitchY: number;
}

export interface ZoneTurnoverEvent {
  id: string;
  timestamp: number;
  type: 'loss' | 'recovery'; // desde la perspectiva de NUESTRO equipo
  playerNum: number;
  pitchX: number;
  pitchY: number;
  manual?: boolean;
}

export interface PassEvent {
  id: string;
  timestamp: number;
  team: 'our' | 'rival';
  fromPlayerNum: number;
  toPlayerNum: number;
  pitchX: number;
  pitchY: number;
}

export interface BallStateSegment {
  startTime: number;
  endTime: number;
  state: BallStateType;
}

export interface PitchFrameSnapshot {
  time: number;
  players: DetectedPlayer[];
  ball: DetectedBall;
  cameraFov: CameraFovPolygon;
  ballState: BallStateType;
  ballCarrierRole: 'our' | 'rival' | null;
  ballCarrierId: number | null;
  ourPossessionSec: number;
  rivalPossessionSec: number;
  pauseSec: number;
  dividedSec: number;
  ourPasses: number;
  rivalPasses: number;
  ourDuelsWon: number;
  rivalDuelsWon: number;
  ourRecoveries: number;
  rivalRecoveries: number;
  ourLosses: number;
  rivalLosses: number;
}

export interface ZoneMetricSummary {
  zone: PitchZoneIndex;
  name: string;
  shortName: string;
  losses: number;
  recoveries: number;
  lossesPct: number;
  recoveriesPct: number;
}

export interface InstantAnalysisView {
  time: number;
  hasData: boolean;
  snapshot: PitchFrameSnapshot | null;
  ourPossessionPct: number;
  rivalPossessionPct: number;
  ourPossessionSec: number;
  rivalPossessionSec: number;
  pauseSec: number;
  dividedSec: number;
  analyzedSpanSec: number;
  ourPasses: number;
  rivalPasses: number;
  ourDuelsWon: number;
  rivalDuelsWon: number;
  ourRecoveries: number;
  rivalRecoveries: number;
  ourLosses: number;
  rivalLosses: number;
  ballState: BallStateType;
  recentDisputes: DisputeEvent[];
  turnoversUpToTime: (ZoneTurnoverEvent & { zone: PitchZoneIndex })[];
  zones: [ZoneMetricSummary, ZoneMetricSummary, ZoneMetricSummary];
  mostLossesZone: ZoneMetricSummary | null;
  mostRecoveriesZone: ZoneMetricSummary | null;
  stateSegments: BallStateSegment[];
}

export function hexToRgb(hex: string): RgbColor {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return { r: 220, g: 38, b: 56 };
  const n = parseInt(clean, 16);
  if (Number.isNaN(n)) return { r: 220, g: 38, b: 56 };
  return {
    r: (n >> 16) & 255,
    g: (n >> 8) & 255,
    b: n & 255,
  };
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((x) => x.toString(16).padStart(2, '0'))
      .join('')
  );
}

export function rgbToHsv({ r, g, b }: RgbColor): HsvColor {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d > 1e-5) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max > 1e-5 ? d / max : 0;
  return { h, s, v: max };
}

export function hueDistance(h1: number, h2: number): number {
  const diff = Math.abs(h1 - h2);
  return Math.min(diff, 360 - diff);
}

/**
 * Calcula la zona del campo (1 = Defensiva, 2 = Media, 3 = Ofensiva)
 * según la coordenada normalizada pitchX (0..1) y el sentido de ataque de nuestro equipo.
 */
export function getZoneFromPitchX(
  pitchX: number,
  attackDirection: AttackDirection
): PitchZoneIndex {
  const clamped = Math.max(0, Math.min(1, pitchX));
  const effectiveX = attackDirection === 'left_to_right' ? clamped : 1 - clamped;
  if (effectiveX < 1 / 3) return 1;
  if (effectiveX < 2 / 3) return 2;
  return 3;
}

export function getZoneLabel(zone: PitchZoneIndex): { name: string; shortName: string } {
  if (zone === 1) return { name: 'Zona 1 · Defensiva', shortName: 'Defensiva' };
  if (zone === 2) return { name: 'Zona 2 · Medio Campo', shortName: 'Media' };
  return { name: 'Zona 3 · Ofensiva', shortName: 'Ofensiva' };
}

/**
 * Encuentra el preset de color más cercano a un RGB capturado con cuentagotas
 */
export function findClosestPreset(rgb: RgbColor): TeamColorPreset {
  const hsv = rgbToHsv(rgb);
  // Casos acromáticos claros/oscuros
  if (hsv.s < 0.22 && hsv.v > 0.68) {
    return TEAM_COLOR_PRESETS.find((p) => p.id === 'blanco')!;
  }
  if (hsv.v < 0.24 && hsv.s < 0.4) {
    return TEAM_COLOR_PRESETS.find((p) => p.id === 'negro')!;
  }

  let best = TEAM_COLOR_PRESETS[0];
  let bestScore = Infinity;
  for (const preset of TEAM_COLOR_PRESETS) {
    const pHsv = rgbToHsv(preset.rgb);
    const hDist = hueDistance(hsv.h, pHsv.h) / 180; // 0..1
    const sDist = Math.abs(hsv.s - pHsv.s);
    const vDist = Math.abs(hsv.v - pHsv.v);
    const score =
      preset.id === 'blanco' || preset.id === 'negro'
        ? sDist * 1.8 + vDist * 1.6
        : hDist * 2.4 + sDist * 0.7 + vDist * 0.6;
    if (score < bestScore) {
      bestScore = score;
      best = preset;
    }
  }
  return best;
}

/**
 * Toma una muestra del color real de la camiseta donde el usuario hace clic sobre el vídeo,
 * ignorando píxeles de césped alrededor del punto seleccionado.
 */
export function sampleJerseyColorFromVideo(
  videoEl: HTMLVideoElement,
  normX: number,
  normY: number
): RgbColor | null {
  if (!videoEl || videoEl.readyState < 2) return null;
  const w = 320;
  const h = 180;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  try {
    ctx.drawImage(videoEl, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    const cx = Math.max(3, Math.min(w - 4, Math.round(normX * w)));
    const cy = Math.max(3, Math.min(h - 4, Math.round(normY * h)));

    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let count = 0;

    let fallbackR = 0;
    let fallbackG = 0;
    let fallbackB = 0;
    let fallbackCount = 0;

    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        const idx = ((cy + dy) * w + (cx + dx)) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        fallbackR += r;
        fallbackG += g;
        fallbackB += b;
        fallbackCount++;

        // Excluir píxeles predominantemente verdes (césped) salvo que toda la muestra sea verde
        const isLikelyGrass = g > r + 14 && g > b + 14 && g > 65 && g < 190;
        if (!isLikelyGrass) {
          sumR += r;
          sumG += g;
          sumB += b;
          count++;
        }
      }
    }

    if (count >= 4) {
      return {
        r: Math.round(sumR / count),
        g: Math.round(sumG / count),
        b: Math.round(sumB / count),
      };
    }
    if (fallbackCount > 0) {
      return {
        r: Math.round(fallbackR / fallbackCount),
        g: Math.round(fallbackG / fallbackCount),
        b: Math.round(fallbackB / fallbackCount),
      };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Calcula una distancia perceptual entre un color de píxel/camiseta y un color objetivo de equipo.
 * Devuelve un valor en [0, 1.5] donde < 0.36 es coincidencia fuerte.
 */
function computeKitColorDistance(
  pixelRgb: RgbColor,
  pixelHsv: HsvColor,
  targetRgb: RgbColor,
  targetHsv: HsvColor,
  targetColorId: string,
  hasExactSample: boolean
): number {
  const isTargetWhite = targetColorId === 'blanco' || (targetHsv.s < 0.16 && targetHsv.v > 0.72);
  const isTargetBlack = targetColorId === 'negro' || (targetHsv.v < 0.24 && targetHsv.s < 0.35);

  if (isTargetWhite) {
    // Camiseta blanca: alta luminosidad y baja saturación (bajo nubes o sombra puede ser gris claro v>0.58)
    const satPenalty = Math.max(0, pixelHsv.s - 0.22) * 1.9;
    const valPenalty = Math.max(0, 0.72 - pixelHsv.v) * 1.8;
    return satPenalty + valPenalty;
  }

  if (isTargetBlack) {
    const valPenalty = Math.max(0, pixelHsv.v - 0.32) * 2.1;
    const satPenalty = Math.max(0, pixelHsv.s - 0.45) * 0.8;
    return valPenalty + satPenalty;
  }

  // Colores cromáticos (rojo, azul, amarillo, celeste, verde, naranja, morado, etc.)
  const hDiff = hueDistance(pixelHsv.h, targetHsv.h) / 180; // 0..1
  const sDiff = Math.abs(pixelHsv.s - targetHsv.s);
  const vDiff = Math.abs(pixelHsv.v - targetHsv.v);

  // Si el píxel es casi gris/blanco/negro, penalizar fuerte para no confundirlo con color cromático
  const lowSatPenalty = pixelHsv.s < 0.2 ? (0.2 - pixelHsv.s) * 2.6 : 0;

  if (hasExactSample) {
    const dr = (pixelRgb.r - targetRgb.r) / 255;
    const dg = (pixelRgb.g - targetRgb.g) / 255;
    const db = (pixelRgb.b - targetRgb.b) / 255;
    const rgbDist = Math.sqrt(dr * dr * 0.35 + dg * dg * 0.4 + db * db * 0.25);
    return hDiff * 1.45 + rgbDist * 0.85 + sDiff * 0.25 + vDiff * 0.25 + lowSatPenalty;
  }

  return hDiff * 1.85 + sDiff * 0.35 + vDiff * 0.3 + lowSatPenalty;
}

interface InternalTrack {
  id: number;
  role: PlayerRole;
  videoX: number;
  videoY: number;
  videoW: number;
  videoH: number;
  pitchX: number;
  pitchY: number;
  vx: number;
  vy: number;
  lastSeenTime: number;
  hits: number;
}

interface RawBlob {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  cx: number;
  cy: number;
  pixelCount: number;
  avgR: number;
  avgG: number;
  avgB: number;
  torsoR: number;
  torsoG: number;
  torsoB: number;
  ourPixelRatio: number;
  rivalPixelRatio: number;
  gkPixelRatio: number;
  darkPixelRatio: number;
  brightPixelRatio: number;
}

const PROC_W = 240;
const PROC_H = 135;
const GRID_STEP = 2; // 120 x 68 grid de análisis rápido
const GW = Math.floor(PROC_W / GRID_STEP);
const GH = Math.floor(PROC_H / GRID_STEP);

const OUTFIELD_NUMBERS_OUR = [6, 8, 10, 7, 11, 9, 4, 5, 2, 3, 14, 17, 18, 29, 15, 16];
const OUTFIELD_NUMBERS_RIVAL = [10, 16, 2, 18, 8, 6, 9, 7, 11, 4, 5, 3, 14, 15, 20, 22];

export class PitchAnalyticsEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private prevLuma: Float32Array | null = null;
  private kitConfig: TeamKitConfig;

  private tracks: InternalTrack[] = [];
  private nextOurSlot = 0;
  private nextRivalSlot = 0;
  private nextGkSlot = 0;

  private ballStatePos = { videoX: 0.5, videoY: 0.55, pitchX: 0.5, pitchY: 0.5, vx: 0, vy: 0, visible: false };
  private cameraCenterX = 0.5;
  private cameraSpanX = 0.52;

  // Acumuladores tácticos
  private lastSampleTime = -1;
  private ourPossessionSec = 0;
  private rivalPossessionSec = 0;
  private pauseSec = 0;
  private dividedSec = 0;
  private ourPasses = 0;
  private rivalPasses = 0;
  private ourDuelsWon = 0;
  private rivalDuelsWon = 0;
  private ourRecoveries = 0;
  private rivalRecoveries = 0;
  private ourLosses = 0;
  private rivalLosses = 0;

  // Máquina de estados de posesión / disputas / pases / pérdidas
  private stablePossessionTeam: 'our' | 'rival' | null = null;
  private stableCarrierId: number | null = null;
  private stableCarrierPitch = { x: 0.5, y: 0.5 };
  private pendingTeam: 'our' | 'rival' | null = null;
  private pendingTeamDuration = 0;
  private lastKnownTouchingTeam: 'our' | 'rival' | null = null;
  private staticBallDuration = 0;
  private activeDispute: {
    id: string;
    startTime: number;
    ourPlayerNum: number;
    rivalPlayerNum: number;
    pitchX: number;
    pitchY: number;
    resolved: boolean;
  } | null = null;
  private lastPassTime = -10;
  private lastTurnoverTime = -10;
  private lastDisputeTime = -10;

  // Línea temporal completa almacenada
  public snapshots: PitchFrameSnapshot[] = [];
  public disputes: DisputeEvent[] = [];
  public turnovers: ZoneTurnoverEvent[] = [];
  public passes: PassEvent[] = [];
  public stateSegments: BallStateSegment[] = [];

  constructor(kitConfig: TeamKitConfig) {
    this.kitConfig = kitConfig;
    this.canvas = document.createElement('canvas');
    this.canvas.width = PROC_W;
    this.canvas.height = PROC_H;
    const ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('No se pudo inicializar el contexto Canvas 2D para Pitch Replay');
    this.ctx = ctx;
  }

  public updateKitConfig(kitConfig: TeamKitConfig, resetTimeline = false): void {
    this.kitConfig = kitConfig;
    if (resetTimeline) {
      this.reset();
    }
  }

  public reset(): void {
    this.prevLuma = null;
    this.tracks = [];
    this.nextOurSlot = 0;
    this.nextRivalSlot = 0;
    this.nextGkSlot = 0;
    this.ballStatePos = { videoX: 0.5, videoY: 0.55, pitchX: 0.5, pitchY: 0.5, vx: 0, vy: 0, visible: false };
    this.cameraCenterX = 0.5;
    this.cameraSpanX = 0.52;
    this.lastSampleTime = -1;
    this.ourPossessionSec = 0;
    this.rivalPossessionSec = 0;
    this.pauseSec = 0;
    this.dividedSec = 0;
    this.ourPasses = 0;
    this.rivalPasses = 0;
    this.ourDuelsWon = 0;
    this.rivalDuelsWon = 0;
    this.ourRecoveries = 0;
    this.rivalRecoveries = 0;
    this.ourLosses = 0;
    this.rivalLosses = 0;
    this.stablePossessionTeam = null;
    this.stableCarrierId = null;
    this.pendingTeam = null;
    this.pendingTeamDuration = 0;
    this.lastKnownTouchingTeam = null;
    this.staticBallDuration = 0;
    this.activeDispute = null;
    this.lastPassTime = -10;
    this.lastTurnoverTime = -10;
    this.lastDisputeTime = -10;
    this.snapshots = [];
    this.disputes = [];
    this.turnovers = [];
    this.passes = [];
    this.stateSegments = [];
  }

  public getMaxAnalyzedTime(): number {
    return this.snapshots.length > 0 ? this.snapshots[this.snapshots.length - 1].time : 0;
  }

  /**
   * Analiza el fotograma actual del vídeo en el instante `time`.
   * Si `time` es posterior al último instante analizado, avanza la máquina de estados y guarda el snapshot en la línea temporal.
   * Si el usuario hizo seek hacia atrás a un punto ya analizado, devuelve el snapshot almacenado sin corromper los acumulados.
   */
  public processVideoFrame(
    videoEl: HTMLVideoElement,
    time: number,
    forceLiveDetectionOnly = false
  ): PitchFrameSnapshot | null {
    if (!videoEl || videoEl.readyState < 2) return null;

    // Si ya tenemos un snapshot muy cercano en el historial y no estamos avanzando hacia delante
    if (!forceLiveDetectionOnly && this.snapshots.length > 0 && time <= this.lastSampleTime - 0.08) {
      return this.getNearestSnapshot(time);
    }

    // Evitar reprocesar demasiado seguido (< 0.14s) si ya tenemos muestra reciente
    if (!forceLiveDetectionOnly && this.lastSampleTime >= 0 && time - this.lastSampleTime < 0.14) {
      return this.snapshots[this.snapshots.length - 1] || null;
    }

    let imgData: Uint8ClampedArray;
    try {
      this.ctx.drawImage(videoEl, 0, 0, PROC_W, PROC_H);
      imgData = this.ctx.getImageData(0, 0, PROC_W, PROC_H).data;
    } catch {
      return null;
    }

    const dt =
      this.lastSampleTime >= 0 && time > this.lastSampleTime
        ? Math.min(0.6, Math.max(0.05, time - this.lastSampleTime))
        : 0.2;

    // 1. Calcular luma y diferencia temporal respecto al fotograma anterior
    const curLuma = new Float32Array(GW * GH);
    const motionGrid = new Float32Array(GW * GH);
    let globalMotion = 0;

    for (let gy = 0; gy < GH; gy++) {
      const py = gy * GRID_STEP;
      for (let gx = 0; gx < GW; gx++) {
        const px = gx * GRID_STEP;
        const idx = (py * PROC_W + px) * 4;
        const luma = imgData[idx] * 0.299 + imgData[idx + 1] * 0.587 + imgData[idx + 2] * 0.114;
        const gi = gy * GW + gx;
        curLuma[gi] = luma;
        if (this.prevLuma) {
          const diff = Math.abs(luma - this.prevLuma[gi]);
          motionGrid[gi] = diff;
          globalMotion += diff;
        }
      }
    }
    const avgMotion = this.prevLuma ? globalMotion / (GW * GH) : 6;
    this.prevLuma = curLuma;

    // 2. Detectar color adaptativo del césped y máscara del campo
    const grass = this.estimateGrassModel(imgData);
    const grassMask = new Uint8Array(GW * GH);
    const pitchTopByCol = new Int16Array(GW).fill(GH);
    const pitchBottomByCol = new Int16Array(GW).fill(0);
    let totalGrassCells = 0;

    for (let gy = 0; gy < GH; gy++) {
      const py = gy * GRID_STEP;
      for (let gx = 0; gx < GW; gx++) {
        const px = gx * GRID_STEP;
        const idx = (py * PROC_W + px) * 4;
        const r = imgData[idx];
        const g = imgData[idx + 1];
        const b = imgData[idx + 2];
        if (this.isGrassPixel(r, g, b, grass)) {
          grassMask[gy * GW + gx] = 1;
          totalGrassCells++;
        }
      }
    }

    // Determinar horizonte superior e inferior del terreno de juego por columna
    // (exige al menos 3 celdas verdes consecutivas para evitar árboles/colinas del fondo)
    let validCols = 0;
    let sumTopY = 0;
    let sumBottomY = 0;
    for (let gx = 0; gx < GW; gx++) {
      let top = GH;
      let run = 0;
      for (let gy = Math.floor(GH * 0.05); gy < GH; gy++) {
        if (grassMask[gy * GW + gx]) {
          run++;
          if (run >= 3) {
            top = gy - 2;
            break;
          }
        } else {
          run = 0;
        }
      }
      let bottom = 0;
      run = 0;
      for (let gy = GH - 1; gy >= Math.max(0, top); gy--) {
        if (grassMask[gy * GW + gx]) {
          run++;
          if (run >= 2) {
            bottom = gy + 1;
            break;
          }
        } else {
          run = 0;
        }
      }
      if (top < bottom - 6) {
        pitchTopByCol[gx] = top;
        pitchBottomByCol[gx] = bottom;
        sumTopY += top;
        sumBottomY += bottom;
        validCols++;
      }
    }

    const avgTopY = validCols > 10 ? sumTopY / validCols : GH * 0.22;
    const avgBottomY = validCols > 10 ? sumBottomY / validCols : GH * 0.96;
    const isTopDownPitch = avgTopY < GH * 0.14 && totalGrassCells / (GW * GH) > 0.55;

    // Suavizar el horizonte para no cortar jugadores que están sobre la línea lejana
    for (let gx = 0; gx < GW; gx++) {
      if (pitchTopByCol[gx] >= GH) {
        pitchTopByCol[gx] = Math.round(avgTopY);
        pitchBottomByCol[gx] = Math.round(avgBottomY);
      } else {
        pitchTopByCol[gx] = Math.max(0, Math.round(pitchTopByCol[gx] * 0.7 + avgTopY * 0.3) - 2);
        pitchBottomByCol[gx] = Math.min(GH - 1, Math.round(pitchBottomByCol[gx] * 0.7 + avgBottomY * 0.3) + 2);
      }
    }

    // 3. Preparar perfiles de color de nuestro equipo y del rival
    const ourRgb = this.kitConfig.ourSampledRgb || hexToRgb(this.kitConfig.ourColorHex);
    const rivalRgb = this.kitConfig.rivalSampledRgb || hexToRgb(this.kitConfig.rivalColorHex);
    const ourHsv = rgbToHsv(ourRgb);
    const rivalHsv = rgbToHsv(rivalRgb);
    const ourHasSample = Boolean(this.kitConfig.ourSampledRgb);
    const rivalHasSample = Boolean(this.kitConfig.rivalSampledRgb);

    // 4. Máscara de píxeles candidatos a jugadores (no césped dentro del campo)
    const fgMask = new Uint8Array(GW * GH);
    const cellClass = new Uint8Array(GW * GH); // 1=our, 2=rival, 3=gk, 4=dark/ref, 5=other non-grass

    for (let gy = 0; gy < GH; gy++) {
      const py = gy * GRID_STEP;
      for (let gx = 0; gx < GW; gx++) {
        if (gy < pitchTopByCol[gx] || gy > pitchBottomByCol[gx]) continue;
        // Ignorar marcador superior en vídeo demo o TV
        if (isTopDownPitch && gy < GH * 0.16 && gx < GW * 0.42) continue;
        // Ignorar logo Veo en esquina inferior derecha
        if (gy > GH * 0.86 && gx > GW * 0.84) continue;

        const gi = gy * GW + gx;
        if (grassMask[gi]) continue;

        const px = gx * GRID_STEP;
        const idx = (py * PROC_W + px) * 4;
        const r = imgData[idx];
        const g = imgData[idx + 1];
        const b = imgData[idx + 2];
        const rgb = { r, g, b };
        const hsv = rgbToHsv(rgb);

        const dOur = computeKitColorDistance(rgb, hsv, ourRgb, ourHsv, this.kitConfig.ourColorId, ourHasSample);
        const dRival = computeKitColorDistance(rgb, hsv, rivalRgb, rivalHsv, this.kitConfig.rivalColorId, rivalHasSample);

        // Portero típico (verde neón / turquesa / cian / lima brillante) si no choca con equipos
        const isGkHue = hsv.h >= 135 && hsv.h <= 198 && hsv.s > 0.35 && hsv.v > 0.35;
        const isDarkKit = hsv.v < 0.23 && hsv.s < 0.38;

        const grassDiff =
          Math.abs(r - grass.r) + Math.abs(g - grass.g) * 1.25 + Math.abs(b - grass.b);

        if (grassDiff > 42 || dOur < 0.34 || dRival < 0.34) {
          fgMask[gi] = 1;
          if (dOur < 0.38 && dOur <= dRival - 0.03) {
            cellClass[gi] = 1;
          } else if (dRival < 0.38 && dRival < dOur - 0.03) {
            cellClass[gi] = 2;
          } else if (isGkHue && dOur > 0.4 && dRival > 0.4) {
            cellClass[gi] = 3;
          } else if (isDarkKit && this.kitConfig.ourColorId !== 'negro' && this.kitConfig.rivalColorId !== 'negro') {
            cellClass[gi] = 4;
          } else {
            cellClass[gi] = 5;
          }
        }
      }
    }

    // 5. Agrupación de componentes conectados (BFS) para extraer blobs de jugadores
    const visited = new Uint8Array(GW * GH);
    const blobs: RawBlob[] = [];
    const queue = new Int32Array(GW * GH);

    for (let gy = 0; gy < GH; gy++) {
      for (let gx = 0; gx < GW; gx++) {
        const startIdx = gy * GW + gx;
        if (!fgMask[startIdx] || visited[startIdx]) continue;

        let head = 0;
        let tail = 0;
        queue[tail++] = startIdx;
        visited[startIdx] = 1;

        let minX = gx;
        let maxX = gx;
        let minY = gy;
        let maxY = gy;
        let count = 0;
        let sumX = 0;
        let sumY = 0;
        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let ourC = 0;
        let rivalC = 0;
        let gkC = 0;
        let darkC = 0;
        let brightC = 0;
        const memberCoords: number[] = [];

        while (head < tail) {
          const curr = queue[head++];
          const cx = curr % GW;
          const cy = (curr - cx) / GW;
          count++;
          sumX += cx;
          sumY += cy;
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;

          const px = cx * GRID_STEP;
          const py = cy * GRID_STEP;
          const pIdx = (py * PROC_W + px) * 4;
          const r = imgData[pIdx];
          const g = imgData[pIdx + 1];
          const b = imgData[pIdx + 2];
          sumR += r;
          sumG += g;
          sumB += b;
          if (r > 195 && g > 195 && b > 190) brightC++;

          const cls = cellClass[curr];
          if (cls === 1) ourC++;
          else if (cls === 2) rivalC++;
          else if (cls === 3) gkC++;
          else if (cls === 4) darkC++;

          if (memberCoords.length < 180) memberCoords.push(curr);

          // Vecindad 8-conectada (con salto de 1 celda para unir camiseta + pantalón)
          for (let ny = Math.max(0, cy - 1); ny <= Math.min(GH - 1, cy + 1); ny++) {
            for (let nx = Math.max(0, cx - 1); nx <= Math.min(GW - 1, cx + 1); nx++) {
              const ni = ny * GW + nx;
              if (fgMask[ni] && !visited[ni]) {
                visited[ni] = 1;
                queue[tail++] = ni;
              }
            }
          }
        }

        const bw = maxX - minX + 1;
        const bh = maxY - minY + 1;
        const fillRatio = count / Math.max(1, bw * bh);

        // Filtrar líneas del campo, ruido diminuto y objetos gigantes (porterías/vallas)
        if (count < 2 || count > 260) continue;
        if (bw > GW * 0.22 || bh > GH * 0.35) continue;
        // Las líneas de cal suelen ser alargadas y muy finas con baja densidad de relleno diagonal
        const aspect = bw / Math.max(1, bh);
        if (aspect > 2.8 && ourC === 0 && rivalC === 0) continue;
        if (fillRatio < 0.22 && count > 18 && ourC < 2 && rivalC < 2) continue;

        // Calcular color medio de la zona del torso (60% superior del blob)
        const torsoMaxY = minY + bh * 0.62;
        let tR = 0;
        let tG = 0;
        let tB = 0;
        let tCount = 0;
        for (const mi of memberCoords) {
          const mx = mi % GW;
          const my = (mi - mx) / GW;
          if (my <= torsoMaxY) {
            const pIdx = (my * GRID_STEP * PROC_W + mx * GRID_STEP) * 4;
            tR += imgData[pIdx];
            tG += imgData[pIdx + 1];
            tB += imgData[pIdx + 2];
            tCount++;
          }
        }

        blobs.push({
          minX,
          maxX,
          minY,
          maxY,
          cx: sumX / count,
          cy: sumY / count,
          pixelCount: count,
          avgR: sumR / count,
          avgG: sumG / count,
          avgB: sumB / count,
          torsoR: tCount > 0 ? tR / tCount : sumR / count,
          torsoG: tCount > 0 ? tG / tCount : sumG / count,
          torsoB: tCount > 0 ? tB / tCount : sumB / count,
          ourPixelRatio: ourC / count,
          rivalPixelRatio: rivalC / count,
          gkPixelRatio: gkC / count,
          darkPixelRatio: darkC / count,
          brightPixelRatio: brightC / count,
        });
      }
    }

    // 6. Clasificar blobs en Jugadores (Nuestro equipo, Rival, Portero, Árbitro) y candidatos a Balón
    interface RawDetection {
      role: PlayerRole;
      videoX: number;
      videoY: number;
      videoW: number;
      videoH: number;
      confidence: number;
    }

    const rawPlayers: RawDetection[] = [];
    const ballCandidates: { videoX: number; videoY: number; score: number }[] = [];

    for (const b of blobs) {
      const bw = b.maxX - b.minX + 1;
      const bh = b.maxY - b.minY + 1;
      const normX = b.cx / GW;
      const footY = (b.maxY + 0.4) / GH;
      const normW = bw / GW;
      const normH = bh / GH;
      const depthNorm = Math.max(
        0,
        Math.min(1, (b.cy - avgTopY) / Math.max(10, avgBottomY - avgTopY))
      );

      // Comprobar si es candidato a BALÓN (pequeño, compacto, brillante/blanco/amarillo o en movimiento)
      const isCompact = bw <= 5 && bh <= 5 && b.pixelCount >= 1 && b.pixelCount <= 14;
      if (isCompact) {
        const bgi = Math.min(GH - 1, Math.round(b.cy)) * GW + Math.min(GW - 1, Math.round(b.cx));
        const localMotion = motionGrid[bgi] || 0;
        const avgHsv = rgbToHsv({ r: b.avgR, g: b.avgG, b: b.avgB });
        const isWhiteOrYellowBall =
          (avgHsv.v > 0.65 && avgHsv.s < 0.35) ||
          (avgHsv.h >= 38 && avgHsv.h <= 72 && avgHsv.s > 0.38 && avgHsv.v > 0.55);
        if (isWhiteOrYellowBall && (localMotion > 4 || isTopDownPitch)) {
          const distFromPrevBall = Math.hypot(
            normX - this.ballStatePos.videoX,
            b.cy / GH - this.ballStatePos.videoY
          );
          const continuityBonus = this.ballStatePos.visible
            ? Math.max(0, 1 - distFromPrevBall * 3.5) * 2.2
            : 0;
          ballCandidates.push({
            videoX: normX,
            videoY: b.cy / GH,
            score: (localMotion / 18) + (isWhiteOrYellowBall ? 1.5 : 0) + continuityBonus,
          });
        }
      }

      // Tamaño mínimo de jugador según profundidad en perspectiva
      const minArea = isTopDownPitch ? 4 : Math.max(2, Math.round(2 + depthNorm * 5));
      if (b.pixelCount < minArea) continue;

      const torsoRgb = { r: b.torsoR, g: b.torsoG, b: b.torsoB };
      const torsoHsv = rgbToHsv(torsoRgb);
      const dOur = computeKitColorDistance(torsoRgb, torsoHsv, ourRgb, ourHsv, this.kitConfig.ourColorId, ourHasSample);
      const dRival = computeKitColorDistance(torsoRgb, torsoHsv, rivalRgb, rivalHsv, this.kitConfig.rivalColorId, rivalHasSample);

      // Puntuación combinada (color de torso + proporción de píxeles clasificados en el blob)
      const ourScore = (1 - Math.min(1, dOur / 0.55)) * 0.55 + b.ourPixelRatio * 0.85;
      const rivalScore = (1 - Math.min(1, dRival / 0.55)) * 0.55 + b.rivalPixelRatio * 0.85;

      // Exigir que en campo en perspectiva el blob no sea una línea blanca plana horizontal
      const isSuspiciousLine =
        !isTopDownPitch &&
        b.brightPixelRatio > 0.75 &&
        bw > bh * 1.45 &&
        b.ourPixelRatio < 0.25;
      if (isSuspiciousLine) continue;

      if (ourScore >= 0.34 && ourScore > rivalScore + 0.04) {
        rawPlayers.push({
          role: 'our',
          videoX: normX,
          videoY: isTopDownPitch ? b.cy / GH : footY,
          videoW: normW,
          videoH: normH,
          confidence: Math.min(1, ourScore),
        });
      } else if (rivalScore >= 0.34 && rivalScore >= ourScore) {
        rawPlayers.push({
          role: 'rival',
          videoX: normX,
          videoY: isTopDownPitch ? b.cy / GH : footY,
          videoW: normW,
          videoH: normH,
          confidence: Math.min(1, rivalScore),
        });
      } else if (b.gkPixelRatio >= 0.25 && (normX < 0.32 || normX > 0.68 || depthNorm < 0.32)) {
        rawPlayers.push({
          role: 'goalkeeper',
          videoX: normX,
          videoY: isTopDownPitch ? b.cy / GH : footY,
          videoW: normW,
          videoH: normH,
          confidence: 0.7,
        });
      } else if (
        b.darkPixelRatio >= 0.42 &&
        this.kitConfig.ourColorId !== 'negro' &&
        this.kitConfig.rivalColorId !== 'negro' &&
        bh >= bw * 0.85 &&
        b.pixelCount >= 5
      ) {
        rawPlayers.push({
          role: 'referee',
          videoX: normX,
          videoY: isTopDownPitch ? b.cy / GH : footY,
          videoW: normW,
          videoH: normH,
          confidence: 0.65,
        });
      }
    }

    // Supresión de detecciones duplicadas muy cercanas (ej. cabeza/torso separados)
    rawPlayers.sort((a, b) => b.confidence - a.confidence);
    const dedupedPlayers: RawDetection[] = [];
    for (const cand of rawPlayers) {
      const tooClose = dedupedPlayers.some(
        (p) => Math.hypot(p.videoX - cand.videoX, (p.videoY - cand.videoY) * 1.1) < 0.032
      );
      if (!tooClose) dedupedPlayers.push(cand);
    }

    // Limitar a cantidades futbolísticas reales por rol
    const limitedPlayers: RawDetection[] = [];
    let countOur = 0;
    let countRival = 0;
    let countGk = 0;
    let countRef = 0;
    for (const p of dedupedPlayers) {
      if (p.role === 'our' && countOur < 11) {
        countOur++;
        limitedPlayers.push(p);
      } else if (p.role === 'rival' && countRival < 11) {
        countRival++;
        limitedPlayers.push(p);
      } else if (p.role === 'goalkeeper' && countGk < 2) {
        countGk++;
        limitedPlayers.push(p);
      } else if (p.role === 'referee' && countRef < 1) {
        countRef++;
        limitedPlayers.push(p);
      }
    }

    // 7. Estimar encuadre de cámara (FOV) en el campo 2D y proyectar posiciones a coordenadas del campo
    const pitchNormTop = avgTopY / GH;
    const pitchNormBottom = Math.max(pitchNormTop + 0.15, avgBottomY / GH);

    if (isTopDownPitch) {
      this.cameraCenterX = 0.5;
      this.cameraSpanX = 0.96;
    } else if (limitedPlayers.length >= 3) {
      // Estimar desplazamiento horizontal del foco de juego suavizado
      const avgX = limitedPlayers.reduce((s, p) => s + p.videoX, 0) / limitedPlayers.length;
      const targetCenter = Math.max(0.28, Math.min(0.76, this.cameraCenterX + (avgX - 0.5) * 0.08));
      this.cameraCenterX = this.cameraCenterX * 0.92 + targetCenter * 0.08;
      this.cameraSpanX = 0.54;
    }

    const projectToPitch = (vx: number, vy: number): { pitchX: number; pitchY: number } => {
      if (isTopDownPitch) {
        return {
          pitchX: Math.max(0.02, Math.min(0.98, (vx - 0.04) / 0.92)),
          pitchY: Math.max(0.04, Math.min(0.96, (vy - 0.05) / 0.9)),
        };
      }
      // Proyección trapezoidal realista para cámaras laterales / Veo
      const yRel = Math.max(0, Math.min(1, (vy - pitchNormTop) / (pitchNormBottom - pitchNormTop)));
      // La perspectiva comprime más el fondo (yRel=0) y abre el primer plano (yRel=1)
      const pitchY = Math.max(0.04, Math.min(0.96, Math.pow(yRel, 0.78)));
      // Ancho horizontal visible mayor en la banda lejana, menor en la banda cercana
      const spanAtDepth = this.cameraSpanX * (1.28 - 0.48 * pitchY);
      const centerAtDepth = this.cameraCenterX + (0.5 - pitchY) * 0.06;
      const pitchX = Math.max(
        0.02,
        Math.min(0.98, centerAtDepth + (vx - 0.5) * spanAtDepth)
      );
      return { pitchX, pitchY };
    };

    // 8. Actualizar seguimiento multi-objeto (tracks persistentes con IDs estables)
    const detectedPlayers = this.updateTracks(limitedPlayers, projectToPitch, time, dt);

    // 9. Actualizar posición del balón
    this.updateBall(ballCandidates, detectedPlayers, motionGrid, pitchTopByCol, pitchBottomByCol, projectToPitch, dt);

    // 10. Calcular polígono iluminado del encuadre de cámara en el campo 2D
    const cameraFov: CameraFovPolygon = isTopDownPitch
      ? { topLeftX: 0.01, topRightX: 0.99, bottomLeftX: 0.01, bottomRightX: 0.99 }
      : {
          topLeftX: Math.max(0.02, this.cameraCenterX - this.cameraSpanX * 0.62),
          topRightX: Math.min(0.98, this.cameraCenterX + this.cameraSpanX * 0.68),
          bottomLeftX: Math.max(0.02, this.cameraCenterX - this.cameraSpanX * 0.44),
          bottomRightX: Math.min(0.98, this.cameraCenterX + this.cameraSpanX * 0.46),
        };

    // 11. Máquina de estados tácticos (posesión, pases, disputas, recuperaciones y pérdidas por zona)
    let ballState: BallStateType = 'divided';
    let ballCarrierRole: 'our' | 'rival' | null = null;
    let ballCarrierId: number | null = null;

    if (!forceLiveDetectionOnly) {
      const stateOut = this.updateTacticalState(detectedPlayers, time, dt, avgMotion);
      ballState = stateOut.ballState;
      ballCarrierRole = stateOut.ballCarrierRole;
      ballCarrierId = stateOut.ballCarrierId;
      this.lastSampleTime = time;
    }

    const snapshot: PitchFrameSnapshot = {
      time,
      players: detectedPlayers,
      ball: {
        videoX: this.ballStatePos.videoX,
        videoY: this.ballStatePos.videoY,
        pitchX: this.ballStatePos.pitchX,
        pitchY: this.ballStatePos.pitchY,
        speed: Math.hypot(this.ballStatePos.vx, this.ballStatePos.vy),
        visible: this.ballStatePos.visible,
      },
      cameraFov,
      ballState,
      ballCarrierRole,
      ballCarrierId,
      ourPossessionSec: this.ourPossessionSec,
      rivalPossessionSec: this.rivalPossessionSec,
      pauseSec: this.pauseSec,
      dividedSec: this.dividedSec,
      ourPasses: this.ourPasses,
      rivalPasses: this.rivalPasses,
      ourDuelsWon: this.ourDuelsWon,
      rivalDuelsWon: this.rivalDuelsWon,
      ourRecoveries: this.ourRecoveries,
      rivalRecoveries: this.rivalRecoveries,
      ourLosses: this.ourLosses,
      rivalLosses: this.rivalLosses,
    };

    if (!forceLiveDetectionOnly) {
      this.snapshots.push(snapshot);
      this.appendStateSegment(time - dt, time, ballState);
    }

    return snapshot;
  }

  private estimateGrassModel(imgData: Uint8ClampedArray): RgbColor {
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let count = 0;

    for (let y = Math.floor(PROC_H * 0.25); y < Math.floor(PROC_H * 0.94); y += 3) {
      for (let x = 6; x < PROC_W - 6; x += 4) {
        const idx = (y * PROC_W + x) * 4;
        const r = imgData[idx];
        const g = imgData[idx + 1];
        const b = imgData[idx + 2];
        // Rango amplio que cubre césped natural brillante, artificial oscuro o día nublado (tipo Veo)
        if (g >= r - 4 && g >= b + 5 && g >= 42 && g <= 215 && r <= 175) {
          const hsv = rgbToHsv({ r, g, b });
          if (hsv.h >= 50 && hsv.h <= 168 && hsv.s >= 0.09) {
            sumR += r;
            sumG += g;
            sumB += b;
            count++;
          }
        }
      }
    }

    if (count < 25) {
      return { r: 68, g: 108, b: 64 };
    }
    return {
      r: sumR / count,
      g: sumG / count,
      b: sumB / count,
    };
  }

  private isGrassPixel(r: number, g: number, b: number, grass: RgbColor): boolean {
    const dr = Math.abs(r - grass.r);
    const dg = Math.abs(g - grass.g);
    const db = Math.abs(b - grass.b);
    const dist = dr * 0.95 + dg * 1.1 + db * 0.95;
    if (dist < 44 && g >= r - 5 && g >= b + 2) return true;
    // Franjas alternas más claras/oscuras del césped segado
    if (g > r + 10 && g > b + 12 && dist < 76) return true;
    return false;
  }

  private updateTracks(
    detections: {
      role: PlayerRole;
      videoX: number;
      videoY: number;
      videoW: number;
      videoH: number;
      confidence: number;
    }[],
    projectToPitch: (vx: number, vy: number) => { pitchX: number; pitchY: number },
    time: number,
    dt: number
  ): DetectedPlayer[] {
    const matchedTrackIds = new Set<number>();
    const matchedDetIndices = new Set<number>();

    // Emparejar detecciones con tracks existentes del mismo rol
    for (let di = 0; di < detections.length; di++) {
      const det = detections[di];
      let bestTrack: InternalTrack | null = null;
      let bestDist = 0.095;

      for (const tr of this.tracks) {
        if (matchedTrackIds.has(tr.id) || tr.role !== det.role) continue;
        const predX = tr.videoX + tr.vx * Math.min(0.25, dt);
        const predY = tr.videoY + tr.vy * Math.min(0.25, dt);
        const d = Math.hypot(det.videoX - predX, (det.videoY - predY) * 1.15);
        if (d < bestDist) {
          bestDist = d;
          bestTrack = tr;
        }
      }

      if (bestTrack) {
        matchedTrackIds.add(bestTrack.id);
        matchedDetIndices.add(di);
        const alpha = 0.48;
        const newX = bestTrack.videoX * (1 - alpha) + det.videoX * alpha;
        const newY = bestTrack.videoY * (1 - alpha) + det.videoY * alpha;
        bestTrack.vx = (newX - bestTrack.videoX) / Math.max(0.05, dt);
        bestTrack.vy = (newY - bestTrack.videoY) / Math.max(0.05, dt);
        bestTrack.videoX = newX;
        bestTrack.videoY = newY;
        bestTrack.videoW = bestTrack.videoW * 0.6 + det.videoW * 0.4;
        bestTrack.videoH = bestTrack.videoH * 0.6 + det.videoH * 0.4;
        const proj = projectToPitch(newX, newY);
        bestTrack.pitchX = bestTrack.pitchX * (1 - alpha) + proj.pitchX * alpha;
        bestTrack.pitchY = bestTrack.pitchY * (1 - alpha) + proj.pitchY * alpha;
        bestTrack.lastSeenTime = time;
        bestTrack.hits++;
      }
    }

    // Crear nuevos tracks para detecciones no emparejadas
    for (let di = 0; di < detections.length; di++) {
      if (matchedDetIndices.has(di)) continue;
      const det = detections[di];
      const proj = projectToPitch(det.videoX, det.videoY);
      let assignedId = 1;
      if (det.role === 'our') {
        assignedId = OUTFIELD_NUMBERS_OUR[this.nextOurSlot % OUTFIELD_NUMBERS_OUR.length];
        this.nextOurSlot++;
      } else if (det.role === 'rival') {
        assignedId = OUTFIELD_NUMBERS_RIVAL[this.nextRivalSlot % OUTFIELD_NUMBERS_RIVAL.length];
        this.nextRivalSlot++;
      } else if (det.role === 'goalkeeper') {
        assignedId = this.nextGkSlot % 2 === 0 ? 1 : 13;
        this.nextGkSlot++;
      } else {
        assignedId = 99;
      }

      // Evitar colisiones de ID activos
      while (this.tracks.some((t) => t.id === assignedId && t.role === det.role)) {
        assignedId = (assignedId % 28) + 2;
      }

      this.tracks.push({
        id: assignedId,
        role: det.role,
        videoX: det.videoX,
        videoY: det.videoY,
        videoW: det.videoW,
        videoH: det.videoH,
        pitchX: proj.pitchX,
        pitchY: proj.pitchY,
        vx: 0,
        vy: 0,
        lastSeenTime: time,
        hits: 1,
      });
    }

    // Eliminar tracks caducados (> 0.65s sin aparecer)
    this.tracks = this.tracks.filter((t) => time - t.lastSeenTime <= 0.65);

    return this.tracks.map((t) => ({
      id: t.id,
      role: t.role,
      videoX: t.videoX,
      videoY: t.videoY,
      videoW: t.videoW,
      videoH: t.videoH,
      pitchX: t.pitchX,
      pitchY: t.pitchY,
      confidence: Math.min(1, 0.5 + t.hits * 0.1),
    }));
  }

  private updateBall(
    ballCandidates: { videoX: number; videoY: number; score: number }[],
    players: DetectedPlayer[],
    motionGrid: Float32Array,
    pitchTopByCol: Int16Array,
    pitchBottomByCol: Int16Array,
    projectToPitch: (vx: number, vy: number) => { pitchX: number; pitchY: number },
    dt: number
  ): void {
    if (ballCandidates.length > 0) {
      ballCandidates.sort((a, b) => b.score - a.score);
      const best = ballCandidates[0];
      const alpha = this.ballStatePos.visible ? 0.52 : 0.85;
      const nx = this.ballStatePos.videoX * (1 - alpha) + best.videoX * alpha;
      const ny = this.ballStatePos.videoY * (1 - alpha) + best.videoY * alpha;
      this.ballStatePos.vx = (nx - this.ballStatePos.videoX) / Math.max(0.05, dt);
      this.ballStatePos.vy = (ny - this.ballStatePos.videoY) / Math.max(0.05, dt);
      this.ballStatePos.videoX = nx;
      this.ballStatePos.videoY = ny;
      const proj = projectToPitch(nx, ny);
      this.ballStatePos.pitchX = proj.pitchX;
      this.ballStatePos.pitchY = proj.pitchY;
      this.ballStatePos.visible = true;
      return;
    }

    // Fallback inteligente cuando el balón queda momentáneamente tapado por un jugador:
    // buscar el foco de mayor actividad/movimiento cerca de jugadores activos en el terreno
    const outfield = players.filter((p) => p.role === 'our' || p.role === 'rival');
    if (outfield.length > 0) {
      let bestP = outfield[0];
      let bestEnergy = -1;
      for (const p of outfield) {
        const gx = Math.max(1, Math.min(GW - 2, Math.round(p.videoX * GW)));
        const gy = Math.max(
          pitchTopByCol[gx],
          Math.min(pitchBottomByCol[gx], Math.round(p.videoY * GH))
        );
        let energy = 0;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            const ny = Math.max(0, Math.min(GH - 1, gy + dy));
            const nx = Math.max(0, Math.min(GW - 1, gx + dx));
            energy += motionGrid[ny * GW + nx] || 0;
          }
        }
        const distPrev = Math.hypot(p.videoX - this.ballStatePos.videoX, p.videoY - this.ballStatePos.videoY);
        const weighted = energy * (1.25 - Math.min(0.8, distPrev));
        if (weighted > bestEnergy) {
          bestEnergy = weighted;
          bestP = p;
        }
      }

      const alpha = 0.28;
      const nx = this.ballStatePos.videoX * (1 - alpha) + bestP.videoX * alpha;
      const ny = this.ballStatePos.videoY * (1 - alpha) + bestP.videoY * alpha;
      this.ballStatePos.vx = (nx - this.ballStatePos.videoX) / Math.max(0.05, dt);
      this.ballStatePos.vy = (ny - this.ballStatePos.videoY) / Math.max(0.05, dt);
      this.ballStatePos.videoX = nx;
      this.ballStatePos.videoY = ny;
      const proj = projectToPitch(nx, ny);
      this.ballStatePos.pitchX = proj.pitchX;
      this.ballStatePos.pitchY = proj.pitchY;
      this.ballStatePos.visible = bestEnergy > 30;
    }
  }

  private updateTacticalState(
    players: DetectedPlayer[],
    time: number,
    dt: number,
    avgMotion: number
  ): {
    ballState: BallStateType;
    ballCarrierRole: 'our' | 'rival' | null;
    ballCarrierId: number | null;
  } {
    const ballSpeed = Math.hypot(this.ballStatePos.vx, this.ballStatePos.vy);
    if (ballSpeed < 0.015 && avgMotion < 2.2) {
      this.staticBallDuration += dt;
    } else {
      this.staticBallDuration = Math.max(0, this.staticBallDuration - dt * 1.5);
    }

    const ourPlayers = players.filter((p) => p.role === 'our');
    const rivalPlayers = players.filter((p) => p.role === 'rival');

    const findNearest = (list: DetectedPlayer[]) => {
      let best: DetectedPlayer | null = null;
      let minD = Infinity;
      for (const p of list) {
        const d = Math.hypot(p.pitchX - this.ballStatePos.pitchX, p.pitchY - this.ballStatePos.pitchY);
        if (d < minD) {
          minD = d;
          best = p;
        }
      }
      return { player: best, dist: minD };
    };

    const nearOur = findNearest(ourPlayers);
    const nearRival = findNearest(rivalPlayers);

    // Estado 1: Antes del saque / Pausa
    if (time < 1.1 && this.staticBallDuration > 0.35) {
      this.pauseSec += dt;
      return { ballState: 'before_kickoff', ballCarrierRole: null, ballCarrierId: null };
    }
    if (
      this.staticBallDuration > 0.95 ||
      (ourPlayers.length === 0 && rivalPlayers.length === 0)
    ) {
      this.pauseSec += dt;
      return { ballState: 'pause', ballCarrierRole: null, ballCarrierId: null };
    }

    // Estado 2: Disputa / Balón dividido
    const contestRadius = 0.085;
    const controlRadius = 0.14;
    const bothClose =
      nearOur.player !== null &&
      nearRival.player !== null &&
      nearOur.dist < contestRadius &&
      nearRival.dist < contestRadius &&
      Math.abs(nearOur.dist - nearRival.dist) < 0.032;

    if (bothClose && nearOur.player && nearRival.player) {
      this.dividedSec += dt;
      // Abrir nueva disputa si no hay una activa
      if (!this.activeDispute && time - this.lastDisputeTime > 1.8) {
        const id = `disp-${Math.round(time * 100)}-${nearOur.player.id}-${nearRival.player.id}`;
        this.activeDispute = {
          id,
          startTime: time,
          ourPlayerNum: nearOur.player.id,
          rivalPlayerNum: nearRival.player.id,
          pitchX: this.ballStatePos.pitchX,
          pitchY: this.ballStatePos.pitchY,
          resolved: false,
        };
        this.disputes.push({
          id,
          timestamp: time,
          ourPlayerNum: nearOur.player.id,
          rivalPlayerNum: nearRival.player.id,
          winner: 'none',
          pitchX: this.ballStatePos.pitchX,
          pitchY: this.ballStatePos.pitchY,
        });
        this.lastDisputeTime = time;
      }
      return { ballState: 'divided', ballCarrierRole: null, ballCarrierId: null };
    }

    // Determinar poseedor instantáneo
    let instantTeam: 'our' | 'rival' | null = null;
    let instantCarrier: DetectedPlayer | null = null;

    if (nearOur.player && nearOur.dist < controlRadius && nearOur.dist < nearRival.dist - 0.014) {
      instantTeam = 'our';
      instantCarrier = nearOur.player;
    } else if (nearRival.player && nearRival.dist < controlRadius && nearRival.dist < nearOur.dist - 0.014) {
      instantTeam = 'rival';
      instantCarrier = nearRival.player;
    } else if (nearOur.player && nearRival.player) {
      // Balón en vuelo o zona intermedia: si hay clara ventaja de cercanía, asignamos; si no, dividido
      if (nearOur.dist < nearRival.dist * 0.68 && nearOur.dist < 0.24) {
        instantTeam = 'our';
        instantCarrier = nearOur.player;
      } else if (nearRival.dist < nearOur.dist * 0.68 && nearRival.dist < 0.24) {
        instantTeam = 'rival';
        instantCarrier = nearRival.player;
      }
    } else if (nearOur.player && nearOur.dist < 0.25) {
      instantTeam = 'our';
      instantCarrier = nearOur.player;
    } else if (nearRival.player && nearRival.dist < 0.25) {
      instantTeam = 'rival';
      instantCarrier = nearRival.player;
    }

    if (!instantTeam || !instantCarrier) {
      this.dividedSec += dt;
      // Si había una disputa abierta y pasaron >1.4s sin dueño claro, cerrarla como "Sin ganador claro"
      if (this.activeDispute && time - this.activeDispute.startTime > 1.4) {
        this.activeDispute = null;
      }
      return { ballState: 'divided', ballCarrierRole: null, ballCarrierId: null };
    }

    // Acumular tiempo de posesión
    if (instantTeam === 'our') {
      this.ourPossessionSec += dt;
    } else {
      this.rivalPossessionSec += dt;
    }

    // Histéresis para confirmar cambios de posesión (evita ruido de 1 solo fotograma)
    if (instantTeam === this.pendingTeam) {
      this.pendingTeamDuration += dt;
    } else {
      this.pendingTeam = instantTeam;
      this.pendingTeamDuration = dt;
    }

    const confirmedChange = this.pendingTeamDuration >= 0.32;

    // Resolver disputa activa si un equipo consolida posesión
    if (this.activeDispute && confirmedChange && time - this.activeDispute.startTime >= 0.25) {
      const dispObj = this.disputes.find((d) => d.id === this.activeDispute!.id);
      if (dispObj) {
        dispObj.winner = instantTeam;
        dispObj.winnerPlayerNum =
          instantTeam === 'our' ? this.activeDispute.ourPlayerNum : this.activeDispute.rivalPlayerNum;
      }
      if (instantTeam === 'our') this.ourDuelsWon++;
      else this.rivalDuelsWon++;
      this.activeDispute = null;
    }

    if (confirmedChange) {
      // Detectar RECUPERACIÓN o PÉRDIDA cuando cambia el equipo poseedor confirmado
      if (
        this.stablePossessionTeam !== null &&
        this.stablePossessionTeam !== instantTeam &&
        time - this.lastTurnoverTime >= 1.15
      ) {
        if (this.stablePossessionTeam === 'rival' && instantTeam === 'our') {
          // Nuestro equipo recupera el balón (y rival lo pierde)
          this.ourRecoveries++;
          this.rivalLosses++;
          this.turnovers.push({
            id: `turn-rec-${Math.round(time * 100)}`,
            timestamp: time,
            type: 'recovery',
            playerNum: instantCarrier.id,
            pitchX: this.ballStatePos.pitchX,
            pitchY: this.ballStatePos.pitchY,
          });
          this.lastTurnoverTime = time;
        } else if (this.stablePossessionTeam === 'our' && instantTeam === 'rival') {
          // Nuestro equipo pierde el balón (y rival lo recupera)
          this.ourLosses++;
          this.rivalRecoveries++;
          this.turnovers.push({
            id: `turn-loss-${Math.round(time * 100)}`,
            timestamp: time,
            type: 'loss',
            playerNum: this.stableCarrierId ?? instantCarrier.id,
            pitchX: this.ballStatePos.pitchX,
            pitchY: this.ballStatePos.pitchY,
          });
          this.lastTurnoverTime = time;
        }
      }

      // Detectar PASE COMPLETADO dentro del mismo equipo
      if (
        this.stablePossessionTeam === instantTeam &&
        this.stableCarrierId !== null &&
        this.stableCarrierId !== instantCarrier.id &&
        time - this.lastPassTime >= 0.75
      ) {
        const travelDist = Math.hypot(
          instantCarrier.pitchX - this.stableCarrierPitch.x,
          instantCarrier.pitchY - this.stableCarrierPitch.y
        );
        if (travelDist >= 0.065) {
          if (instantTeam === 'our') this.ourPasses++;
          else this.rivalPasses++;
          this.passes.push({
            id: `pass-${Math.round(time * 100)}-${instantCarrier.id}`,
            timestamp: time,
            team: instantTeam,
            fromPlayerNum: this.stableCarrierId,
            toPlayerNum: instantCarrier.id,
            pitchX: instantCarrier.pitchX,
            pitchY: instantCarrier.pitchY,
          });
          this.lastPassTime = time;
        }
      }

      this.stablePossessionTeam = instantTeam;
      this.stableCarrierId = instantCarrier.id;
      this.stableCarrierPitch = { x: instantCarrier.pitchX, y: instantCarrier.pitchY };
      this.lastKnownTouchingTeam = instantTeam;
    } else if (this.lastKnownTouchingTeam === null) {
      this.lastKnownTouchingTeam = instantTeam;
    }

    return {
      ballState: instantTeam === 'our' ? 'our_possession' : 'rival_possession',
      ballCarrierRole: instantTeam,
      ballCarrierId: instantCarrier.id,
    };
  }

  private appendStateSegment(startTime: number, endTime: number, state: BallStateType): void {
    const cleanStart = Math.max(0, startTime);
    const cleanEnd = Math.max(cleanStart + 0.05, endTime);
    const last = this.stateSegments[this.stateSegments.length - 1];
    if (last && last.state === state && Math.abs(last.endTime - cleanStart) < 0.5) {
      last.endTime = cleanEnd;
    } else {
      this.stateSegments.push({ startTime: cleanStart, endTime: cleanEnd, state });
    }
  }

  public getNearestSnapshot(time: number): PitchFrameSnapshot | null {
    if (this.snapshots.length === 0) return null;
    // Búsqueda binaria
    let lo = 0;
    let hi = this.snapshots.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.snapshots[mid].time < time) lo = mid + 1;
      else hi = mid;
    }
    const curr = this.snapshots[lo];
    const prev = lo > 0 ? this.snapshots[lo - 1] : null;
    if (prev && Math.abs(prev.time - time) < Math.abs(curr.time - time)) {
      return prev;
    }
    return curr;
  }

  /**
   * Construye la vista completa de estadísticas en el instante exacto `time` del vídeo
   * (acumuladas desde 0:00 hasta `time`, o del vídeo completo si `mode === 'full'`).
   * Permite combinar eventos manuales opcionales sin perder consistencia.
   */
  public getInstantView(
    time: number,
    attackDirection: AttackDirection,
    manualTurnovers: ZoneTurnoverEvent[] = [],
    scope: 'at_moment' | 'full_video' = 'at_moment'
  ): InstantAnalysisView {
    const snap =
      scope === 'full_video'
        ? this.snapshots[this.snapshots.length - 1] || null
        : this.getNearestSnapshot(time);

    const cutoffTime = scope === 'full_video' ? Infinity : time + 0.08;

    const allTurnovers = [...this.turnovers, ...manualTurnovers].sort((a, b) => a.timestamp - b.timestamp);
    const filteredTurnovers = allTurnovers
      .filter((t) => t.timestamp <= cutoffTime)
      .map((t) => ({
        ...t,
        zone: getZoneFromPitchX(t.pitchX, attackDirection),
      }));

    // Calcular totales por las 3 zonas (Defensiva, Media, Ofensiva)
    const zoneBuckets: Record<PitchZoneIndex, { losses: number; recoveries: number }> = {
      1: { losses: 0, recoveries: 0 },
      2: { losses: 0, recoveries: 0 },
      3: { losses: 0, recoveries: 0 },
    };

    let manualLosses = 0;
    let manualRecoveries = 0;
    for (const ev of filteredTurnovers) {
      if (ev.type === 'loss') {
        zoneBuckets[ev.zone].losses++;
        if (ev.manual) manualLosses++;
      } else {
        zoneBuckets[ev.zone].recoveries++;
        if (ev.manual) manualRecoveries++;
      }
    }

    const totalLossesZ = zoneBuckets[1].losses + zoneBuckets[2].losses + zoneBuckets[3].losses;
    const totalRecoveriesZ =
      zoneBuckets[1].recoveries + zoneBuckets[2].recoveries + zoneBuckets[3].recoveries;

    const zones: [ZoneMetricSummary, ZoneMetricSummary, ZoneMetricSummary] = [1, 2, 3].map((z) => {
      const zi = z as PitchZoneIndex;
      const lbl = getZoneLabel(zi);
      const losses = zoneBuckets[zi].losses;
      const recoveries = zoneBuckets[zi].recoveries;
      return {
        zone: zi,
        name: lbl.name,
        shortName: lbl.shortName,
        losses,
        recoveries,
        lossesPct: totalLossesZ > 0 ? Math.round((losses / totalLossesZ) * 100) : 0,
        recoveriesPct: totalRecoveriesZ > 0 ? Math.round((recoveries / totalRecoveriesZ) * 100) : 0,
      };
    }) as [ZoneMetricSummary, ZoneMetricSummary, ZoneMetricSummary];

    const mostLossesZone =
      totalLossesZ > 0
        ? zones.reduce((best, z) => (z.losses > best.losses ? z : best), zones[0])
        : null;
    const mostRecoveriesZone =
      totalRecoveriesZ > 0
        ? zones.reduce((best, z) => (z.recoveries > best.recoveries ? z : best), zones[0])
        : null;

    const ourPoss = snap ? snap.ourPossessionSec : 0;
    const rivalPoss = snap ? snap.rivalPossessionSec : 0;
    const totalPoss = ourPoss + rivalPoss;
    const ourPossessionPct = totalPoss > 0.01 ? Math.round((ourPoss / totalPoss) * 100) : 50;
    const rivalPossessionPct = totalPoss > 0.01 ? 100 - ourPossessionPct : 50;

    const recentDisputes = this.disputes
      .filter((d) => d.timestamp <= cutoffTime)
      .slice(-3)
      .reverse();

    return {
      time,
      hasData: snap !== null,
      snapshot: snap,
      ourPossessionPct,
      rivalPossessionPct,
      ourPossessionSec: ourPoss,
      rivalPossessionSec: rivalPoss,
      pauseSec: snap ? snap.pauseSec : 0,
      dividedSec: snap ? snap.dividedSec : 0,
      analyzedSpanSec: snap ? snap.time : 0,
      ourPasses: snap ? snap.ourPasses : 0,
      rivalPasses: snap ? snap.rivalPasses : 0,
      ourDuelsWon: snap ? snap.ourDuelsWon : 0,
      rivalDuelsWon: snap ? snap.rivalDuelsWon : 0,
      ourRecoveries: (snap ? snap.ourRecoveries : 0) + manualRecoveries,
      rivalRecoveries: snap ? snap.rivalRecoveries : 0,
      ourLosses: (snap ? snap.ourLosses : 0) + manualLosses,
      rivalLosses: snap ? snap.rivalLosses : 0,
      ballState: snap ? snap.ballState : 'before_kickoff',
      recentDisputes,
      turnoversUpToTime: filteredTurnovers,
      zones,
      mostLossesZone,
      mostRecoveriesZone,
      stateSegments: this.stateSegments,
    };
  }

  /**
   * Exporta la línea temporal del análisis para guardarla en Supabase (compactando si supera 1500 muestras).
   */
  public exportPersistedData(): {
    snapshots: PitchFrameSnapshot[];
    disputes: DisputeEvent[];
    turnovers: ZoneTurnoverEvent[];
    stateSegments: BallStateSegment[];
  } {
    let snaps = this.snapshots;
    if (snaps.length > 1500) {
      const stride = Math.ceil(snaps.length / 1500);
      snaps = snaps.filter((_, idx) => idx % stride === 0 || idx === snaps.length - 1);
    }
    return {
      snapshots: snaps,
      disputes: this.disputes,
      turnovers: this.turnovers,
      stateSegments: this.stateSegments,
    };
  }

  /**
   * Restaura un análisis previamente guardado desde Supabase para consultar cualquier instante del vídeo sin re-escanear.
   */
  public hydratePersistedData(data: {
    snapshots?: PitchFrameSnapshot[];
    disputes?: DisputeEvent[];
    turnovers?: ZoneTurnoverEvent[];
    stateSegments?: BallStateSegment[];
  }): void {
    this.reset();
    if (Array.isArray(data.snapshots) && data.snapshots.length > 0) {
      this.snapshots = [...data.snapshots].sort((a, b) => a.time - b.time);
      const last = this.snapshots[this.snapshots.length - 1];
      this.lastSampleTime = last.time;
      this.ourPossessionSec = last.ourPossessionSec || 0;
      this.rivalPossessionSec = last.rivalPossessionSec || 0;
      this.pauseSec = last.pauseSec || 0;
      this.dividedSec = last.dividedSec || 0;
      this.ourPasses = last.ourPasses || 0;
      this.rivalPasses = last.rivalPasses || 0;
      this.ourDuelsWon = last.ourDuelsWon || 0;
      this.rivalDuelsWon = last.rivalDuelsWon || 0;
      this.ourRecoveries = last.ourRecoveries || 0;
      this.rivalRecoveries = last.rivalRecoveries || 0;
      this.ourLosses = last.ourLosses || 0;
      this.rivalLosses = last.rivalLosses || 0;
    }
    if (Array.isArray(data.disputes)) {
      this.disputes = [...data.disputes];
    }
    if (Array.isArray(data.turnovers)) {
      this.turnovers = [...data.turnovers];
    }
    if (Array.isArray(data.stateSegments)) {
      this.stateSegments = [...data.stateSegments];
    }
  }
}
