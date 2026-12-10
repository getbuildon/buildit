-- Ubicación exacta de la obra cuando la dirección se elige de las sugerencias (Google Places).
-- `location` sigue siendo el texto que se muestra; estas columnas quedan vacías si se escribió
-- a mano (sin señal, o una dirección que el servicio no conoce).
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS location_lat double precision,
  ADD COLUMN IF NOT EXISTS location_lng double precision,
  ADD COLUMN IF NOT EXISTS location_place_id text,
  ADD COLUMN IF NOT EXISTS location_city text;

ALTER TABLE public.projects
  DROP CONSTRAINT IF EXISTS projects_location_coords_check;
ALTER TABLE public.projects
  ADD CONSTRAINT projects_location_coords_check CHECK (
    (location_lat IS NULL AND location_lng IS NULL)
    OR (location_lat BETWEEN -90 AND 90 AND location_lng BETWEEN -180 AND 180)
  );

COMMENT ON COLUMN public.projects.location_lat IS 'Latitud de la dirección elegida de las sugerencias; null si se escribió a mano.';
COMMENT ON COLUMN public.projects.location_lng IS 'Longitud de la dirección elegida de las sugerencias; null si se escribió a mano.';
COMMENT ON COLUMN public.projects.location_place_id IS 'Identificador de Google Places de la dirección elegida.';
COMMENT ON COLUMN public.projects.location_city IS 'Localidad de la dirección elegida (para el clima si no se eligió otra ciudad).';
