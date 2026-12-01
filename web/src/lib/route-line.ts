/**
 * Route line drawn on the route detail map (RF06, RF08, RF15).
 *
 * The backend stores the Dijkstra street path of each leg in the latest optimization
 * (`route_optimizations.route_geometry`), from the driver's start point to the last stop,
 * without a return leg. Legs that no longer join two consecutive stops (a stop was cancelled
 * or reassigned after optimizing) are not drawn.
 */

export type LngLat = [number, number];

export interface RouteGeometryLeg {
  /** null for the first leg, which starts at the driver's start point. */
  fromStopId: string | null;
  toStopId: string;
  approximate: boolean;
  coordinates: LngLat[];
}

export interface RouteGeometry {
  legs: RouteGeometryLeg[];
}

export interface RouteLineStop {
  id: string;
  sequence: number;
  status: string;
}

export interface RouteLineProperties {
  /** The leg ends at a completed stop. */
  done: boolean;
  /** Straight-line fallback (RNF08), drawn dashed. */
  approximate: boolean;
}

export interface RouteLineFeatureCollection {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    properties: RouteLineProperties;
    geometry: { type: 'LineString'; coordinates: LngLat[] };
  }>;
}

const COMPLETED_STOP_STATUS = 'completed';

function isCoordinate(value: unknown): value is LngLat {
  return (
    Array.isArray(value) &&
    value.length >= 2 &&
    typeof value[0] === 'number' &&
    typeof value[1] === 'number' &&
    Number.isFinite(value[0]) &&
    Number.isFinite(value[1])
  );
}

function legKey(fromStopId: string | null, toStopId: string): string {
  return `${fromStopId ?? 'start'}>${toStopId}`;
}

/** Reads the stored geometry defensively; older optimizations have none. */
export function parseRouteGeometry(value: unknown): RouteGeometry | null {
  if (!value || typeof value !== 'object' || !Array.isArray((value as RouteGeometry).legs)) {
    return null;
  }

  const legs = (value as { legs: unknown[] }).legs.flatMap((leg): RouteGeometryLeg[] => {
    if (!leg || typeof leg !== 'object') return [];
    const candidate = leg as Partial<RouteGeometryLeg>;
    if (typeof candidate.toStopId !== 'string') return [];
    if (candidate.fromStopId !== null && typeof candidate.fromStopId !== 'string') return [];
    if (!Array.isArray(candidate.coordinates)) return [];

    const coordinates = candidate.coordinates.filter(isCoordinate);
    if (coordinates.length < 2) return [];

    return [
      {
        fromStopId: candidate.fromStopId,
        toStopId: candidate.toStopId,
        approximate: candidate.approximate === true,
        coordinates,
      },
    ];
  });

  return { legs };
}

/** Keeps only the legs that still join consecutive stops of the current order. */
export function currentLegs(
  geometry: RouteGeometry | null,
  stops: RouteLineStop[]
): RouteGeometryLeg[] {
  if (!geometry) return [];

  const ordered = [...stops].sort((left, right) => left.sequence - right.sequence);
  const expected = new Set(
    ordered.map((stop, index) => legKey(index === 0 ? null : ordered[index - 1].id, stop.id))
  );

  return geometry.legs.filter((leg) => expected.has(legKey(leg.fromStopId, leg.toStopId)));
}

/**
 * Builds the line for the panel: legs that end at a completed stop are flagged `done` (drawn
 * faded), the rest are pending (drawn in the primary color).
 */
export function buildRouteLineGeoJSON(
  geometry: unknown,
  stops: RouteLineStop[]
): RouteLineFeatureCollection {
  const statusById = new Map(stops.map((stop) => [stop.id, stop.status]));

  return {
    type: 'FeatureCollection',
    features: currentLegs(parseRouteGeometry(geometry), stops).map((leg) => ({
      type: 'Feature',
      properties: {
        done: statusById.get(leg.toStopId) === COMPLETED_STOP_STATUS,
        approximate: leg.approximate,
      },
      geometry: { type: 'LineString', coordinates: leg.coordinates },
    })),
  };
}

export function routeLineCoordinates(line: RouteLineFeatureCollection): LngLat[] {
  return line.features.flatMap((feature) => feature.geometry.coordinates);
}
