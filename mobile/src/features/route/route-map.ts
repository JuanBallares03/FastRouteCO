import type { RouteGeometryLeg, RouteStop } from './types';

export type LngLat = [number, number];
export type LngLatBounds = [number, number, number, number];

export interface RouteMapStop {
  id: string;
  sequence: number;
  latitude: number;
  longitude: number;
  label: string;
}

export interface RouteLineProperties {
  /** Straight-line fallback (RNF08), drawn dashed. */
  approximate: boolean;
}

export interface RouteLineFeatureCollection {
  type: 'FeatureCollection';
  features: {
    type: 'Feature';
    properties: RouteLineProperties;
    geometry: {
      type: 'LineString';
      coordinates: LngLat[];
    };
  }[];
}

export interface MapFallbackInput {
  isOffline: boolean;
  hasMapStyle: boolean;
  mapFailed: boolean;
  stopCount: number;
}

export const DEVELOPMENT_MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

function isFiniteCoordinate(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function resolveMapStyleUrl(
  value: string | undefined,
  isDevelopment: boolean = __DEV__
): string | null {
  const styleUrl = value?.trim();
  if (styleUrl) return styleUrl;
  return isDevelopment ? DEVELOPMENT_MAP_STYLE_URL : null;
}

export function toMapStops(stops: RouteStop[]): RouteMapStop[] {
  return [...stops]
    .sort((left, right) => left.sequence - right.sequence)
    .flatMap((stop) => {
      const source = stop.order ?? stop.student;
      const latitude = source?.latitude;
      const longitude = source?.longitude;

      if (!isFiniteCoordinate(latitude) || !isFiniteCoordinate(longitude)) {
        return [];
      }

      const address = stop.order?.address ?? stop.student?.pickupAddress;

      return [
        {
          id: stop.id,
          sequence: stop.sequence,
          latitude,
          longitude,
          label: address ?? `Parada ${stop.sequence}`,
        },
      ];
    });
}

export function boundsForStops(stops: RouteMapStop[]): LngLatBounds | null {
  if (stops.length === 0) return null;

  let west = stops[0].longitude;
  let east = stops[0].longitude;
  let south = stops[0].latitude;
  let north = stops[0].latitude;

  for (const stop of stops) {
    west = Math.min(west, stop.longitude);
    east = Math.max(east, stop.longitude);
    south = Math.min(south, stop.latitude);
    north = Math.max(north, stop.latitude);
  }

  return [west, south, east, north];
}

export function buildRouteLineGeoJSON(
  geometry: LngLat[] | null | undefined,
  approximate = false
): RouteLineFeatureCollection | null {
  const coordinates = (geometry ?? []).filter(
    (point) => isFiniteCoordinate(point[0]) && isFiniteCoordinate(point[1])
  );

  if (coordinates.length < 2) return null;

  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { approximate },
        geometry: {
          type: 'LineString',
          coordinates,
        },
      },
    ],
  };
}

function isLngLat(value: unknown): value is LngLat {
  return (
    Array.isArray(value) &&
    value.length >= 2 &&
    isFiniteCoordinate(value[0]) &&
    isFiniteCoordinate(value[1])
  );
}

/** Reads the stored geometry defensively; older optimizations have none. */
export function parseRouteGeometryLegs(value: unknown): RouteGeometryLeg[] {
  if (!value || typeof value !== 'object') return [];
  const legs = (value as { legs?: unknown }).legs;
  if (!Array.isArray(legs)) return [];

  return legs.flatMap((leg): RouteGeometryLeg[] => {
    if (!leg || typeof leg !== 'object') return [];
    const candidate = leg as Partial<RouteGeometryLeg>;
    if (typeof candidate.toStopId !== 'string') return [];
    if (candidate.fromStopId !== null && typeof candidate.fromStopId !== 'string') return [];
    if (!Array.isArray(candidate.coordinates)) return [];

    return [
      {
        fromStopId: candidate.fromStopId,
        toStopId: candidate.toStopId,
        approximate: candidate.approximate === true,
        coordinates: candidate.coordinates.filter(isLngLat),
      },
    ];
  });
}

/**
 * Builds the driver's route line (RF06, RF15): the street path from the start point to the last
 * stop, without the return leg. Legs that end at a completed stop are hidden, so the driver only
 * sees what is left. Legs that no longer join consecutive stops (a stop was cancelled or
 * reassigned after optimizing) are not drawn.
 */
export function buildDriverRouteLine(
  geometry: unknown,
  stops: RouteStop[]
): RouteLineFeatureCollection | null {
  const ordered = [...stops].sort((left, right) => left.sequence - right.sequence);
  const pendingLegs = new Set(
    ordered.flatMap((stop, index) =>
      stop.status === 'completed'
        ? []
        : [`${index === 0 ? 'start' : ordered[index - 1].id}>${stop.id}`]
    )
  );

  const features = parseRouteGeometryLegs(geometry)
    .filter((leg) => pendingLegs.has(`${leg.fromStopId ?? 'start'}>${leg.toStopId}`))
    .flatMap((leg) => buildRouteLineGeoJSON(leg.coordinates, leg.approximate)?.features ?? []);

  return features.length > 0 ? { type: 'FeatureCollection', features } : null;
}

export function mapFallbackMessage({
  isOffline,
  hasMapStyle,
  mapFailed,
  stopCount,
}: MapFallbackInput): string | null {
  if (isOffline) {
    return 'Sin conexión. No pudimos cargar el mapa; te mostramos la lista de paradas.';
  }

  if (!hasMapStyle) {
    return 'El mapa no está disponible en este momento; te mostramos la lista de paradas.';
  }

  if (stopCount === 0) {
    return 'Esta ruta no tiene paradas con ubicación en el mapa; te mostramos la lista.';
  }

  if (mapFailed) {
    return 'No pudimos cargar el mapa; te mostramos la lista de paradas.';
  }

  return null;
}
