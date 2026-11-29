import { describe, it, expect } from 'vitest';
import {
  approximateLegs,
  approximatePath,
  boundingBoxAround,
  buildLegCoordinates,
  toRouteGeometry,
} from '../routing.js';
import { haversineMeters } from '../geo.js';
import { formatBusinessDate, parseBusinessDate, todayInBogota } from '../dates.js';

const from = { latitude: 4.4389, longitude: -75.2322 };
const to = { latitude: 4.445, longitude: -75.225 };

describe('Geo helpers', () => {
  it('returns zero distance for the same point', () => {
    expect(haversineMeters(from, from)).toBe(0);
  });

  it('returns a positive distance between different points', () => {
    expect(haversineMeters(from, to)).toBeGreaterThan(0);
  });
});

describe('Nearest node bounding box', () => {
  it('covers the search radius around a point', () => {
    const center = { latitude: 4.65, longitude: -74.05 };
    const box = boundingBoxAround(center, 3000);

    expect(box.minLatitude).toBeLessThan(center.latitude);
    expect(box.maxLatitude).toBeGreaterThan(center.latitude);
    expect(box.minLongitude).toBeLessThan(center.longitude);
    expect(box.maxLongitude).toBeGreaterThan(center.longitude);

    const inside = { latitude: 4.66, longitude: -74.04 };
    expect(inside.latitude).toBeGreaterThanOrEqual(box.minLatitude);
    expect(inside.latitude).toBeLessThanOrEqual(box.maxLatitude);
    expect(inside.longitude).toBeGreaterThanOrEqual(box.minLongitude);
    expect(inside.longitude).toBeLessThanOrEqual(box.maxLongitude);

    const outside = { latitude: 4.8, longitude: -74.05 };
    expect(outside.latitude).toBeGreaterThan(box.maxLatitude);
  });
});

describe('Approximate route', () => {
  it('applies the road factor to the straight-line distance', () => {
    const straightLine = haversineMeters(from, to);
    const path = approximatePath(from, to);

    expect(path.distanceMeters).toBe(Math.round(straightLine * 1.3));
    expect(path.durationSeconds).toBeGreaterThan(0);
    expect(path.approximate).toBe(true);
    expect(path.provider).toBe('fallback');
    expect(path.geometry).toEqual([
      [from.longitude, from.latitude],
      [to.longitude, to.latitude],
    ]);
  });
});

describe('Route geometry', () => {
  it('joins the real stop coordinates to the graph path and rounds to 6 decimals', () => {
    const coordinates = buildLegCoordinates(
      { latitude: 4.43891234, longitude: -75.23221234 },
      [
        [-75.2321, 4.439],
        [-75.2321, 4.439],
        [-75.2315, 4.4401],
      ],
      { latitude: 4.4401, longitude: -75.2315 }
    );

    expect(coordinates).toEqual([
      [-75.232212, 4.438912],
      [-75.2321, 4.439],
      [-75.2315, 4.4401],
    ]);
  });

  it('keeps both end points when the stops share the same position', () => {
    expect(buildLegCoordinates(from, [], from)).toEqual([
      [from.longitude, from.latitude],
      [from.longitude, from.latitude],
    ]);
  });

  it('builds approximate straight legs between consecutive points only', () => {
    const third = { latitude: 4.45, longitude: -75.22 };
    const legs = approximateLegs([from, to, third]);

    expect(legs).toEqual([
      { approximate: true, coordinates: [[from.longitude, from.latitude], [to.longitude, to.latitude]] },
      { approximate: true, coordinates: [[to.longitude, to.latitude], [third.longitude, third.latitude]] },
    ]);
    expect(approximateLegs([from])).toEqual([]);
  });

  it('labels legs from the start point to the last stop without a return leg', () => {
    const legs = approximateLegs([from, to, { latitude: 4.45, longitude: -75.22 }]);
    const geometry = toRouteGeometry(['stop-1', 'stop-2'], legs);

    expect(geometry.legs.map((leg) => [leg.fromStopId, leg.toStopId])).toEqual([
      [null, 'stop-1'],
      ['stop-1', 'stop-2'],
    ]);
  });
});

describe('Business dates', () => {
  it('returns today in Bogotá as YYYY-MM-DD', () => {
    expect(todayInBogota()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('round-trips a valid date', () => {
    const date = parseBusinessDate('2026-11-05');
    expect(formatBusinessDate(date)).toBe('2026-11-05');
  });

  it('rejects invalid dates', () => {
    expect(() => parseBusinessDate('2026-02-30')).toThrow();
    expect(() => parseBusinessDate('05/11/2026')).toThrow();
  });
});
