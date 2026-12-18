import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  RotateCcw,
  RotateCw,
  Upload,
  Pipette,
  Check,
  AlertTriangle,
  Sparkles,
  ArrowLeftRight,
  RefreshCw,
  Eye,
  EyeOff,
  Sliders,
  Plus,
  BookmarkPlus,
  ShieldAlert,
  Trophy,
  Activity,
  Film,
  X,
  Cloud,
  CloudOff,
  Save,
} from 'lucide-react';
import { supabase, VideoFileItem } from './supabaseClient';
import { formatTimecode } from './demoVideoGenerator';
import {
  AttackDirection,
  BallStateType,
  InstantAnalysisView,
  PitchAnalyticsEngine,
  PitchFrameSnapshot,
  PitchZoneIndex,
  TEAM_COLOR_PRESETS,
  TeamKitConfig,
  ZoneTurnoverEvent,
  findClosestPreset,
  getZoneFromPitchX,
  getZoneLabel,
  hexToRgb,
  rgbToHex,
  sampleJerseyColorFromVideo,
} from './pitchAnalyticsEngine';

interface PitchReplayModuleProps {
  projectId: string;
  videos: VideoFileItem[];
  activeVideo: VideoFileItem | null;
  activeVideoId: string | null;
  onSelectVideo: (id: string) => void;
  onUploadFiles: (files: FileList | null) => void;
  onLoadDemoVideo: () => void;
  isGeneratingDemo: boolean;
  projectName: string;
  rivalName: string;
  initialTime?: number;
  onSyncTime?: (time: number) => void;
  onOpenSqlModal?: () => void;
  onSaveClipFromReplay?: (payload: {
    name: string;
    category: string;
    color: string;
    startTime: number;
    endTime: number;
    zone: string;
    notes: string;
    descriptors: string[];
  }) => void;
  notify: (msg: string) => void;
}

const STORAGE_KIT_KEY = 'seneca_pitch_replay_kit_config_v1';

function formatEsSeconds(sec: number): string {
  return `${sec.toFixed(2).replace('.', ',')} s`;
}

function getBallStateLabel(state: BallStateType, kit: TeamKitConfig): string {
  switch (state) {
    case 'before_kickoff':
      return 'Antes del saque';
    case 'our_possession':
      return `Posesión ${kit.ourColorPlural}`;
    case 'rival_possession':
      return `Posesión ${kit.rivalColorPlural}`;
    case 'divided':
      return 'Balón dividido';
    case 'pause':
      return 'Pausa / Balón parado';
  }
}

