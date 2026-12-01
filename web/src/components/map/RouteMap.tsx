import { useEffect, useRef, useState } from 'react';
import {
  type ExpressionSpecification,
  type GeoJSONSource,
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  setWorkerUrl,
} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { routeLineCoordinates, type RouteLineFeatureCollection } from '@/lib/route-line';

setWorkerUrl(workerUrl);

export interface RouteMapStop {
  id: string;
  sequence: number;
  latitude: number | null;
  longitude: number | null;
  label: string;
}

export interface DriverLocation {
  latitude: number;
  longitude: number;
}

export interface DriverLocationMarker extends DriverLocation {
  id: string;
  label: string;
}

interface RouteMapProps {
  stops: RouteMapStop[];
  driverLocation?: DriverLocation | null;
  driverLocations?: DriverLocationMarker[];
  /** Optimized street path (RF06, RF15); see `buildRouteLineGeoJSON`. */
  routeLine?: RouteLineFeatureCollection | null;
  className?: string;
}

const MAP_STYLE = import.meta.env.VITE_MAP_STYLE_URL || 'https://tiles.openfreemap.org/styles/liberty';
const DEFAULT_CENTER: [number, number] = [-75.2322, 4.4389];
const ROUTE_LINE_SOURCE = 'route-line';
// Colors from tailwind.config.js: primary for pending legs, outline for completed legs.
const ROUTE_LINE_COLOR: ExpressionSpecification = ['case', ['get', 'done'], '#757684', '#00288e'];
const ROUTE_LINE_OPACITY: ExpressionSpecification = ['case', ['get', 'done'], 0.55, 0.85];
const EMPTY_ROUTE_LINE: RouteLineFeatureCollection = { type: 'FeatureCollection', features: [] };

export function RouteMap({
  stops,
  driverLocation,
  driverLocations,
  routeLine,
  className,
}: RouteMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const [isStyleLoaded, setIsStyleLoaded] = useState(false);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new MapLibreMap({
      container: containerRef.current,
      style: MAP_STYLE,
      center: DEFAULT_CENTER,
      zoom: 12,
    });
    map.addControl(new NavigationControl(), 'top-right');
    map.on('load', () => {
      map.addSource(ROUTE_LINE_SOURCE, { type: 'geojson', data: EMPTY_ROUTE_LINE });
      const layout = { 'line-cap': 'round', 'line-join': 'round' } as const;
      map.addLayer({
        id: 'route-line-street',
        type: 'line',
        source: ROUTE_LINE_SOURCE,
        filter: ['!', ['get', 'approximate']],
        layout,
        paint: {
          'line-color': ROUTE_LINE_COLOR,
          'line-opacity': ROUTE_LINE_OPACITY,
          'line-width': 5,
        },
      });
      // RNF08: straight-line fallback legs are dashed so they do not look like streets.
      map.addLayer({
        id: 'route-line-approximate',
        type: 'line',
        source: ROUTE_LINE_SOURCE,
        filter: ['get', 'approximate'],
        layout: { 'line-join': 'round' },
        paint: {
          'line-color': ROUTE_LINE_COLOR,
          'line-opacity': ROUTE_LINE_OPACITY,
          'line-width': 4,
          'line-dasharray': [2, 2],
        },
      });
      setIsStyleLoaded(true);
    });
    mapRef.current = map;

    return () => {
      markersRef.current.forEach((marker) => marker.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
      setIsStyleLoaded(false);
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isStyleLoaded) return;
    const source = map.getSource<GeoJSONSource>(ROUTE_LINE_SOURCE);
    source?.setData(routeLine ?? EMPTY_ROUTE_LINE);
  }, [routeLine, isStyleLoaded]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current = [];

    const validStops = stops.filter(
      (stop) => stop.latitude !== null && stop.longitude !== null
    );

    const bounds = new LngLatBounds();
    let coordinateCount = 0;

    validStops.forEach((stop) => {
      const element = document.createElement('div');
      element.className =
        'flex items-center justify-center w-8 h-8 rounded-full bg-primary text-white font-label-lg border-2 border-white shadow-md';
      element.textContent = String(stop.sequence);
      element.title = stop.label;

      const marker = new Marker({ element })
        .setLngLat([stop.longitude as number, stop.latitude as number])
        .addTo(map);
      markersRef.current.push(marker);
      bounds.extend([stop.longitude as number, stop.latitude as number]);
      coordinateCount += 1;
    });

    if (driverLocation) {
      const element = document.createElement('div');
      element.className =
        'flex items-center justify-center w-9 h-9 rounded-full bg-emerald-600 text-white font-label-lg border-2 border-white shadow-lg';
      element.textContent = 'C';
      element.title = 'Ubicación del conductor';

      const marker = new Marker({ element })
        .setLngLat([driverLocation.longitude, driverLocation.latitude])
        .addTo(map);
      markersRef.current.push(marker);
      bounds.extend([driverLocation.longitude, driverLocation.latitude]);
      coordinateCount += 1;
    }

    (driverLocations ?? []).forEach((driver) => {
      const element = document.createElement('div');
      element.className =
        'flex items-center justify-center w-9 h-9 rounded-full bg-emerald-600 text-white font-label-lg border-2 border-white shadow-lg';
      element.textContent = driver.label.charAt(0).toUpperCase() || 'C';
      element.title = driver.label;

      const marker = new Marker({ element })
        .setLngLat([driver.longitude, driver.latitude])
        .addTo(map);
      markersRef.current.push(marker);
      bounds.extend([driver.longitude, driver.latitude]);
      coordinateCount += 1;
    });

    // The line starts at the driver's start point, which has no marker.
    routeLineCoordinates(routeLine ?? EMPTY_ROUTE_LINE).forEach((coordinate) => {
      bounds.extend(coordinate);
      coordinateCount += 1;
    });

    if (coordinateCount === 0) return;

    if (coordinateCount === 1) {
      map.setCenter(bounds.getCenter());
      map.setZoom(14);
    } else {
      map.fitBounds(bounds, { padding: 70, maxZoom: 14 });
    }
  }, [stops, driverLocation, driverLocations, routeLine]);

  return <div ref={containerRef} className={className ?? 'w-full h-80 rounded-xl overflow-hidden'} />;
}
