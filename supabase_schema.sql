-- ============================================================================
-- SQL COMPLETO PARA SUPABASE - ANÁLISIS SÉNECA CF + PITCH REPLAY / 3 ZONAS
-- Copia y pega este script en el Editor SQL de tu proyecto Supabase y pulsa "Run"
-- ============================================================================

-- 1. Tabla principal de partidos / proyectos
CREATE TABLE IF NOT EXISTS public.seneca_projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  rival TEXT DEFAULT '',
  competition TEXT DEFAULT '',
  match_date DATE DEFAULT CURRENT_DATE,
  active_module TEXT DEFAULT 'con_video',
  events JSONB DEFAULT '[]'::jsonb,
  captures JSONB DEFAULT '[]'::jsonb,
  drawings JSONB DEFAULT '[]'::jsonb,
  markers JSONB DEFAULT '{}'::jsonb,
  tag_categories JSONB DEFAULT '[]'::jsonb,
  playlists JSONB DEFAULT '[]'::jsonb,
  pitch_replay_config JSONB DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Asegurar columnas en instalaciones existentes
ALTER TABLE public.seneca_projects ADD COLUMN IF NOT EXISTS rival TEXT DEFAULT '';
ALTER TABLE public.seneca_projects ADD COLUMN IF NOT EXISTS competition TEXT DEFAULT '';
ALTER TABLE public.seneca_projects ADD COLUMN IF NOT EXISTS match_date DATE DEFAULT CURRENT_DATE;
ALTER TABLE public.seneca_projects ADD COLUMN IF NOT EXISTS active_module TEXT DEFAULT 'con_video';
ALTER TABLE public.seneca_projects ADD COLUMN IF NOT EXISTS events JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.seneca_projects ADD COLUMN IF NOT EXISTS captures JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.seneca_projects ADD COLUMN IF NOT EXISTS drawings JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.seneca_projects ADD COLUMN IF NOT EXISTS markers JSONB DEFAULT '{}'::jsonb;
ALTER TABLE public.seneca_projects ADD COLUMN IF NOT EXISTS tag_categories JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.seneca_projects ADD COLUMN IF NOT EXISTS playlists JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.seneca_projects ADD COLUMN IF NOT EXISTS pitch_replay_config JSONB DEFAULT '{}'::jsonb;

-- 2. Tabla dedicada para el apartado PITCH REPLAY / DATOS EN VIVO Y 3 ZONAS
-- Guarda el color de camiseta, sentido de ataque, resumen de posesión/pases/duelos,
-- pérdidas y recuperaciones en cada una de las 3 zonas y la línea temporal completa del vídeo.
CREATE TABLE IF NOT EXISTS public.seneca_pitch_replay_analyses (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES public.seneca_projects(id) ON DELETE CASCADE,
  video_id TEXT NOT NULL,
  video_name TEXT NOT NULL DEFAULT '',
  duration_sec NUMERIC(10, 2) NOT NULL DEFAULT 0,

  -- Configuración de equipaciones y sentido de ataque
  kit_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  our_team_color TEXT NOT NULL DEFAULT '',
  rival_team_color TEXT NOT NULL DEFAULT '',
  attack_direction TEXT NOT NULL DEFAULT 'left_to_right'
    CHECK (attack_direction IN ('left_to_right', 'right_to_left')),

  -- Resumen global del vídeo analizado
  our_possession_sec NUMERIC(10, 2) NOT NULL DEFAULT 0,
  rival_possession_sec NUMERIC(10, 2) NOT NULL DEFAULT 0,
  pause_sec NUMERIC(10, 2) NOT NULL DEFAULT 0,
  divided_sec NUMERIC(10, 2) NOT NULL DEFAULT 0,
  our_passes INTEGER NOT NULL DEFAULT 0,
  rival_passes INTEGER NOT NULL DEFAULT 0,
  our_duels_won INTEGER NOT NULL DEFAULT 0,
  rival_duels_won INTEGER NOT NULL DEFAULT 0,
  our_recoveries INTEGER NOT NULL DEFAULT 0,
  rival_recoveries INTEGER NOT NULL DEFAULT 0,
  our_losses INTEGER NOT NULL DEFAULT 0,
  rival_losses INTEGER NOT NULL DEFAULT 0,

  -- Desglose por las 3 zonas del campo (1 = Defensiva, 2 = Media, 3 = Ofensiva)
  zone_1_losses INTEGER NOT NULL DEFAULT 0,
  zone_1_recoveries INTEGER NOT NULL DEFAULT 0,
  zone_2_losses INTEGER NOT NULL DEFAULT 0,
  zone_2_recoveries INTEGER NOT NULL DEFAULT 0,
  zone_3_losses INTEGER NOT NULL DEFAULT 0,
  zone_3_recoveries INTEGER NOT NULL DEFAULT 0,
  most_losses_zone SMALLINT CHECK (most_losses_zone IS NULL OR most_losses_zone IN (1, 2, 3)),
  most_recoveries_zone SMALLINT CHECK (most_recoveries_zone IS NULL OR most_recoveries_zone IN (1, 2, 3)),

  -- Línea temporal para consultar los datos exactos en cualquier segundo del vídeo
  snapshots JSONB NOT NULL DEFAULT '[]'::jsonb,
  disputes JSONB NOT NULL DEFAULT '[]'::jsonb,
  turnovers JSONB NOT NULL DEFAULT '[]'::jsonb,
  manual_turnovers JSONB NOT NULL DEFAULT '[]'::jsonb,
  state_segments JSONB NOT NULL DEFAULT '[]'::jsonb,

  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Índices recomendados (FK + búsqueda por partido/vídeo + orden temporal)
CREATE INDEX IF NOT EXISTS seneca_pitch_replay_analyses_project_id_idx
  ON public.seneca_pitch_replay_analyses (project_id);

CREATE UNIQUE INDEX IF NOT EXISTS seneca_pitch_replay_analyses_project_video_uidx
  ON public.seneca_pitch_replay_analyses (project_id, video_id);

CREATE INDEX IF NOT EXISTS seneca_pitch_replay_analyses_updated_at_idx
  ON public.seneca_pitch_replay_analyses (updated_at DESC);

-- 3. Permisos de exposición en la Data API (PostgREST)
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.seneca_projects TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.seneca_pitch_replay_analyses TO anon, authenticated;

-- 4. Row Level Security (RLS) y políticas
ALTER TABLE public.seneca_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seneca_pitch_replay_analyses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Acceso total Seneca CF" ON public.seneca_projects;
DROP POLICY IF EXISTS "Acceso total para Analisis Seneca CF" ON public.seneca_projects;
CREATE POLICY "Acceso total para Analisis Seneca CF"
  ON public.seneca_projects
  FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Acceso total Pitch Replay Seneca CF" ON public.seneca_pitch_replay_analyses;
CREATE POLICY "Acceso total Pitch Replay Seneca CF"
  ON public.seneca_pitch_replay_analyses
  FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

-- 5. Recargar caché de esquema de PostgREST para uso inmediato
NOTIFY pgrst, 'reload schema';