export const PitchReplayModule: React.FC<PitchReplayModuleProps> = ({
  projectId,
  videos,
  activeVideo,
  activeVideoId,
  onSelectVideo,
  onUploadFiles,
  onLoadDemoVideo,
  isGeneratingDemo,
  projectName,
  rivalName,
  initialTime = 0,
  onSyncTime,
  onOpenSqlModal,
  onSaveClipFromReplay,
  notify,
}) => {
  // Configuración obligatoria previa de color de camiseta
  const [kitConfig, setKitConfig] = useState<TeamKitConfig>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KIT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ourTeamName: parsed.ourTeamName || 'Séneca CF',
          rivalTeamName: parsed.rivalTeamName || rivalName || 'Rival',
          ourColorId: parsed.ourColorId || '',
          ourColorName: parsed.ourColorName || '',
          ourColorPlural: parsed.ourColorPlural || '',
          ourColorHex: parsed.ourColorHex || '#e11d48',
          ourSampledRgb: parsed.ourSampledRgb,
          rivalColorId: parsed.rivalColorId || 'blanco',
          rivalColorName: parsed.rivalColorName || 'Blanco',
          rivalColorPlural: parsed.rivalColorPlural || 'Blancos',
          rivalColorHex: parsed.rivalColorHex || '#f8fafc',
          rivalSampledRgb: parsed.rivalSampledRgb,
          attackDirection: parsed.attackDirection || 'left_to_right',
          confirmed: Boolean(parsed.confirmed && parsed.ourColorId),
        };
      }
    } catch {
      //
    }
    return {
      ourTeamName: 'Séneca CF',
      rivalTeamName: rivalName || 'Rival',
      ourColorId: '', // Vacío inicialmente para obligar a indicar el color de camiseta antes de analizar
      ourColorName: '',
      ourColorPlural: '',
      ourColorHex: '#e11d48',
      rivalColorId: 'blanco',
      rivalColorName: 'Blanco',
      rivalColorPlural: 'Blancos',
      rivalColorHex: '#f8fafc',
      attackDirection: 'left_to_right',
      confirmed: false,
    };
  });

  const [showKitModal, setShowKitModal] = useState<boolean>(!kitConfig.confirmed);
  const [eyedropperTarget, setEyedropperTarget] = useState<'our' | 'rival' | null>(null);

  // Estado del reproductor de vídeo propio de Pitch Replay
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoOverlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pitchCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(initialTime || 0);
  const [duration, setDuration] = useState<number>(activeVideo?.duration || 0);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);

  // Opciones visuales
  const [showVideoRings, setShowVideoRings] = useState<boolean>(true);
  const [showThreeZonesOnPitch, setShowThreeZonesOnPitch] = useState<boolean>(true);
  const [showTurnoverPinsOnPitch, setShowTurnoverPinsOnPitch] = useState<boolean>(true);
  const [statsScope, setStatsScope] = useState<'at_moment' | 'full_video'>('at_moment');
  const [zoneListFilter, setZoneListFilter] = useState<'all' | PitchZoneIndex>('all');

  // Eventos manuales complementarios (por si el analista registra o ajusta una pérdida/recuperación)
  const [manualTurnovers, setManualTurnovers] = useState<ZoneTurnoverEvent[]>([]);

  // Motor CV y estado de escaneo de vídeo completo
  const engineRef = useRef<PitchAnalyticsEngine | null>(null);
  const [analysisTick, setAnalysisTick] = useState<number>(0);
  const [maxAnalyzedTime, setMaxAnalyzedTime] = useState<number>(0);
  const [isScanningFullVideo, setIsScanningFullVideo] = useState<boolean>(false);
  const [scanProgressPct, setScanProgressPct] = useState<number>(0);
  const scanCancelRef = useRef<boolean>(false);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'idle' | 'saving' | 'synced' | 'needs_sql'>('idle');

  // Guardar análisis actual de Pitch Replay + 3 Zonas + Equipación en Supabase
  const saveAnalysisToSupabase = useCallback(
    async (silent = false) => {
      if (!kitConfig.confirmed || !projectId) return;
      const vidId = activeVideo?.id || 'default-video';
      const vidName = activeVideo?.name || 'Vídeo del partido';
      const engine = engineRef.current;
      const fullView = engine
        ? engine.getInstantView(
            Math.max(duration, maxAnalyzedTime),
            kitConfig.attackDirection,
            manualTurnovers,
            'full_video'
          )
        : null;
      const persisted = engine
        ? engine.exportPersistedData()
        : { snapshots: [], disputes: [], turnovers: [], stateSegments: [] };

      setCloudSyncStatus('saving');
      try {
        const recordId = `${projectId}::${vidId}`;
        const z1 = fullView?.zones.find((z) => z.zone === 1);
        const z2 = fullView?.zones.find((z) => z.zone === 2);
        const z3 = fullView?.zones.find((z) => z.zone === 3);

        const payload = {
          id: recordId,
          project_id: projectId,
          video_id: vidId,
          video_name: vidName,
          duration_sec: Number((duration || maxAnalyzedTime || 0).toFixed(2)),
          kit_config: kitConfig,
          our_team_color: kitConfig.ourColorName || '',
          rival_team_color: kitConfig.rivalColorName || '',
          attack_direction: kitConfig.attackDirection,
          our_possession_sec: Number((fullView?.ourPossessionSec || 0).toFixed(2)),
          rival_possession_sec: Number((fullView?.rivalPossessionSec || 0).toFixed(2)),
          pause_sec: Number((fullView?.pauseSec || 0).toFixed(2)),
          divided_sec: Number((fullView?.dividedSec || 0).toFixed(2)),
          our_passes: fullView?.ourPasses || 0,
          rival_passes: fullView?.rivalPasses || 0,
          our_duels_won: fullView?.ourDuelsWon || 0,
          rival_duels_won: fullView?.rivalDuelsWon || 0,
          our_recoveries: fullView?.ourRecoveries || 0,
          rival_recoveries: fullView?.rivalRecoveries || 0,
          our_losses: fullView?.ourLosses || 0,
          rival_losses: fullView?.rivalLosses || 0,
          zone_1_losses: z1?.losses || 0,
          zone_1_recoveries: z1?.recoveries || 0,
          zone_2_losses: z2?.losses || 0,
          zone_2_recoveries: z2?.recoveries || 0,
          zone_3_losses: z3?.losses || 0,
          zone_3_recoveries: z3?.recoveries || 0,
          most_losses_zone: fullView?.mostLossesZone?.zone ?? null,
          most_recoveries_zone: fullView?.mostRecoveriesZone?.zone ?? null,
          snapshots: persisted.snapshots,
          disputes: persisted.disputes,
          turnovers: persisted.turnovers,
          manual_turnovers: manualTurnovers,
          state_segments: persisted.stateSegments,
          updated_at: new Date().toISOString(),
        };

        const { error } = await supabase
          .from('seneca_pitch_replay_analyses')
          .upsert(payload, { onConflict: 'id' });

        if (error) {
          setCloudSyncStatus('needs_sql');
          if (!silent) {
            notify('Ejecuta el SQL en Supabase para habilitar el guardado en la nube de Pitch Replay');
          }
          return;
        }

        // Actualizar también la configuración rápida de camiseta en seneca_projects (best-effort)
        await supabase
          .from('seneca_projects')
          .update({ pitch_replay_config: kitConfig })
          .eq('id', projectId);

        setCloudSyncStatus('synced');
        if (!silent) {
          notify('Análisis de Pitch Replay y 3 zonas guardado en Supabase');
        }
      } catch {
        setCloudSyncStatus('needs_sql');
        if (!silent) {
          notify('No se pudo conectar con Supabase (datos guardados en local)');
        }
      }
    },
    [activeVideo?.id, activeVideo?.name, duration, kitConfig, manualTurnovers, maxAnalyzedTime, notify, projectId]
  );

  // Cargar análisis previamente guardado en Supabase al abrir el partido / vídeo
  useEffect(() => {
    if (!projectId || !activeVideo?.id) return;
    let cancelled = false;

    const loadFromSupabase = async () => {
      try {
        const { data, error } = await supabase
          .from('seneca_pitch_replay_analyses')
          .select('*')
          .eq('project_id', projectId)
          .eq('video_id', activeVideo.id)
          .maybeSingle();

        if (cancelled) return;
        if (error) {
          setCloudSyncStatus('needs_sql');
          return;
        }
        if (!data) {
          setCloudSyncStatus('idle');
          return;
        }

        const loadedKit: TeamKitConfig | null =
          data.kit_config && typeof data.kit_config === 'object' && data.kit_config.ourColorId
            ? { ...data.kit_config, confirmed: true }
            : null;

        if (loadedKit) {
          setKitConfig(loadedKit);
          setShowKitModal(false);
          const eng = new PitchAnalyticsEngine(loadedKit);
          eng.hydratePersistedData({
            snapshots: Array.isArray(data.snapshots) ? data.snapshots : [],
            disputes: Array.isArray(data.disputes) ? data.disputes : [],
            turnovers: Array.isArray(data.turnovers) ? data.turnovers : [],
            stateSegments: Array.isArray(data.state_segments) ? data.state_segments : [],
          });
          engineRef.current = eng;
          setMaxAnalyzedTime(eng.getMaxAnalyzedTime());
          setManualTurnovers(Array.isArray(data.manual_turnovers) ? data.manual_turnovers : []);
          setAnalysisTick((v) => v + 1);
          setCloudSyncStatus('synced');
          notify('Análisis de Pitch Replay cargado desde Supabase');
        }
      } catch {
        // Ignorar sin interrumpir el uso local
      }
    };

    loadFromSupabase();
    return () => {
      cancelled = true;
    };
  }, [projectId, activeVideo?.id, notify]);

  // Guardar configuración de equipación
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KIT_KEY, JSON.stringify(kitConfig));
    } catch {
      //
    }
  }, [kitConfig]);

  // Inicializar o actualizar el motor cuando cambia el vídeo o la equipación confirmada
  useEffect(() => {
    if (!kitConfig.confirmed || !kitConfig.ourColorId) return;
    if (!engineRef.current) {
      engineRef.current = new PitchAnalyticsEngine(kitConfig);
    } else {
      engineRef.current.updateKitConfig(kitConfig, false);
    }
  }, [kitConfig]);

  // Resetear análisis cuando cambia el vídeo activo
  useEffect(() => {
    scanCancelRef.current = true;
    setIsScanningFullVideo(false);
    setScanProgressPct(0);
    setManualTurnovers([]);
    setCurrentTime(0);
    setMaxAnalyzedTime(0);
    if (engineRef.current) {
      engineRef.current.reset();
    }
    setAnalysisTick((t) => t + 1);
  }, [activeVideoId]);

  // Cancelar escaneo si el componente se desmonta
  useEffect(() => {
    return () => {
      scanCancelRef.current = true;
    };
  }, []);

  // Vista instantánea de estadísticas en el momento actual del vídeo
  const instantView: InstantAnalysisView = useMemo(() => {
    void analysisTick;
    if (!engineRef.current || !kitConfig.confirmed) {
      const emptyZones = [1, 2, 3].map((z) => {
        const lbl = getZoneLabel(z as PitchZoneIndex);
        return {
          zone: z as PitchZoneIndex,
          name: lbl.name,
          shortName: lbl.shortName,
          losses: 0,
          recoveries: 0,
          lossesPct: 0,
          recoveriesPct: 0,
        };
      }) as InstantAnalysisView['zones'];
      return {
        time: currentTime,
        hasData: false,
        snapshot: null,
        ourPossessionPct: 50,
        rivalPossessionPct: 50,
        ourPossessionSec: 0,
        rivalPossessionSec: 0,
        pauseSec: 0,
        dividedSec: 0,
        analyzedSpanSec: 0,
        ourPasses: 0,
        rivalPasses: 0,
        ourDuelsWon: 0,
        rivalDuelsWon: 0,
        ourRecoveries: 0,
        rivalRecoveries: 0,
        ourLosses: 0,
        rivalLosses: 0,
        ballState: 'before_kickoff',
        recentDisputes: [],
        turnoversUpToTime: [],
        zones: emptyZones,
        mostLossesZone: null,
        mostRecoveriesZone: null,
        stateSegments: [],
      };
    }

    return engineRef.current.getInstantView(
      currentTime,
      kitConfig.attackDirection,
      manualTurnovers,
      statsScope
    );
  }, [analysisTick, currentTime, kitConfig.confirmed, kitConfig.attackDirection, manualTurnovers, statsScope]);

  // Dibujar anillos de detección sobre el vídeo
  const drawVideoOverlay = useCallback(
    (snap: PitchFrameSnapshot | null) => {
      const canvas = videoOverlayCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      if (!showVideoRings || !snap || !kitConfig.confirmed) return;

      for (const p of snap.players) {
        const cx = p.videoX * w;
        const cy = p.videoY * h;
        const rx = Math.max(14, Math.min(34, p.videoW * w * 0.72));
        const ry = rx * 0.36;

        let stroke = kitConfig.ourColorHex;
        let glow = kitConfig.ourColorHex;
        if (p.role === 'rival') {
          stroke = kitConfig.rivalColorHex;
          glow = kitConfig.rivalColorHex;
        } else if (p.role === 'goalkeeper') {
          stroke = '#10b981';
          glow = '#10b981';
        } else if (p.role === 'referee') {
          stroke = '#cbd5e1';
          glow = '#0f172a';
        }

        ctx.save();
        // Sombra suave bajo el anillo
        ctx.beginPath();
        ctx.ellipse(cx, cy + 2, rx + 2, ry + 1.5, 0, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(0,0,0,0.55)';
        ctx.lineWidth = 4;
        ctx.stroke();

        // Anillo principal estilo Veo Pitch Replay
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.strokeStyle = stroke;
        ctx.lineWidth = p.role === 'referee' ? 2 : 2.8;
        ctx.stroke();

        if (p.role === 'referee') {
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx - 2, Math.max(2, ry - 1), 0, 0, Math.PI * 2);
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 2;
          ctx.stroke();
        } else {
          ctx.fillStyle = `${glow}22`;
          ctx.fill();
        }
        ctx.restore();
      }

      // Halo del balón sobre el vídeo
      if (snap.ball.visible) {
        const bx = snap.ball.videoX * w;
        const by = snap.ball.videoY * h;
        ctx.save();
        ctx.beginPath();
        ctx.arc(bx, by, 10, 0, Math.PI * 2);
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
        ctx.fill();
        ctx.restore();
      }
    },
    [kitConfig.confirmed, kitConfig.ourColorHex, kitConfig.rivalColorHex, showVideoRings]
  );

  // Dibujar el campo 2D Pitch Replay + División en 3 Zonas + Posiciones + Pérdidas/Recuperaciones
  const drawPitchReplay2D = useCallback(
    (view: InstantAnalysisView) => {
      const canvas = pitchCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const W = canvas.width;
      const H = canvas.height;
      const padX = 24;
      const padY = 24;
      const pitchW = W - padX * 2;
      const pitchH = H - padY * 2;

      // Fondo exterior oscuro elegante
      ctx.fillStyle = '#0e2c2a';
      ctx.fillRect(0, 0, W, H);

      // Césped base verde-petróleo estilo Veo Pitch Replay
      ctx.fillStyle = '#184b46';
      ctx.fillRect(padX, padY, pitchW, pitchH);

      // Encuadre iluminado de la cámara (FOV)
      const fov = view.snapshot?.cameraFov || {
        topLeftX: 0.22,
        topRightX: 0.92,
        bottomLeftX: 0.14,
        bottomRightX: 0.86,
      };
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(padX + fov.topLeftX * pitchW, padY);
      ctx.lineTo(padX + fov.topRightX * pitchW, padY);
      ctx.lineTo(padX + fov.bottomRightX * pitchW, padY + pitchH);
      ctx.lineTo(padX + fov.bottomLeftX * pitchW, padY + pitchH);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      // ============================================================
      // DIVISIÓN DEL CAMPO EN 3 ZONAS (TERCIOS) + DESTACADO PÉRDIDAS/RECUPERACIONES
      // ============================================================
      if (showThreeZonesOnPitch) {
        const thirdW = pitchW / 3;
        const zoneOrder: PitchZoneIndex[] =
          kitConfig.attackDirection === 'left_to_right' ? [1, 2, 3] : [3, 2, 1];

        zoneOrder.forEach((zoneId, colIdx) => {
          const zx = padX + colIdx * thirdW;
          const zStats = view.zones.find((z) => z.zone === zoneId)!;
          const isMostLosses = view.mostLossesZone?.zone === zoneId && zStats.losses > 0;
          const isMostRecs = view.mostRecoveriesZone?.zone === zoneId && zStats.recoveries > 0;

          // Sombreado sutil de zona destacada
          if (isMostLosses && isMostRecs) {
            const grad = ctx.createLinearGradient(zx, padY, zx, padY + pitchH);
            grad.addColorStop(0, 'rgba(244, 63, 94, 0.16)');
            grad.addColorStop(1, 'rgba(16, 185, 129, 0.16)');
            ctx.fillStyle = grad;
            ctx.fillRect(zx, padY, thirdW, pitchH);
          } else if (isMostLosses) {
            ctx.fillStyle = 'rgba(244, 63, 94, 0.15)';
            ctx.fillRect(zx, padY, thirdW, pitchH);
          } else if (isMostRecs) {
            ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
            ctx.fillRect(zx, padY, thirdW, pitchH);
          }

          // Etiqueta superior de zona
          ctx.save();
          ctx.fillStyle = 'rgba(7, 22, 24, 0.72)';
          ctx.fillRect(zx + 6, padY + 6, thirdW - 12, 22);
          ctx.font = '700 11px "Barlow Condensed", Inter, sans-serif';
          ctx.fillStyle = '#e2e8f0';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`ZONA ${zoneId} · ${zStats.shortName.toUpperCase()}`, zx + thirdW / 2, padY + 17);

          // Insignia de alerta / liderazgo en cada zona
          let badgeY = padY + 34;
          if (isMostLosses) {
            ctx.fillStyle = 'rgba(225, 29, 72, 0.9)';
            ctx.fillRect(zx + 8, badgeY, thirdW - 16, 17);
            ctx.font = '800 10px "Barlow Condensed", Inter, sans-serif';
            ctx.fillStyle = '#ffffff';
            ctx.fillText(`▲ + PÉRDIDAS (${zStats.losses})`, zx + thirdW / 2, badgeY + 8.5);
            badgeY += 20;
          }
          if (isMostRecs) {
            ctx.fillStyle = 'rgba(16, 185, 129, 0.92)';
            ctx.fillRect(zx + 8, badgeY, thirdW - 16, 17);
            ctx.font = '800 10px "Barlow Condensed", Inter, sans-serif';
            ctx.fillStyle = '#042f2e';
            ctx.fillText(`★ + RECUPERACIONES (${zStats.recoveries})`, zx + thirdW / 2, badgeY + 8.5);
          }

          // Contador inferior de pérdidas y recuperaciones en la zona
          ctx.fillStyle = 'rgba(7, 22, 24, 0.78)';
          ctx.fillRect(zx + 6, padY + pitchH - 26, thirdW - 12, 20);
          ctx.font = '700 11px Inter, sans-serif';
          ctx.textAlign = 'left';
          ctx.fillStyle = '#fb7185';
          ctx.fillText(`P: ${zStats.losses}`, zx + 14, padY + pitchH - 16);
          ctx.textAlign = 'right';
          ctx.fillStyle = '#34d399';
          ctx.fillText(`R: ${zStats.recoveries}`, zx + thirdW - 14, padY + pitchH - 16);
          ctx.restore();
        });

        // Líneas divisorias verticales discontinuas de las 3 zonas
        ctx.save();
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = 'rgba(245, 184, 0, 0.65)';
        ctx.lineWidth = 1.6;
        for (let i = 1; i <= 2; i++) {
          const lx = padX + thirdW * i;
          ctx.beginPath();
          ctx.moveTo(lx, padY);
          ctx.lineTo(lx, padY + pitchH);
          ctx.stroke();
        }
        ctx.restore();
      }

      // ============================================================
      // LÍNEAS REGLAMENTARIAS DEL CAMPO DE FÚTBOL
      // ============================================================
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 1.5;

      // Perímetro
      ctx.strokeRect(padX, padY, pitchW, pitchH);

      // Línea de medio campo
      const midX = padX + pitchW / 2;
      const midY = padY + pitchH / 2;
      ctx.beginPath();
      ctx.moveTo(midX, padY);
      ctx.lineTo(midX, padY + pitchH);
      ctx.stroke();

      // Círculo central y punto de saque
      const centerR = pitchH * 0.16;
      ctx.beginPath();
      ctx.arc(midX, midY, centerR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(midX, midY, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fill();

      // Áreas grandes y pequeñas (izquierda y derecha)
      const penW = pitchW * 0.16;
      const penH = pitchH * 0.56;
      const penY = midY - penH / 2;
      const goalBoxW = pitchW * 0.055;
      const goalBoxH = pitchH * 0.26;
      const goalBoxY = midY - goalBoxH / 2;

      // Izquierda
      ctx.strokeRect(padX, penY, penW, penH);
      ctx.strokeRect(padX, goalBoxY, goalBoxW, goalBoxH);
      ctx.beginPath();
      ctx.arc(padX + pitchW * 0.11, midY, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(padX + pitchW * 0.11, midY, centerR * 0.85, -0.68, 0.68);
      ctx.stroke();

      // Derecha
      ctx.strokeRect(padX + pitchW - penW, penY, penW, penH);
      ctx.strokeRect(padX + pitchW - goalBoxW, goalBoxY, goalBoxW, goalBoxH);
      ctx.beginPath();
      ctx.arc(padX + pitchW * 0.89, midY, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(padX + pitchW * 0.89, midY, centerR * 0.85, Math.PI - 0.68, Math.PI + 0.68);
      ctx.stroke();

      // Flecha discreta de sentido de ataque de nuestro equipo
      ctx.fillStyle = 'rgba(245, 184, 0, 0.78)';
      ctx.font = '700 10px "Barlow Condensed", Inter, sans-serif';
      ctx.textAlign = 'center';
      const dirText =
        kitConfig.attackDirection === 'left_to_right'
          ? `ATAQUE ${kitConfig.ourTeamName.toUpperCase()}  ➔`
          : `⬅  ATAQUE ${kitConfig.ourTeamName.toUpperCase()}`;
      ctx.fillText(dirText, midX, padY - 8);
      ctx.restore();

      // ============================================================
      // PUNTOS HISTÓRICOS DE PÉRDIDAS (✕) Y RECUPERACIONES (●) HASTA ESTE INSTANTE
      // ============================================================
      if (showTurnoverPinsOnPitch && view.turnoversUpToTime.length > 0) {
        for (const ev of view.turnoversUpToTime) {
          const ex = padX + ev.pitchX * pitchW;
          const ey = padY + ev.pitchY * pitchH;
          ctx.save();
          if (ev.type === 'loss') {
            ctx.strokeStyle = '#fb7185';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(ex - 4.5, ey - 4.5);
            ctx.lineTo(ex + 4.5, ey + 4.5);
            ctx.moveTo(ex + 4.5, ey - 4.5);
            ctx.lineTo(ex - 4.5, ey + 4.5);
            ctx.stroke();
          } else {
            ctx.beginPath();
            ctx.arc(ex, ey, 4.5, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(52, 211, 153, 0.35)';
            ctx.fill();
            ctx.strokeStyle = '#34d399';
            ctx.lineWidth = 2;
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // ============================================================
      // JUGADORES EN VIVO SOBRE EL CAMPO 2D
      // ============================================================
      if (view.snapshot) {
        const ourIsLight =
          kitConfig.ourColorId === 'blanco' ||
          kitConfig.ourColorId === 'amarillo' ||
          kitConfig.ourColorId === 'celeste';
        const rivalIsLight =
          kitConfig.rivalColorId === 'blanco' ||
          kitConfig.rivalColorId === 'amarillo' ||
          kitConfig.rivalColorId === 'celeste';

        for (const p of view.snapshot.players) {
          const px = padX + p.pitchX * pitchW;
          const py = padY + p.pitchY * pitchH;

          ctx.save();
          // Sombra
          ctx.beginPath();
          ctx.arc(px, py + 1.5, 8.5, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(0,0,0,0.4)';
          ctx.fill();

          if (p.role === 'referee') {
            ctx.beginPath();
            ctx.arc(px, py, 7, 0, Math.PI * 2);
            ctx.fillStyle = '#0f172a';
            ctx.fill();
            ctx.strokeStyle = '#e2e8f0';
            ctx.lineWidth = 1.6;
            ctx.stroke();
          } else if (p.role === 'goalkeeper') {
            ctx.beginPath();
            ctx.arc(px, py, 7.8, 0, Math.PI * 2);
            ctx.fillStyle = '#10b981';
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.4;
            ctx.stroke();
          } else {
            const fill = p.role === 'our' ? kitConfig.ourColorHex : kitConfig.rivalColorHex;
            const textColor =
              p.role === 'our'
                ? ourIsLight
                  ? '#0f172a'
                  : '#ffffff'
                : rivalIsLight
                ? '#0f172a'
                : '#ffffff';

            ctx.beginPath();
            ctx.arc(px, py, 8.2, 0, Math.PI * 2);
            ctx.fillStyle = fill;
            ctx.fill();
            ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
            ctx.lineWidth = 1.2;
            ctx.stroke();

            ctx.fillStyle = textColor;
            ctx.font = '700 9px Inter, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(p.id), px, py + 0.5);
          }
          ctx.restore();
        }

        // BALÓN (Amarillo brillante con borde oscuro)
        const bx = padX + view.snapshot.ball.pitchX * pitchW;
        const by = padY + view.snapshot.ball.pitchY * pitchH;
        ctx.save();
        ctx.beginPath();
        ctx.arc(bx, by, 7.5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(250, 204, 21, 0.28)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(bx, by, 4.8, 0, Math.PI * 2);
        ctx.fillStyle = '#facc15';
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.restore();
      }
    },
    [
      kitConfig.attackDirection,
      kitConfig.ourColorHex,
      kitConfig.ourColorId,
      kitConfig.ourTeamName,
      kitConfig.rivalColorHex,
      kitConfig.rivalColorId,
      showThreeZonesOnPitch,
      showTurnoverPinsOnPitch,
    ]
  );

  // Redibujar ambos canvas cuando cambie la vista
  useEffect(() => {
    drawVideoOverlay(instantView.snapshot);
    drawPitchReplay2D(instantView);
  }, [instantView, drawVideoOverlay, drawPitchReplay2D]);

  // Bucle de análisis en tiempo real mientras se reproduce el vídeo
  useEffect(() => {
    if (!kitConfig.confirmed || !activeVideo) return;
    let rafId = 0;

    const tick = () => {
      const vid = videoRef.current;
      if (vid && vid.readyState >= 2 && engineRef.current) {
        const t = vid.currentTime;
        setCurrentTime(t);
        if (!vid.paused && !isScanningFullVideo) {
          engineRef.current.processVideoFrame(vid, t, false);
          setMaxAnalyzedTime(engineRef.current.getMaxAnalyzedTime());
          setAnalysisTick((v) => v + 1);
        }
      }
      if (isPlaying) {
        rafId = requestAnimationFrame(tick);
      }
    };

    if (isPlaying) {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isPlaying, kitConfig.confirmed, activeVideo, isScanningFullVideo]);

  // Analizar un único fotograma cuando el usuario pausa o salta a un instante
  const analyzeCurrentFrameIfNeeded = useCallback(
    (time: number) => {
      const vid = videoRef.current;
      if (!vid || vid.readyState < 2 || !kitConfig.confirmed || !engineRef.current) return;
      if (isScanningFullVideo) return;
      // Si el usuario hace seek más allá de lo analizado, hacemos detección instantánea visual
      const isAhead = time > engineRef.current.getMaxAnalyzedTime() + 0.35;
      engineRef.current.processVideoFrame(vid, time, isAhead && engineRef.current.snapshots.length > 0);
      setMaxAnalyzedTime(engineRef.current.getMaxAnalyzedTime());
      setAnalysisTick((v) => v + 1);
    },
    [kitConfig.confirmed, isScanningFullVideo]
  );

  // Escaneo automático completo del vídeo en segundo plano (clon <video> oculto)
  const runFullVideoScan = useCallback(async () => {
    if (!activeVideo || !kitConfig.confirmed) {
      notify('Confirma primero el color de la camiseta de tu equipo');
      return;
    }
    if (isScanningFullVideo) return;

    scanCancelRef.current = false;
    setIsScanningFullVideo(true);
    setScanProgressPct(0);

    // Pausar el reproductor visible mientras se escanea para máximo rendimiento
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
    }

    const engine = new PitchAnalyticsEngine(kitConfig);
    engineRef.current = engine;

    const hiddenVid = document.createElement('video');
    hiddenVid.src = activeVideo.url;
    hiddenVid.muted = true;
    hiddenVid.playsInline = true;
    hiddenVid.preload = 'auto';

    const waitForEvent = (el: HTMLVideoElement, evt: string) =>
      new Promise<void>((resolve, reject) => {
        const onOk = () => {
          cleanup();
          resolve();
        };
        const onErr = () => {
          cleanup();
          reject(new Error('Error cargando fotograma'));
        };
        const cleanup = () => {
          el.removeEventListener(evt, onOk);
          el.removeEventListener('error', onErr);
        };
        el.addEventListener(evt, onOk, { once: true });
        el.addEventListener('error', onErr, { once: true });
      });

    try {
      await waitForEvent(hiddenVid, 'loadeddata');
      const totalDur = isFinite(hiddenVid.duration) && hiddenVid.duration > 0 ? hiddenVid.duration : duration || 10;
      setDuration(totalDur);

      // Paso adaptativo: 0.25s para vídeos cortos (<3 min), hasta 0.5s para partidos largos
      const step = totalDur <= 180 ? 0.25 : totalDur <= 900 ? 0.4 : 0.6;
      let t = 0;

      while (t <= totalDur && !scanCancelRef.current) {
        hiddenVid.currentTime = Math.min(totalDur - 0.02, t);
        await waitForEvent(hiddenVid, 'seeked');
        engine.processVideoFrame(hiddenVid, t, false);
        const pct = Math.min(100, Math.round((t / Math.max(0.1, totalDur)) * 100));
        setScanProgressPct(pct);
        setMaxAnalyzedTime(t);

        // Refrescar UI periódicamente para feedback fluido
        if (Math.round(t / step) % 4 === 0) {
          setAnalysisTick((v) => v + 1);
          await new Promise((r) => setTimeout(r, 0));
        }
        t += step;
      }

      if (!scanCancelRef.current) {
        setScanProgressPct(100);
        setMaxAnalyzedTime(totalDur);
        setAnalysisTick((v) => v + 1);
        notify('Análisis completo del vídeo finalizado: ya puedes ver los datos en cualquier instante');
        setTimeout(() => {
          saveAnalysisToSupabase(true);
        }, 120);
      } else {
        notify('Escaneo detenido (se conservan los datos analizados hasta ahora)');
      }
    } catch {
      notify('No se pudo completar el escaneo rápido. Puedes reproducir el vídeo para analizarlo en vivo.');
    } finally {
      hiddenVid.src = '';
      setIsScanningFullVideo(false);
    }
  }, [activeVideo, duration, isScanningFullVideo, kitConfig, notify]);

  // Selección de preset de color
  const selectPresetColor = (team: 'our' | 'rival', presetId: string) => {
    const preset = TEAM_COLOR_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setKitConfig((prev) => {
      if (team === 'our') {
        // Si el rival tenía el mismo color, cambiar automáticamente al rival para mantener contraste
        const rivalNeedsChange = prev.rivalColorId === preset.id;
        const fallbackRival =
          preset.id === 'blanco'
            ? TEAM_COLOR_PRESETS.find((p) => p.id === 'rojo')!
            : TEAM_COLOR_PRESETS.find((p) => p.id === 'blanco')!;
        return {
          ...prev,
          ourColorId: preset.id,
          ourColorName: preset.name,
          ourColorPlural: preset.pluralLabel,
          ourColorHex: preset.hex,
          ourSampledRgb: undefined,
          ...(rivalNeedsChange
            ? {
                rivalColorId: fallbackRival.id,
                rivalColorName: fallbackRival.name,
                rivalColorPlural: fallbackRival.pluralLabel,
                rivalColorHex: fallbackRival.hex,
                rivalSampledRgb: undefined,
              }
            : {}),
        };
      }
      return {
        ...prev,
        rivalColorId: preset.id,
        rivalColorName: preset.name,
        rivalColorPlural: preset.pluralLabel,
        rivalColorHex: preset.hex,
        rivalSampledRgb: undefined,
      };
    });
  };

  // Selección de color personalizado (hex picker)
  const selectCustomHex = (team: 'our' | 'rival', hex: string) => {
    const rgb = hexToRgb(hex);
    const closest = findClosestPreset(rgb);
    setKitConfig((prev) =>
      team === 'our'
        ? {
            ...prev,
            ourColorId: closest.id,
            ourColorName: closest.name,
            ourColorPlural: closest.pluralLabel,
            ourColorHex: hex,
            ourSampledRgb: rgb,
          }
        : {
            ...prev,
            rivalColorId: closest.id,
            rivalColorName: closest.name,
            rivalColorPlural: closest.pluralLabel,
            rivalColorHex: hex,
            rivalSampledRgb: rgb,
          }
    );
  };

  // Cuentagotas haciendo clic directamente sobre el vídeo (con compensación exacta de object-contain)
  const handleVideoClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const vid = videoRef.current;
    if (!vid) return;

    if (eyedropperTarget) {
      const rect = e.currentTarget.getBoundingClientRect();
      const vw = vid.videoWidth || 16;
      const vh = vid.videoHeight || 9;
      const videoAspect = vw / vh;
      const boxAspect = rect.width / Math.max(1, rect.height);
      let renderW = rect.width;
      let renderH = rect.height;
      let offsetX = 0;
      let offsetY = 0;
      if (boxAspect > videoAspect) {
        renderW = rect.height * videoAspect;
        offsetX = (rect.width - renderW) / 2;
      } else {
        renderH = rect.width / videoAspect;
        offsetY = (rect.height - renderH) / 2;
      }
      const normX = Math.max(0, Math.min(1, (e.clientX - rect.left - offsetX) / Math.max(1, renderW)));
      const normY = Math.max(0, Math.min(1, (e.clientY - rect.top - offsetY) / Math.max(1, renderH)));
      const rgb = sampleJerseyColorFromVideo(vid, normX, normY);
      if (rgb) {
        const hex = rgbToHex(rgb);
        const closest = findClosestPreset(rgb);
        setKitConfig((prev) =>
          eyedropperTarget === 'our'
            ? {
                ...prev,
                ourColorId: closest.id,
                ourColorName: closest.name,
                ourColorPlural: closest.pluralLabel,
                ourColorHex: hex,
                ourSampledRgb: rgb,
              }
            : {
                ...prev,
                rivalColorId: closest.id,
                rivalColorName: closest.name,
                rivalColorPlural: closest.pluralLabel,
                rivalColorHex: hex,
                rivalSampledRgb: rgb,
              }
        );
        notify(
          `Color capturado del vídeo para ${
            eyedropperTarget === 'our' ? kitConfig.ourTeamName : kitConfig.rivalTeamName
          }: ${closest.name} (${hex})`
        );
      }
      setEyedropperTarget(null);
      return;
    }

    togglePlay();
  };

  const confirmKitConfiguration = () => {
    if (!kitConfig.ourColorId) {
      notify('Debes seleccionar primero el color de la camiseta de nuestro equipo');
      return;
    }
    const confirmedConfig: TeamKitConfig = { ...kitConfig, confirmed: true };
    setKitConfig(confirmedConfig);
    setShowKitModal(false);
    setEyedropperTarget(null);

    engineRef.current = new PitchAnalyticsEngine(confirmedConfig);
    setMaxAnalyzedTime(0);
    setManualTurnovers([]);

    // Analizar inmediatamente el fotograma actual
    setTimeout(() => {
      const vid = videoRef.current;
      if (vid && vid.readyState >= 2 && engineRef.current) {
        engineRef.current.processVideoFrame(vid, vid.currentTime || 0, false);
        setMaxAnalyzedTime(engineRef.current.getMaxAnalyzedTime());
        setAnalysisTick((v) => v + 1);
      }
    }, 60);

    notify(`Equipación confirmada: ${confirmedConfig.ourTeamName} (${confirmedConfig.ourColorName}) vs ${confirmedConfig.rivalTeamName} (${confirmedConfig.rivalColorName})`);
  };

  // Controles de reproducción
  const togglePlay = useCallback(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (!kitConfig.confirmed) {
      setShowKitModal(true);
      notify('Indica primero el color de la camiseta de nuestro equipo para iniciar el análisis');
      return;
    }
    if (vid.paused) {
      vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  }, [kitConfig.confirmed, notify]);

  const seekTo = useCallback(
    (t: number) => {
      const vid = videoRef.current;
      const clamped = Math.max(0, Math.min(duration || 9999, t));
      if (vid) {
        vid.currentTime = clamped;
      }
      setCurrentTime(clamped);
      if (onSyncTime) onSyncTime(clamped);
    },
    [duration, onSyncTime]
  );

  // Atajos de teclado propios de Pitch Replay (Espacio = Play/Pausa, Flechas = -2s/+2s)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space' && activeVideo) {
        e.preventDefault();
        togglePlay();
      } else if (e.code === 'ArrowLeft' && activeVideo) {
        e.preventDefault();
        seekTo((videoRef.current?.currentTime || 0) - 2);
      } else if (e.code === 'ArrowRight' && activeVideo) {
        e.preventDefault();
        seekTo((videoRef.current?.currentTime || 0) + 2);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeVideo, seekTo, togglePlay]);

  const handleFlipAttackDirection = () => {
    setKitConfig((prev) => ({
      ...prev,
      attackDirection: prev.attackDirection === 'left_to_right' ? 'right_to_left' : 'left_to_right',
    }));
    notify('Sentido de ataque invertido · Las 3 zonas del campo se han recalculado al instante');
  };

  const handleRegisterManualTurnover = (type: 'loss' | 'recovery') => {
    const ballX = instantView.snapshot?.ball.pitchX ?? 0.5;
    const ballY = instantView.snapshot?.ball.pitchY ?? 0.5;
    const zone = getZoneFromPitchX(ballX, kitConfig.attackDirection);
    const newEv: ZoneTurnoverEvent = {
      id: `manual-${type}-${Date.now()}`,
      timestamp: currentTime,
      type,
      playerNum: instantView.snapshot?.ballCarrierId || 0,
      pitchX: ballX,
      pitchY: ballY,
      manual: true,
    };
    setManualTurnovers((prev) => [...prev, newEv]);
    notify(
      `${type === 'loss' ? 'Pérdida' : 'Recuperación'} registrada en ${getZoneLabel(zone).name} (${formatTimecode(currentTime)})`
    );
  };

  const handleExportTurnoverToBotonera = (ev: ZoneTurnoverEvent & { zone: PitchZoneIndex }) => {
    if (!onSaveClipFromReplay) return;
    const zLbl = getZoneLabel(ev.zone);
    onSaveClipFromReplay({
      name: `${ev.type === 'loss' ? 'Pérdida' : 'Recuperación'} · ${zLbl.name}`,
      category: ev.type === 'loss' ? 'Transición Defensiva' : 'Presión Alta / Robo',
      color: ev.type === 'loss' ? '#cc2016' : '#00838f',
      startTime: Math.max(0, ev.timestamp - 4),
      endTime: Math.min(duration || ev.timestamp + 4, ev.timestamp + 4),
      zone: zLbl.name,
      notes: `Detectado en Pitch Replay (${kitConfig.ourTeamName} · ${kitConfig.ourColorName}) en ${zLbl.name}`,
      descriptors: [ev.type === 'loss' ? 'Pérdida / Fallo' : 'Éxito / Positivo'],
    });
  };

  // Filtrado de lista de pérdidas/recuperaciones por zona
  const visibleTurnovers = useMemo(() => {
    const list =
      zoneListFilter === 'all'
        ? instantView.turnoversUpToTime
        : instantView.turnoversUpToTime.filter((t) => t.zone === zoneListFilter);
    return [...list].reverse();
  }, [instantView.turnoversUpToTime, zoneListFilter]);

  const analyzedPct = duration > 0 ? Math.min(100, (maxAnalyzedTime / duration) * 100) : 0;
  const playheadPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="flex-1 flex flex-col bg-[#081016] text-slate-100 overflow-y-auto min-h-0">
      <input
        ref={uploadInputRef}
        type="file"
        accept="video/*"
        multiple
        className="hidden"
        onChange={(e) => onUploadFiles(e.target.files)}
      />

      {/* =====================================================================
          BARRA SUPERIOR DE CONTROL DE PITCH REPLAY Y EQUIPACIONES
         ===================================================================== */}
      <div className="bg-[#0d1921] border-b border-[#1c3240] px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-1.5">
            <Activity className="w-4 h-4 text-cyan-400" />
            <span className="font-condensed font-black tracking-wider text-sm uppercase text-cyan-300">
              PITCH REPLAY &amp; DATOS EN VIVO
            </span>
          </div>

          <span className="text-slate-600 hidden sm:inline">|</span>

          {/* Indicador de equipación configurada */}
          {kitConfig.confirmed ? (
            <div className="flex items-center gap-2 bg-[#122430] border border-[#234154] rounded px-2.5 py-1 text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-white">
                <span
                  className="w-3 h-3 rounded-full border border-white/50 shadow-sm shrink-0"
                  style={{ backgroundColor: kitConfig.ourColorHex }}
                />
                <span>
                  {kitConfig.ourTeamName} ({kitConfig.ourColorName})
                </span>
              </span>
              <span className="text-slate-500 font-bold">vs</span>
              <span className="flex items-center gap-1.5 text-slate-300">
                <span
                  className="w-3 h-3 rounded-full border border-white/40 shrink-0"
                  style={{ backgroundColor: kitConfig.rivalColorHex }}
                />
                <span>
                  {kitConfig.rivalTeamName} ({kitConfig.rivalColorName})
                </span>
              </span>
              <button
                onClick={() => setShowKitModal((v) => !v)}
                className="ml-1 text-[11px] text-amber-400 hover:text-amber-300 underline font-semibold flex items-center gap-1"
              >
                <Sliders className="w-3 h-3" />
                <span>Cambiar color</span>
              </button>
            </div>
          ) : (
            <button
              onClick={() => setShowKitModal(true)}
              className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded text-xs font-bold flex items-center gap-1.5 animate-pulse"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Indicar color de camiseta (Obligatorio)</span>
            </button>
          )}

          {/* Selector rápido si hay varios vídeos cargados */}
          {videos.length > 1 && (
            <select
              value={activeVideoId || ''}
              onChange={(e) => onSelectVideo(e.target.value)}
              className="bg-[#122430] border border-[#244154] text-xs text-slate-200 rounded px-2 py-1 max-w-[180px] truncate"
            >
              {videos.map((v) => (
                <option key={v.id} value={v.id}>
                  🎥 {v.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Acciones rápidas */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {kitConfig.confirmed && (
            <>
              <button
                onClick={handleFlipAttackDirection}
                className="px-2.5 py-1 bg-[#132633] hover:bg-[#1a3345] border border-[#26465b] text-slate-200 rounded text-xs font-semibold flex items-center gap-1.5 transition"
                title="Cambiar sentido de ataque (invierte Zona 1 Defensiva y Zona 3 Ofensiva)"
              >
                <ArrowLeftRight className="w-3.5 h-3.5 text-amber-400" />
                <span>
                  Ataque: {kitConfig.attackDirection === 'left_to_right' ? 'Izq → Der' : 'Der → Izq'}
                </span>
              </button>

              <button
                onClick={() => setShowVideoRings((v) => !v)}
                className={`px-2 py-1 rounded text-xs font-semibold border flex items-center gap-1 transition ${
                  showVideoRings
                    ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-300'
                    : 'bg-[#12202a] border-slate-700 text-slate-400'
                }`}
              >
                {showVideoRings ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span className="hidden md:inline">Anillos</span>
              </button>

              <button
                onClick={() => setShowThreeZonesOnPitch((v) => !v)}
                className={`px-2 py-1 rounded text-xs font-semibold border flex items-center gap-1 transition ${
                  showThreeZonesOnPitch
                    ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                    : 'bg-[#12202a] border-slate-700 text-slate-400'
                }`}
              >
                <span>3 Zonas</span>
              </button>

              <button
                onClick={() => setShowTurnoverPinsOnPitch((v) => !v)}
                className={`px-2 py-1 rounded text-xs font-semibold border flex items-center gap-1 transition ${
                  showTurnoverPinsOnPitch
                    ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                    : 'bg-[#12202a] border-slate-700 text-slate-400'
                }`}
              >
                <span>Mapa P/R</span>
              </button>

              {/* Botón de escaneo automático de todo el vídeo */}
              {activeVideo && !isScanningFullVideo && (
                <button
                  onClick={runFullVideoScan}
                  className="px-3 py-1 bg-gradient-to-r from-[#cc2016] to-[#e11d48] hover:brightness-110 text-white rounded text-xs font-condensed font-bold uppercase tracking-wider flex items-center gap-1.5 shadow transition"
                  title="Escanea automáticamente todo el vídeo para tener estadísticas y mapa de las 3 zonas disponibles en cualquier segundo"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Analizar vídeo completo</span>
                </button>
              )}

              {isScanningFullVideo && (
                <div className="flex items-center gap-2 bg-rose-950/70 border border-rose-500/60 px-2.5 py-1 rounded text-xs">
                  <RefreshCw className="w-3.5 h-3.5 text-rose-400 animate-spin" />
                  <span className="font-bold text-rose-200">Analizando {scanProgressPct}%</span>
                  <button
                    onClick={() => {
                      scanCancelRef.current = true;
                    }}
                    className="text-rose-300 hover:text-white ml-1"
                    title="Detener análisis"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Botón de guardado / estado en Supabase */}
              <button
                onClick={() => {
                  if (cloudSyncStatus === 'needs_sql' && onOpenSqlModal) {
                    onOpenSqlModal();
                  } else {
                    saveAnalysisToSupabase(false);
                  }
                }}
                className={`px-2.5 py-1 rounded text-xs font-semibold border flex items-center gap-1.5 transition ${
                  cloudSyncStatus === 'synced'
                    ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/25'
                    : cloudSyncStatus === 'needs_sql'
                    ? 'bg-amber-500/15 border-amber-500/50 text-amber-300 hover:bg-amber-500/25'
                    : 'bg-[#132633] border-[#26465b] text-slate-200 hover:bg-[#1a3345]'
                }`}
                title={
                  cloudSyncStatus === 'needs_sql'
                    ? 'Pulsa para copiar el SQL de Supabase y crear la tabla de Pitch Replay'
                    : 'Guardar análisis de Pitch Replay y 3 zonas en Supabase'
                }
              >
                {cloudSyncStatus === 'saving' ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-cyan-400" />
                ) : cloudSyncStatus === 'synced' ? (
                  <Cloud className="w-3.5 h-3.5 text-emerald-400" />
                ) : cloudSyncStatus === 'needs_sql' ? (
                  <CloudOff className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <Save className="w-3.5 h-3.5 text-cyan-400" />
                )}
                <span className="hidden xl:inline">
                  {cloudSyncStatus === 'saving'
                    ? 'Guardando...'
                    : cloudSyncStatus === 'synced'
                    ? 'Guardado Supabase'
                    : cloudSyncStatus === 'needs_sql'
                    ? 'Copiar SQL Supabase'
                    : 'Guardar nube'}
                </span>
              </button>
            </>
          )}

          <button
            onClick={() => uploadInputRef.current?.click()}
            className="px-2.5 py-1 bg-[#182c3a] hover:bg-[#213c4f] border border-[#2c4d63] text-slate-200 rounded text-xs font-semibold flex items-center gap-1.5 transition"
          >
            <Upload className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden sm:inline">Subir vídeo</span>
          </button>
        </div>
      </div>

      {/* =====================================================================
          PANEL OBLIGATORIO DE SELECCIÓN DE COLOR DE CAMISETA (PREVIO AL ANÁLISIS)
         ===================================================================== */}
      {showKitModal && (
        <div className="bg-gradient-to-b from-[#11222e] to-[#0c1821] border-b-2 border-amber-500/60 px-4 py-4 shadow-2xl shrink-0">
          <div className="max-w-6xl mx-auto">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-black uppercase tracking-wider">
                    PASO PREVIO OBLIGATORIO
                  </span>
                  <h2 className="font-condensed font-extrabold text-lg uppercase tracking-wide text-white">
                    Indica el color de la camiseta de nuestro equipo para identificarlo en el vídeo
                  </h2>
                </div>
                <p className="text-xs text-slate-300 mt-1">
                  El sistema utiliza el color de las equipaciones para detectar jugadores en tiempo real, calcular la posesión, pases, disputas y señalar en cuál de las 3 zonas del campo se producen más pérdidas y recuperaciones.
                </p>
              </div>
              {kitConfig.confirmed && (
                <button
                  onClick={() => {
                    setShowKitModal(false);
                    setEyedropperTarget(null);
                  }}
                  className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
              {/* 1. NUESTRO EQUIPO */}
              <div className="bg-[#09131a] border border-cyan-500/40 rounded-lg p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-condensed font-black uppercase tracking-wider text-cyan-300">
                    1. Camiseta de NUESTRO equipo *
                  </span>
                  {kitConfig.ourColorId && (
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-white/10 text-white flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-white/60"
                        style={{ backgroundColor: kitConfig.ourColorHex }}
                      />
                      {kitConfig.ourColorName}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5 mb-2.5">
                  {TEAM_COLOR_PRESETS.map((preset) => {
                    const selected = kitConfig.ourColorId === preset.id && !kitConfig.ourSampledRgb;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => selectPresetColor('our', preset.id)}
                        className={`flex flex-col items-center gap-1 p-1.5 rounded border text-[10px] font-semibold transition ${
                          selected
                            ? 'border-amber-400 bg-amber-400/15 text-amber-200 ring-1 ring-amber-400'
                            : 'border-slate-700/80 bg-[#10202b] text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        <span
                          className="w-5 h-5 rounded-full border border-white/40 shadow"
                          style={{ backgroundColor: preset.hex }}
                        />
                        <span className="truncate w-full text-center">{preset.name}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 pt-1.5 border-t border-slate-800">
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                    <span>Otro:</span>
                    <input
                      type="color"
                      value={kitConfig.ourColorHex}
                      onChange={(e) => selectCustomHex('our', e.target.value)}
                      className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer"
                    />
                  </label>
                  {activeVideo && (
                    <button
                      type="button"
                      onClick={() =>
                        setEyedropperTarget((prev) => (prev === 'our' ? null : 'our'))
                      }
                      className={`ml-auto px-2.5 py-1 rounded text-[11px] font-bold flex items-center gap-1.5 border transition ${
                        eyedropperTarget === 'our'
                          ? 'bg-amber-400 text-slate-950 border-amber-300 animate-pulse'
                          : 'bg-[#132938] hover:bg-[#1a374b] text-cyan-300 border-cyan-500/40'
                      }`}
                    >
                      <Pipette className="w-3.5 h-3.5" />
                      <span>
                        {eyedropperTarget === 'our' ? 'Haz clic en un jugador del vídeo' : 'Cuentagotas vídeo'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* 2. EQUIPO RIVAL */}
              <div className="bg-[#09131a] border border-slate-700/80 rounded-lg p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-condensed font-black uppercase tracking-wider text-slate-300">
                    2. Camiseta del equipo RIVAL
                  </span>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-white/10 text-slate-200 flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-white/60"
                      style={{ backgroundColor: kitConfig.rivalColorHex }}
                    />
                    {kitConfig.rivalColorName}
                  </span>
                </div>

                <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5 mb-2.5">
                  {TEAM_COLOR_PRESETS.map((preset) => {
                    const selected = kitConfig.rivalColorId === preset.id && !kitConfig.rivalSampledRgb;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => selectPresetColor('rival', preset.id)}
                        className={`flex flex-col items-center gap-1 p-1.5 rounded border text-[10px] font-semibold transition ${
                          selected
                            ? 'border-cyan-400 bg-cyan-400/15 text-cyan-200 ring-1 ring-cyan-400'
                            : 'border-slate-700/80 bg-[#10202b] text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        <span
                          className="w-5 h-5 rounded-full border border-white/40 shadow"
                          style={{ backgroundColor: preset.hex }}
                        />
                        <span className="truncate w-full text-center">{preset.name}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 pt-1.5 border-t border-slate-800">
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                    <span>Otro:</span>
                    <input
                      type="color"
                      value={kitConfig.rivalColorHex}
                      onChange={(e) => selectCustomHex('rival', e.target.value)}
                      className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer"
                    />
                  </label>
                  {activeVideo && (
                    <button
                      type="button"
                      onClick={() =>
                        setEyedropperTarget((prev) => (prev === 'rival' ? null : 'rival'))
                      }
                      className={`ml-auto px-2.5 py-1 rounded text-[11px] font-bold flex items-center gap-1.5 border transition ${
                        eyedropperTarget === 'rival'
                          ? 'bg-amber-400 text-slate-950 border-amber-300 animate-pulse'
                          : 'bg-[#132938] hover:bg-[#1a374b] text-slate-200 border-slate-600'
                      }`}
                    >
                      <Pipette className="w-3.5 h-3.5" />
                      <span>
                        {eyedropperTarget === 'rival' ? 'Haz clic en rival del vídeo' : 'Cuentagotas vídeo'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* 3. SENTIDO DE ATAQUE (3 ZONAS) Y CONFIRMACIÓN */}
              <div className="bg-[#09131a] border border-slate-700/80 rounded-lg p-3 flex flex-col justify-between gap-2.5">
                <div>
                  <span className="text-xs font-condensed font-black uppercase tracking-wider text-amber-300 block mb-2">
                    3. Sentido de ataque (División en 3 zonas)
                  </span>

                  <div className="grid grid-cols-1 gap-1.5 mb-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setKitConfig((prev) => ({ ...prev, attackDirection: 'left_to_right' }))
                      }
                      className={`px-3 py-2 rounded border text-left text-xs transition ${
                        kitConfig.attackDirection === 'left_to_right'
                          ? 'bg-emerald-500/15 border-emerald-400 text-white'
                          : 'bg-[#10202b] border-slate-700 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <div className="font-bold flex items-center justify-between">
                        <span>Atacamos hacia la DERECHA (➔)</span>
                        {kitConfig.attackDirection === 'left_to_right' && (
                          <Check className="w-4 h-4 text-emerald-400" />
                        )}
                      </div>
                      <div className="text-[10.5px] text-slate-400 mt-0.5">
                        Zona 1 Defensiva (Izq) · Zona 2 Media · Zona 3 Ofensiva (Der)
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setKitConfig((prev) => ({ ...prev, attackDirection: 'right_to_left' }))
                      }
                      className={`px-3 py-2 rounded border text-left text-xs transition ${
                        kitConfig.attackDirection === 'right_to_left'
                          ? 'bg-emerald-500/15 border-emerald-400 text-white'
                          : 'bg-[#10202b] border-slate-700 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <div className="font-bold flex items-center justify-between">
                        <span>Atacamos hacia la IZQUIERDA (⬅)</span>
                        {kitConfig.attackDirection === 'right_to_left' && (
                          <Check className="w-4 h-4 text-emerald-400" />
                        )}
                      </div>
                      <div className="text-[10.5px] text-slate-400 mt-0.5">
                        Zona 3 Ofensiva (Izq) · Zona 2 Media · Zona 1 Defensiva (Der)
                      </div>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="text"
                      value={kitConfig.ourTeamName}
                      onChange={(e) =>
                        setKitConfig((prev) => ({ ...prev, ourTeamName: e.target.value }))
                      }
                      placeholder="Nuestro equipo"
                      className="bg-[#10202b] border border-slate-700 rounded px-2 py-1 text-xs text-white focus:border-cyan-400 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={kitConfig.rivalTeamName}
                      onChange={(e) =>
                        setKitConfig((prev) => ({ ...prev, rivalTeamName: e.target.value }))
                      }
                      placeholder="Equipo rival"
                      className="bg-[#10202b] border border-slate-700 rounded px-2 py-1 text-xs text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!kitConfig.ourColorId}
                  onClick={confirmKitConfiguration}
                  className="w-full py-2.5 px-4 bg-[#cc2016] hover:bg-[#e11d48] disabled:bg-slate-700 disabled:text-slate-400 text-white font-condensed font-black uppercase tracking-wider text-sm rounded shadow-lg flex items-center justify-center gap-2 transition"
                >
                  <Check className="w-4 h-4" />
                  <span>
                    {kitConfig.ourColorId
                      ? `Confirmar camiseta (${kitConfig.ourColorName}) e iniciar`
                      : 'Selecciona primero el color de nuestra camiseta'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          ESCENARIO PRINCIPAL: VÍDEO CON ANILLOS (IZQ) + PITCH REPLAY 2D 3 ZONAS (DER)
         ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-0 border-b border-[#182d3a] bg-[#060c10]">
        {/* IZQUIERDA: REPRODUCTOR DE VÍDEO + CANVAS DE ANILLOS */}
        <div className="lg:col-span-7 flex flex-col border-b lg:border-b-0 lg:border-r border-[#182d3a]">
          <div
            onClick={handleVideoClick}
            className={`relative w-full aspect-video max-h-[430px] bg-black overflow-hidden select-none ${
              eyedropperTarget ? 'cursor-crosshair ring-2 ring-amber-400' : 'cursor-pointer'
            }`}
          >
            {!activeVideo ? (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 bg-gradient-to-b from-[#0b161f] to-[#060c10]"
              >
                <Film className="w-10 h-10 text-cyan-400 mb-3 opacity-80" />
                <p className="text-sm text-slate-200 font-semibold mb-1">
                  Carga el vídeo del partido para ver Pitch Replay y datos en tiempo real
                </p>
                <p className="text-xs text-slate-400 max-w-md mb-4">
                  Soporta vídeos Veo, grabaciones de cámara elevada o el partido táctico de demostración ({projectName}).
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    onClick={() => uploadInputRef.current?.click()}
                    className="px-4 py-2 bg-[#cc2016] hover:bg-[#a81810] text-white font-condensed font-bold text-sm uppercase tracking-wider rounded shadow"
                  >
                    Subir vídeo del partido
                  </button>
                  <button
                    onClick={onLoadDemoVideo}
                    disabled={isGeneratingDemo}
                    className="px-4 py-2 bg-slate-100 hover:bg-white text-slate-900 font-semibold text-xs rounded shadow disabled:opacity-60"
                  >
                    {isGeneratingDemo ? 'Generando vídeo táctico...' : 'Usar vídeo demo táctico'}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  src={activeVideo.url}
                  muted={isMuted}
                  playsInline
                  className="w-full h-full object-contain block bg-black"
                  onLoadedMetadata={() => {
                    if (videoRef.current) {
                      const d = videoRef.current.duration;
                      setDuration(isFinite(d) ? d : activeVideo.duration || 60);
                      if (
                        videoOverlayCanvasRef.current &&
                        videoRef.current.videoWidth > 0 &&
                        videoRef.current.videoHeight > 0
                      ) {
                        const aspect = videoRef.current.videoWidth / videoRef.current.videoHeight;
                        videoOverlayCanvasRef.current.width = 960;
                        videoOverlayCanvasRef.current.height = Math.round(960 / aspect);
                      }
                      if (initialTime > 0 && initialTime < d) {
                        videoRef.current.currentTime = initialTime;
                      }
                    }
                  }}
                  onLoadedData={() => {
                    if (videoRef.current) {
                      analyzeCurrentFrameIfNeeded(videoRef.current.currentTime);
                    }
                  }}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => {
                    setIsPlaying(false);
                    if (videoRef.current) {
                      analyzeCurrentFrameIfNeeded(videoRef.current.currentTime);
                    }
                  }}
                  onSeeked={() => {
                    if (videoRef.current) {
                      setCurrentTime(videoRef.current.currentTime);
                      analyzeCurrentFrameIfNeeded(videoRef.current.currentTime);
                    }
                  }}
                  onTimeUpdate={() => {
                    if (videoRef.current) {
                      setCurrentTime(videoRef.current.currentTime);
                    }
                  }}
                />

                {/* Canvas de anillos sobre los pies de jugadores y balón */}
                <canvas
                  ref={videoOverlayCanvasRef}
                  width={960}
                  height={540}
                  className="absolute inset-0 w-full h-full object-contain pointer-events-none z-10"
                />

                {/* Aviso flotante en modo Cuentagotas */}
                {eyedropperTarget && (
                  <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 bg-amber-400 text-slate-950 px-3.5 py-1.5 rounded-full text-xs font-extrabold shadow-xl flex items-center gap-2 pointer-events-none">
                    <Pipette className="w-4 h-4" />
                    <span>
                      Haz clic sobre la camiseta de{' '}
                      {eyedropperTarget === 'our' ? kitConfig.ourTeamName : kitConfig.rivalTeamName}
                    </span>
                  </div>
                )}

                {/* Sello sutil en esquina superior izquierda si aún no se confirmó el color */}
                {!kitConfig.confirmed && !eyedropperTarget && (
                  <div className="absolute bottom-3 left-3 z-20 bg-black/80 border border-amber-400/70 text-amber-300 px-3 py-1.5 rounded text-xs font-semibold pointer-events-none">
                    Selecciona arriba el color de la camiseta de nuestro equipo para activar la detección
                  </div>
                )}
              </>
            )}
          </div>

          {/* Barra de controles del reproductor */}
          <div className="bg-[#0a141b] px-3 py-2 border-t border-[#182c38] flex flex-col gap-1.5">
            {/* Barra de progreso interactiva con marcas de pérdidas (rojo) y recuperaciones (verde) */}
            <div
              className="relative h-3 bg-[#152733] rounded-full cursor-pointer group overflow-hidden"
              onClick={(e) => {
                if (!duration) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                seekTo(ratio * duration);
              }}
            >
              {/* Progreso analizado */}
              <div
                className="absolute inset-y-0 left-0 bg-cyan-500/25"
                style={{ width: `${analyzedPct}%` }}
              />
              {/* Progreso reproducido */}
              <div
                className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#cc2016] to-rose-500"
                style={{ width: `${playheadPct}%` }}
              />
              {/* Marcas de pérdidas y recuperaciones en la línea temporal */}
              {duration > 0 &&
                instantView.turnoversUpToTime.map((ev) => (
                  <div
                    key={ev.id}
                    style={{ left: `${Math.min(99, (ev.timestamp / duration) * 100)}%` }}
                    className={`absolute top-0 bottom-0 w-1 ${
                      ev.type === 'loss' ? 'bg-rose-400' : 'bg-emerald-400'
                    }`}
                    title={`${ev.type === 'loss' ? 'Pérdida' : 'Recuperación'} (${formatTimecode(ev.timestamp)})`}
                  />
                ))}
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5">
                <button
                  onClick={togglePlay}
                  disabled={!activeVideo}
                  className="w-8 h-7 rounded bg-[#cc2016] hover:bg-[#e11d48] disabled:opacity-40 text-white flex items-center justify-center transition"
                  title="Reproducir / Pausar"
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
                </button>
                <button
                  onClick={() => seekTo(currentTime - 5)}
                  disabled={!activeVideo}
                  className="px-2 h-7 rounded bg-[#142531] hover:bg-[#1c3445] disabled:opacity-40 text-slate-200 flex items-center gap-1"
                  title="Retroceder 5 segundos"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>-5s</span>
                </button>
                <button
                  onClick={() => seekTo(currentTime + 5)}
                  disabled={!activeVideo}
                  className="px-2 h-7 rounded bg-[#142531] hover:bg-[#1c3445] disabled:opacity-40 text-slate-200 flex items-center gap-1"
                  title="Avanzar 5 segundos"
                >
                  <span>+5s</span>
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono text-[11px] text-slate-300 ml-1">
                  {formatTimecode(currentTime)} / {formatTimecode(duration)}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {[0.5, 1, 1.5, 2].map((rate) => (
                  <button
                    key={rate}
                    onClick={() => {
                      setPlaybackRate(rate);
                      if (videoRef.current) videoRef.current.playbackRate = rate;
                    }}
                    className={`px-1.5 py-0.5 rounded text-[11px] font-bold ${
                      playbackRate === rate
                        ? 'bg-cyan-500 text-slate-950'
                        : 'bg-[#132430] text-slate-400 hover:text-white'
                    }`}
                  >
                    {rate}x
                  </button>
                ))}
                <button
                  onClick={() => setIsMuted((m) => !m)}
                  className="w-7 h-7 rounded bg-[#142531] hover:bg-[#1c3445] text-slate-200 flex items-center justify-center ml-1"
                >
                  {isMuted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* DERECHA: PITCH REPLAY 2D CON DIVISIÓN EN 3 ZONAS EN TIEMPO REAL */}
        <div className="lg:col-span-5 flex flex-col bg-[#0d2624] relative">
          <div className="flex-1 flex items-center justify-center p-2 min-h-[280px]">
            <canvas
              ref={pitchCanvasRef}
              width={560}
              height={370}
              className="w-full h-full max-h-[450px] object-contain rounded border border-[#22504c] shadow-inner"
            />
          </div>
        </div>
      </div>

      {/* =====================================================================
          FRANJA DE LEYENDA (ESTILO PITCH REPLAY DE LA IMAGEN)
         ===================================================================== */}
      <div className="bg-[#09131a] border-b border-[#182d3a] px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="font-condensed font-black tracking-widest text-cyan-300 uppercase">
            PITCH REPLAY
          </span>
          <span className="text-slate-300">Posiciones estimadas</span>
          <span className="text-slate-600">/</span>
          <span className="text-slate-400">
            La zona iluminada indica el encuadre de la cámara · Campo dividido en 3 tercios
          </span>
        </div>

        <div className="flex items-center gap-4 flex-wrap text-xs font-medium">
          <span className="flex items-center gap-1.5 text-white">
            <span
              className="w-3 h-3 rounded-full border border-white/50"
              style={{ backgroundColor: kitConfig.ourColorHex }}
            />
            <span>{kitConfig.ourColorPlural || 'Nuestro equipo'}</span>
          </span>
          <span className="flex items-center gap-1.5 text-slate-200">
            <span
              className="w-3 h-3 rounded-full border border-white/50"
              style={{ backgroundColor: kitConfig.rivalColorHex }}
            />
            <span>{kitConfig.rivalColorPlural || 'Rival'}</span>
          </span>
          <span className="flex items-center gap-1.5 text-slate-200">
            <span className="w-3 h-3 rounded-full bg-emerald-400" />
            <span>Portero</span>
          </span>
          <span className="flex items-center gap-1.5 text-slate-200">
            <span className="w-3 h-3 rounded-full bg-slate-900 border border-slate-300" />
            <span>Árbitro</span>
          </span>
          <span className="flex items-center gap-1.5 text-slate-200">
            <span className="w-3 h-3 rounded-full bg-yellow-400" />
            <span>Balón</span>
          </span>
        </div>
      </div>

      {/* =====================================================================
          PANEL INFERIOR DE 4 TARJETAS EN TIEMPO REAL (CLON DE LA IMAGEN)
          POSESIÓN ESTIMADA · TOTAL DEL CLIP · DISPUTAS · ESTADO DEL BALÓN
         ===================================================================== */}
      <div className="bg-[#0c1a22] border-b border-[#182e3b] px-4 py-3.5">
        <div className="flex items-center justify-between mb-2.5 flex-wrap gap-2">
          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>
              Mostrando datos{' '}
              <strong className="text-white">
                {statsScope === 'at_moment'
                  ? `en este instante (${formatTimecode(currentTime)})`
                  : `acumulados en todo lo analizado (${formatTimecode(maxAnalyzedTime)})`}
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-1 bg-[#081218] border border-[#1d3544] rounded p-0.5 text-[11px]">
            <button
              onClick={() => setStatsScope('at_moment')}
              className={`px-2.5 py-0.5 rounded font-semibold transition ${
                statsScope === 'at_moment'
                  ? 'bg-cyan-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              En este instante
            </button>
            <button
              onClick={() => setStatsScope('full_video')}
              className={`px-2.5 py-0.5 rounded font-semibold transition ${
                statsScope === 'full_video'
                  ? 'bg-cyan-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Total vídeo
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {/* 1. POSESIÓN ESTIMADA */}
          <div className="bg-[#09151d] border border-[#19303f] rounded-lg p-3.5 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-1.5">
              <span className="font-condensed font-extrabold text-xs tracking-wider uppercase text-cyan-300">
                POSESIÓN ESTIMADA
              </span>
              <span className="text-[11px] text-slate-400">
                {Math.round(instantView.analyzedSpanSec)} s de vídeo
              </span>
            </div>

            <div className="flex items-baseline justify-between my-1">
              <span
                className="font-condensed font-black text-3xl leading-none"
                style={{ color: kitConfig.ourColorHex === '#1e293b' ? '#94a3b8' : kitConfig.ourColorHex }}
              >
                {instantView.ourPossessionPct} %
              </span>
              <span
                className="font-condensed font-black text-3xl leading-none"
                style={{ color: kitConfig.rivalColorHex === '#1e293b' ? '#94a3b8' : kitConfig.rivalColorHex }}
              >
                {instantView.rivalPossessionPct} %
              </span>
            </div>

            {/* Barra apilada de posesión */}
            <div className="h-2.5 w-full rounded-full overflow-hidden bg-slate-800 flex my-2">
              <div
                className="h-full transition-all duration-200"
                style={{
                  width: `${instantView.ourPossessionPct}%`,
                  backgroundColor: kitConfig.ourColorHex,
                }}
              />
              <div
                className="h-full transition-all duration-200"
                style={{
                  width: `${instantView.rivalPossessionPct}%`,
                  backgroundColor: kitConfig.rivalColorHex,
                }}
              />
            </div>

            <div className="flex items-center justify-between text-xs font-semibold text-slate-200">
              <span>
                {kitConfig.ourColorPlural || 'Nuestro'}{' '}
                <strong className="font-mono text-white">
                  {formatEsSeconds(instantView.ourPossessionSec)}
                </strong>
              </span>
              <span>
                {kitConfig.rivalColorPlural || 'Rival'}{' '}
                <strong className="font-mono text-white">
                  {formatEsSeconds(instantView.rivalPossessionSec)}
                </strong>
              </span>
            </div>
            <p className="text-[10.5px] text-slate-400 mt-1.5">
              Excluye la pausa y el balón dividido
            </p>
          </div>

          {/* 2. TOTAL DEL CLIP / INSTANTE */}
          <div className="bg-[#09151d] border border-[#19303f] rounded-lg p-3.5">
            <div className="grid grid-cols-12 items-center mb-2 pb-1.5 border-b border-slate-800">
              <span className="col-span-6 font-condensed font-extrabold text-xs tracking-wider uppercase text-cyan-300">
                {statsScope === 'at_moment' ? 'TOTAL EN ESTE MOMENTO' : 'TOTAL DEL VÍDEO'}
              </span>
              <span
                className="col-span-3 text-center text-xs font-bold truncate"
                style={{ color: kitConfig.ourColorHex === '#1e293b' ? '#cbd5e1' : kitConfig.ourColorHex }}
              >
                {kitConfig.ourColorPlural || 'Nuestro'}
              </span>
              <span
                className="col-span-3 text-center text-xs font-bold truncate"
                style={{ color: kitConfig.rivalColorHex === '#1e293b' ? '#cbd5e1' : kitConfig.rivalColorHex }}
              >
                {kitConfig.rivalColorPlural || 'Rival'}
              </span>
            </div>

            <div className="space-y-1.5 text-sm">
              <div className="grid grid-cols-12 items-center">
                <span className="col-span-6 text-slate-200 text-xs font-semibold">Pases completados</span>
                <span
                  className="col-span-3 text-center font-condensed font-black text-xl"
                  style={{ color: kitConfig.ourColorHex === '#1e293b' ? '#e2e8f0' : kitConfig.ourColorHex }}
                >
                  {instantView.ourPasses}
                </span>
                <span
                  className="col-span-3 text-center font-condensed font-black text-xl"
                  style={{ color: kitConfig.rivalColorHex === '#1e293b' ? '#e2e8f0' : kitConfig.rivalColorHex }}
                >
                  {instantView.rivalPasses}
                </span>
              </div>

              <div className="grid grid-cols-12 items-center">
                <span className="col-span-6 text-slate-200 text-xs font-semibold">Duelos ganados</span>
                <span
                  className="col-span-3 text-center font-condensed font-black text-xl"
                  style={{ color: kitConfig.ourColorHex === '#1e293b' ? '#e2e8f0' : kitConfig.ourColorHex }}
                >
                  {instantView.ourDuelsWon}
                </span>
                <span
                  className="col-span-3 text-center font-condensed font-black text-xl"
                  style={{ color: kitConfig.rivalColorHex === '#1e293b' ? '#e2e8f0' : kitConfig.rivalColorHex }}
                >
                  {instantView.rivalDuelsWon}
                </span>
              </div>

              <div className="grid grid-cols-12 items-center">
                <span className="col-span-6 text-emerald-300 text-xs font-semibold">Recuperaciones</span>
                <span
                  className="col-span-3 text-center font-condensed font-black text-xl"
                  style={{ color: kitConfig.ourColorHex === '#1e293b' ? '#e2e8f0' : kitConfig.ourColorHex }}
                >
                  {instantView.ourRecoveries}
                </span>
                <span
                  className="col-span-3 text-center font-condensed font-black text-xl"
                  style={{ color: kitConfig.rivalColorHex === '#1e293b' ? '#e2e8f0' : kitConfig.rivalColorHex }}
                >
                  {instantView.rivalRecoveries}
                </span>
              </div>

              <div className="grid grid-cols-12 items-center pt-0.5 border-t border-slate-800/80">
                <span className="col-span-6 text-rose-300 text-xs font-semibold">Pérdidas</span>
                <span className="col-span-3 text-center font-condensed font-black text-lg text-rose-400">
                  {instantView.ourLosses}
                </span>
                <span className="col-span-3 text-center font-condensed font-black text-lg text-slate-300">
                  {instantView.rivalLosses}
                </span>
              </div>
            </div>
          </div>

          {/* 3. DISPUTAS */}
          <div className="bg-[#09151d] border border-[#19303f] rounded-lg p-3.5 flex flex-col">
            <span className="font-condensed font-extrabold text-xs tracking-wider uppercase text-cyan-300 mb-2">
              DISPUTAS
            </span>

            {instantView.recentDisputes.length === 0 ? (
              <div className="flex-1 flex flex-col justify-center text-xs text-slate-400">
                <p>Sin disputas registradas todavía en este tramo.</p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Reproduce el vídeo o pulsa &ldquo;Analizar vídeo completo&rdquo;.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 overflow-y-auto max-h-[125px] pr-1">
                {instantView.recentDisputes.map((d) => {
                  const ourLabel = `${d.ourPlayerNum} ${(kitConfig.ourColorName || 'propio').toLowerCase()}`;
                  const rivalLabel = `${d.rivalPlayerNum} ${(kitConfig.rivalColorName || 'rival').toLowerCase()}`;
                  const outcomeText =
                    d.winner === 'none'
                      ? 'Sin ganador claro'
                      : d.winner === 'our'
                      ? `Gana el ${ourLabel}`
                      : `Gana el ${rivalLabel}`;
                  return (
                    <button
                      key={d.id}
                      onClick={() => seekTo(d.timestamp)}
                      className="w-full text-left hover:bg-white/5 rounded px-1.5 py-1 transition"
                    >
                      <div className="flex items-center justify-between text-xs font-bold text-white">
                        <span>
                          {ourLabel} / {rivalLabel}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">
                          {formatTimecode(d.timestamp)}
                        </span>
                      </div>
                      <div
                        className={`text-[11px] mt-0.5 ${
                          d.winner === 'our'
                            ? 'text-emerald-400 font-semibold'
                            : d.winner === 'rival'
                            ? 'text-rose-300'
                            : 'text-slate-400'
                        }`}
                      >
                        {outcomeText}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 4. ESTADO DEL BALÓN */}
          <div className="bg-[#09151d] border border-[#19303f] rounded-lg p-3.5 flex flex-col justify-between">
            <div>
              <span className="font-condensed font-extrabold text-xs tracking-wider uppercase text-cyan-300">
                ESTADO DEL BALÓN
              </span>
              <div className="font-condensed font-black text-2xl text-white mt-1 leading-tight">
                {getBallStateLabel(instantView.ballState, kitConfig)}
              </div>
            </div>

            {/* Mini línea temporal segmentada por estado del balón (idéntica a la imagen) */}
            <div className="my-2.5">
              <div className="relative h-5 pt-2">
                {/* Triángulo indicador del instante actual */}
                <div
                  className="absolute top-0 -translate-x-1/2 w-0 h-0 border-l-[5px] border-l-transparent border-r-[5px] border-r-transparent border-t-[6px] border-t-white transition-all duration-100"
                  style={{ left: `${playheadPct}%` }}
                />
                <div
                  className="h-2.5 w-full bg-slate-800 rounded overflow-hidden flex cursor-pointer relative"
                  onClick={(e) => {
                    if (!duration) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                    seekTo(ratio * duration);
                  }}
                >
                  {duration > 0 &&
                    instantView.stateSegments.map((seg, idx) => {
                      const leftPct = (seg.startTime / duration) * 100;
                      const widthPct = Math.max(0.6, ((seg.endTime - seg.startTime) / duration) * 100);
                      let bg = '#64748b';
                      if (seg.state === 'our_possession') bg = kitConfig.ourColorHex;
                      else if (seg.state === 'rival_possession') bg = kitConfig.rivalColorHex;
                      else if (seg.state === 'divided') bg = '#facc15';
                      else bg = '#64748b';
                      return (
                        <div
                          key={idx}
                          style={{
                            position: 'absolute',
                            left: `${leftPct}%`,
                            width: `${widthPct}%`,
                            backgroundColor: bg,
                          }}
                          className="top-0 bottom-0"
                        />
                      );
                    })}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-slate-300">
                Pausa{' '}
                <strong className="font-mono text-white">{formatEsSeconds(instantView.pauseSec)}</strong>
              </span>
              <span className="text-yellow-300">
                Dividido{' '}
                <strong className="font-mono text-yellow-200">
                  {formatEsSeconds(instantView.dividedSec)}
                </strong>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================================
          ANÁLISIS DEL CAMPO DIVIDIDO EN 3 ZONAS: PÉRDIDAS Y RECUPERACIONES
         ===================================================================== */}
      <div className="px-4 py-4 bg-[#081219]">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="font-condensed font-black text-base uppercase tracking-wider text-white flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-400" />
              <span>
                CAMPO DIVIDIDO EN 3 ZONAS · PÉRDIDAS Y RECUPERACIONES DE{' '}
                <span style={{ color: kitConfig.ourColorHex === '#1e293b' ? '#38bdf8' : kitConfig.ourColorHex }}>
                  {kitConfig.ourTeamName.toUpperCase()} ({kitConfig.ourColorName || 'SIN COLOR'})
                </span>
              </span>
            </h3>
            <p className="text-xs text-slate-400">
              Identificación automática por tercios del campo en el instante actual ({formatTimecode(currentTime)}).
            </p>
          </div>

          {/* Botones rápidos por si el analista quiere sumar una pérdida/recuperación manual en el instante actual */}
          {kitConfig.confirmed && activeVideo && (
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => handleRegisterManualTurnover('loss')}
                className="px-2.5 py-1 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/50 text-rose-300 rounded text-xs font-bold flex items-center gap-1 transition"
                title="Registrar manualmente una pérdida de nuestro equipo en la zona actual del balón"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Pérdida aquí</span>
              </button>
              <button
                onClick={() => handleRegisterManualTurnover('recovery')}
                className="px-2.5 py-1 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/50 text-emerald-300 rounded text-xs font-bold flex items-center gap-1 transition"
                title="Registrar manualmente una recuperación de nuestro equipo en la zona actual del balón"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Recuperación aquí</span>
              </button>
            </div>
          )}
        </div>

        {/* 2 RESÚMENES DESTACADOS: EN QUÉ ZONA HAY MÁS PÉRDIDAS Y EN CUÁL MÁS RECUPERACIONES */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
          <div className="bg-gradient-to-r from-rose-950/60 to-[#0e1a24] border border-rose-500/50 rounded-lg p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-rose-500/20 border border-rose-500/50 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5 text-rose-400" />
              </div>
              <div>
                <div className="text-[11px] font-condensed font-bold uppercase tracking-wider text-rose-300">
                  ZONA CON MÁS PÉRDIDAS DE NUESTRO EQUIPO
                </div>
                <div className="font-condensed font-black text-xl text-white">
                  {instantView.mostLossesZone
                    ? instantView.mostLossesZone.name
                    : 'Sin pérdidas detectadas aún'}
                </div>
              </div>
            </div>
            {instantView.mostLossesZone && (
              <div className="text-right shrink-0">
                <div className="font-condensed font-black text-2xl text-rose-400 leading-none">
                  {instantView.mostLossesZone.losses}
                </div>
                <div className="text-[11px] text-rose-200 font-semibold">
                  {instantView.mostLossesZone.lossesPct}% del total
                </div>
              </div>
            )}
          </div>

          <div className="bg-gradient-to-r from-emerald-950/60 to-[#0e1a24] border border-emerald-500/50 rounded-lg p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-emerald-500/20 border border-emerald-500/50 flex items-center justify-center shrink-0">
                <Trophy className="w-5 h-5 text-emerald-400" />
              </div>
              <div>
                <div className="text-[11px] font-condensed font-bold uppercase tracking-wider text-emerald-300">
                  ZONA CON MÁS RECUPERACIONES DE NUESTRO EQUIPO
                </div>
                <div className="font-condensed font-black text-xl text-white">
                  {instantView.mostRecoveriesZone
                    ? instantView.mostRecoveriesZone.name
                    : 'Sin recuperaciones detectadas aún'}
                </div>
              </div>
            </div>
            {instantView.mostRecoveriesZone && (
              <div className="text-right shrink-0">
                <div className="font-condensed font-black text-2xl text-emerald-400 leading-none">
                  {instantView.mostRecoveriesZone.recoveries}
                </div>
                <div className="text-[11px] text-emerald-200 font-semibold">
                  {instantView.mostRecoveriesZone.recoveriesPct}% del total
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 3 TARJETAS DE LOS TERCIOS DEL CAMPO (ORIENTADAS SEGÚN SENTIDO DE ATAQUE) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
          {(kitConfig.attackDirection === 'left_to_right'
            ? instantView.zones
            : [...instantView.zones].reverse()
          ).map((z) => {
            const isTopLosses = instantView.mostLossesZone?.zone === z.zone && z.losses > 0;
            const isTopRecs = instantView.mostRecoveriesZone?.zone === z.zone && z.recoveries > 0;
            const net = z.recoveries - z.losses;

            return (
              <div
                key={z.zone}
                onClick={() => setZoneListFilter((prev) => (prev === z.zone ? 'all' : z.zone))}
                className={`rounded-lg p-3.5 border cursor-pointer transition ${
                  zoneListFilter === z.zone
                    ? 'bg-[#122735] border-cyan-400 ring-1 ring-cyan-400/60'
                    : isTopLosses && !isTopRecs
                    ? 'bg-[#17121a] border-rose-500/60 hover:border-rose-400'
                    : isTopRecs && !isTopLosses
                    ? 'bg-[#0c1e1c] border-emerald-500/60 hover:border-emerald-400'
                    : 'bg-[#0c1922] border-[#1c3342] hover:border-slate-500'
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-2.5">
                  <div>
                    <div className="font-condensed font-black text-base uppercase tracking-wide text-white">
                      {z.name}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {z.zone === 1
                        ? 'Tercio propio / Salida de balón'
                        : z.zone === 2
                        ? 'Tercio central / Creación'
                        : 'Tercio rival / Finalización'}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-xs font-mono font-bold ${
                      net > 0
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : net < 0
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                    title="Balance neto (Recuperaciones - Pérdidas)"
                  >
                    {net > 0 ? `+${net}` : net}
                  </span>
                </div>

                {/* Insignias de zona líder */}
                {(isTopLosses || isTopRecs) && (
                  <div className="flex flex-wrap gap-1.5 mb-2.5">
                    {isTopLosses && (
                      <span className="px-2 py-0.5 rounded bg-rose-500 text-white text-[10px] font-black uppercase tracking-wider">
                        ⚠ Más pérdidas
                      </span>
                    )}
                    {isTopRecs && (
                      <span className="px-2 py-0.5 rounded bg-emerald-400 text-slate-950 text-[10px] font-black uppercase tracking-wider">
                        ★ Más recuperaciones
                      </span>
                    )}
                  </div>
                )}

                {/* Barras de Pérdidas y Recuperaciones */}
                <div className="space-y-2">
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-rose-300 font-semibold">Pérdidas</span>
                      <span className="font-mono font-bold text-white">
                        {z.losses}{' '}
                        <span className="text-slate-400 font-normal">({z.lossesPct}%)</span>
                      </span>
                    </div>
                    <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-rose-600 to-rose-400 transition-all duration-300"
                        style={{ width: `${z.lossesPct}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-emerald-300 font-semibold">Recuperaciones</span>
                      <span className="font-mono font-bold text-white">
                        {z.recoveries}{' '}
                        <span className="text-slate-400 font-normal">({z.recoveriesPct}%)</span>
                      </span>
                    </div>
                    <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-all duration-300"
                        style={{ width: `${z.recoveriesPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* REGISTRO INTERACTIVO DE PÉRDIDAS Y RECUPERACIONES DETECTADAS */}
        <div className="bg-[#0b1720] border border-[#1a303f] rounded-lg p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <span className="font-condensed font-extrabold text-xs uppercase tracking-wider text-cyan-300">
              HISTORIAL DE PÉRDIDAS Y RECUPERACIONES ({visibleTurnovers.length})
            </span>
            <div className="flex items-center gap-1 text-[11px]">
              {(['all', 1, 2, 3] as const).map((zf) => (
                <button
                  key={String(zf)}
                  onClick={() => setZoneListFilter(zf)}
                  className={`px-2 py-0.5 rounded font-semibold transition ${
                    zoneListFilter === zf
                      ? 'bg-cyan-500 text-slate-950'
                      : 'bg-[#132430] text-slate-300 hover:text-white'
                  }`}
                >
                  {zf === 'all' ? 'Todas' : `Zona ${zf}`}
                </button>
              ))}
            </div>
          </div>

          {visibleTurnovers.length === 0 ? (
            <p className="text-xs text-slate-400 py-2">
              Aún no hay pérdidas ni recuperaciones registradas en este filtro. Reproduce el vídeo o pulsa{' '}
              <strong className="text-slate-200">&ldquo;Analizar vídeo completo&rdquo;</strong> para detectarlas en todo el partido.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-[190px] overflow-y-auto pr-1">
              {visibleTurnovers.map((ev) => {
                const zLbl = getZoneLabel(ev.zone);
                return (
                  <div
                    key={ev.id}
                    className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border text-xs ${
                      ev.type === 'loss'
                        ? 'bg-rose-950/35 border-rose-500/35'
                        : 'bg-emerald-950/35 border-emerald-500/35'
                    }`}
                  >
                    <button
                      onClick={() => seekTo(ev.timestamp)}
                      className="flex items-center gap-2 text-left min-w-0 flex-1 hover:opacity-85"
                    >
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          ev.type === 'loss' ? 'bg-rose-400' : 'bg-emerald-400'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">
                          {ev.type === 'loss' ? 'Pérdida' : 'Recuperación'} · {zLbl.shortName}
                        </div>
                        <div className="text-[10.5px] text-slate-400 font-mono">
                          {formatTimecode(ev.timestamp)} · Zona {ev.zone}
                          {ev.manual ? ' · Manual' : ''}
                        </div>
                      </div>
                    </button>

                    {onSaveClipFromReplay && (
                      <button
                        onClick={() => handleExportTurnoverToBotonera(ev)}
                        className="p-1.5 rounded bg-white/5 hover:bg-white/15 text-amber-300 shrink-0"
                        title="Guardar como corte en la Botonera del partido"
                      >
                        <BookmarkPlus className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
