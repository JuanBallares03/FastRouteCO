import { describe, expect, it } from 'vitest';
import {
  buildRouteLineGeoJSON,
  currentLegs,
  parseRouteGeometry,
  routeLineCoordinates,
  type RouteGeometry,
  type RouteLineStop,
} from './route-line';

const geometry: RouteGeometry = {
  legs: [
    {
      fromStopId: null,
      toStopId: 'a',
      approximate: false,
      coordinates: [
        [-75.2332, 4.4389],
        [-75.2327, 4.4391],
        [-75.2322, 4.4389],
      ],
    },
    {
      fromStopId: 'a',
      toStopId: 'b',
      approximate: false,
      coordinates: [
        [-75.2322, 4.4389],
        [-75.2312, 4.4389],
      ],
    },
    {
      fromStopId: 'b',
      toStopId: 'c',
      approximate: true,
      coordinates: [
        [-75.2312, 4.4389],
        [-75.2302, 4.4389],
      ],
    },
  ],
};

const stops: RouteLineStop[] = [
  { id: 'c', sequence: 3, status: 'pending' },
  { id: 'a', sequence: 1, status: 'completed' },
  { id: 'b', sequence: 2, status: 'arrived' },
];

describe('parseRouteGeometry', () => {
  it('returns null when the optimization has no geometry', () => {
    expect(parseRouteGeometry(null)).toBeNull();
    expect(parseRouteGeometry(undefined)).toBeNull();
    expect(parseRouteGeometry({})).toBeNull();
  });

  it('drops malformed legs and invalid coordinates', () => {
    const parsed = parseRouteGeometry({
      legs: [
        { fromStopId: null, toStopId: 'a', approximate: false, coordinates: [[1, 2], [3, 'x'], [5, 6]] },
        { fromStopId: 'a', toStopId: 'b', coordinates: [[1, 2]] },
        { fromStopId: 7, toStopId: 'c', coordinates: [[1, 2], [3, 4]] },
        null,
      ],
    });

    expect(parsed).toEqual({
      legs: [
        { fromStopId: null, toStopId: 'a', approximate: false, coordinates: [[1, 2], [5, 6]] },
      ],
    });
  });
});

describe('currentLegs', () => {
  it('keeps every leg while the stop order matches the optimization', () => {
    expect(currentLegs(geometry, stops).map((leg) => leg.toStopId)).toEqual(['a', 'b', 'c']);
  });

  it('drops the legs around a stop removed after optimizing', () => {
    const withoutB = stops
      .filter((stop) => stop.id !== 'b')
      .map((stop) => (stop.id === 'c' ? { ...stop, sequence: 2 } : stop));

    expect(currentLegs(geometry, withoutB).map((leg) => leg.toStopId)).toEqual(['a']);
  });

  it('returns no legs without geometry', () => {
    expect(currentLegs(null, stops)).toEqual([]);
  });
});

describe('buildRouteLineGeoJSON', () => {
  it('flags legs ending at completed stops as done and keeps the approximate flag', () => {
    const line = buildRouteLineGeoJSON(geometry, stops);

    expect(line.features.map((feature) => feature.properties)).toEqual([
      { done: true, approximate: false },
      { done: false, approximate: false },
      { done: false, approximate: true },
    ]);
    expect(line.features[0].geometry.coordinates[0]).toEqual([-75.2332, 4.4389]);
  });

  it('returns an empty collection when there is nothing to draw', () => {
    expect(buildRouteLineGeoJSON(null, stops).features).toEqual([]);
  });

  it('lists the coordinates for fitting the map bounds', () => {
    expect(routeLineCoordinates(buildRouteLineGeoJSON(geometry, stops))).toHaveLength(7);
  });
});
