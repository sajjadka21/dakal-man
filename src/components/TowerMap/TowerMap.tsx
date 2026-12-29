import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import type { BaseMapStyle, BoundingBox, TowerRecord } from '../../types/tower';
import { OPERATORS } from '../../constants/operators';
import { DEFAULT_CITY, IRAN_BOUNDS } from '../../constants/cities';

interface TowerMapProps {
  towers: TowerRecord[];
  selectedTower: TowerRecord | null;
  onSelectTower: (tower: TowerRecord | null) => void;
  baseMapStyle: BaseMapStyle;
  targetView: { lat: number; lng: number; zoom: number; nonce: number } | null;
  userLocation: { lat: number; lng: number; accuracy: number } | null;
  showCoverageRings: boolean;
  isPickingLocation: boolean;
  pickedCoords: { lat: number; lng: number } | null;
  onPickLocation: (coords: { lat: number; lng: number }) => void;
  onViewportChange: (info: { bounds: BoundingBox; zoom: number; center: { lat: number; lng: number } }) => void;
  onMapReady?: (map: L.Map) => void;
}

const TILE_LAYERS: Record<
  BaseMapStyle,
  { url: string; attribution: string; maxZoom: number; subdomains?: string }
> = {
  light: {
    url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/">CARTO</a>',
    maxZoom: 20,
    subdomains: 'abcd',
  },
  osm: {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19,
  },
  dark: {
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/">CARTO</a>',
    maxZoom: 20,
    subdomains: 'abcd',
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar',
    maxZoom: 19,
  },
};

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function createPinIcon(tower: TowerRecord, isSelected: boolean): L.DivIcon {
  const op = OPERATORS[tower.operatorId];
  const stroke = op.textColor;
  const isPending = tower.source === 'community' && tower.verificationStatus === 'pending';
  const selectedClass = isSelected ? ' dakal-pin--selected' : '';
  const pendingClass = isPending ? ' dakal-pin--pending' : '';
  const size = isSelected ? 34 : 30;
  const badgeHtml = isPending
    ? `<span class="dakal-pin-badge">${(tower.confirmationsCount ?? 1).toLocaleString('fa-IR')}</span>`
    : '';

  // Clean telecom mast SVG icon inside colored circular badge
  const html = `
    <div class="dakal-pin${selectedClass}${pendingClass}" style="background:${op.color};color:${stroke};width:${size}px;height:${size}px;">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/>
        <path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/>
        <circle cx="12" cy="12" r="2"/>
        <path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/>
        <path d="M19.1 4.9C23 8.8 23 15.1 19.1 19"/>
      </svg>
      ${badgeHtml}
    </div>
  `;

  return L.divIcon({
    className: 'dakal-pin-wrapper',
    html,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function toBoundingBox(bounds: L.LatLngBounds): BoundingBox {
  return {
    south: bounds.getSouth(),
    west: bounds.getWest(),
    north: bounds.getNorth(),
    east: bounds.getEast(),
  };
}

export function TowerMap({
  towers,
  selectedTower,
  onSelectTower,
  baseMapStyle,
  targetView,
  userLocation,
  showCoverageRings,
  isPickingLocation,
  pickedCoords,
  onPickLocation,
  onViewportChange,
  onMapReady,
}: TowerMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const clusterGroupRef = useRef<L.MarkerClusterGroup | null>(null);
  const coverageLayerRef = useRef<L.LayerGroup | null>(null);
  const selectionRingRef = useRef<L.LayerGroup | null>(null);
  const userLayerRef = useRef<L.LayerGroup | null>(null);
  const pickMarkerRef = useRef<L.LayerGroup | null>(null);
  const onSelectTowerRef = useRef(onSelectTower);
  const onViewportChangeRef = useRef(onViewportChange);
  const isPickingRef = useRef(isPickingLocation);
  const onPickLocationRef = useRef(onPickLocation);

  onSelectTowerRef.current = onSelectTower;
  onViewportChangeRef.current = onViewportChange;
  isPickingRef.current = isPickingLocation;
  onPickLocationRef.current = onPickLocation;

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [DEFAULT_CITY.lat, DEFAULT_CITY.lng],
      zoom: DEFAULT_CITY.zoom,
      minZoom: 5,
      maxZoom: 19,
      maxBounds: L.latLngBounds(IRAN_BOUNDS).pad(0.25),
      zoomControl: false,
      attributionControl: true,
    });

    const clusterGroup = L.markerClusterGroup({
      chunkedLoading: true,
      maxClusterRadius: 50,
      showCoverageOnHover: false,
      spiderfyOnMaxZoom: true,
      zoomToBoundsOnClick: true,
      disableClusteringAtZoom: 17,
      iconCreateFunction: (cluster) => {
        const count = cluster.getChildCount();
        let variant = 'sm';
        let size = 36;
        if (count >= 100) {
          variant = 'lg';
          size = 52;
        } else if (count >= 20) {
          variant = 'md';
          size = 44;
        }
        return L.divIcon({
          html: `<div class="dakal-cluster dakal-cluster--${variant}">${count.toLocaleString('fa-IR')}</div>`,
          className: 'dakal-cluster-icon',
          iconSize: L.point(size, size),
        });
      },
    });

    const coverageLayer = L.layerGroup().addTo(map);
    const selectionRing = L.layerGroup().addTo(map);
    const userLayer = L.layerGroup().addTo(map);
    const pickLayer = L.layerGroup().addTo(map);

    clusterGroup.addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (isPickingRef.current) {
        onPickLocationRef.current({ lat: e.latlng.lat, lng: e.latlng.lng });
        return;
      }
      onSelectTowerRef.current(null);
    });

    const reportViewport = () => {
      const center = map.getCenter();
      onViewportChangeRef.current({
        bounds: toBoundingBox(map.getBounds()),
        zoom: map.getZoom(),
        center: { lat: center.lat, lng: center.lng },
      });
    };

    map.on('moveend zoomend', reportViewport);

    mapRef.current = map;
    clusterGroupRef.current = clusterGroup;
    coverageLayerRef.current = coverageLayer;
    selectionRingRef.current = selectionRing;
    userLayerRef.current = userLayer;
    pickMarkerRef.current = pickLayer;

    onMapReady?.(map);
    reportViewport();

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      clusterGroupRef.current = null;
      coverageLayerRef.current = null;
      selectionRingRef.current = null;
      userLayerRef.current = null;
      pickMarkerRef.current = null;
    };
  }, [onMapReady]);

  // Switch tile layer when baseMapStyle changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const config = TILE_LAYERS[baseMapStyle];
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const layer = L.tileLayer(config.url, {
      attribution: config.attribution,
      maxZoom: config.maxZoom,
      ...(config.subdomains ? { subdomains: config.subdomains } : {}),
    });
    layer.addTo(map);
    layer.bringToBack();
    tileLayerRef.current = layer;
  }, [baseMapStyle]);

  // Sync towers into marker cluster group
  useEffect(() => {
    const cluster = clusterGroupRef.current;
    if (!cluster) return;

    cluster.clearLayers();
    const markers: L.Marker[] = [];

    for (const tower of towers) {
      const op = OPERATORS[tower.operatorId];
      const marker = L.marker([tower.lat, tower.lng], {
        icon: createPinIcon(tower, false),
        keyboard: true,
        title: `${op.nameFa} — ${tower.name}`,
      });

      const tooltipText = `${escapeHtml(op.shortName)} • ${escapeHtml(tower.name)}`;
      marker.bindTooltip(tooltipText, {
        direction: 'top',
        offset: [0, -14],
        opacity: 0.96,
      });

      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        if (isPickingRef.current) {
          onPickLocationRef.current({ lat: tower.lat, lng: tower.lng });
          return;
        }
        onSelectTowerRef.current(tower);
      });

      markers.push(marker);
    }

    cluster.addLayers(markers);
  }, [towers]);

  // Highlight selected tower via overlay ring without rebuilding cluster group
  useEffect(() => {
    const ringLayer = selectionRingRef.current;
    const map = mapRef.current;
    if (!ringLayer || !map) return;

    ringLayer.clearLayers();
    if (!selectedTower) return;

    const op = OPERATORS[selectedTower.operatorId];

    // Subtle visual highlight ring (not a fake coverage claim)
    L.circleMarker([selectedTower.lat, selectedTower.lng], {
      radius: 26,
      color: op.color,
      weight: 2.5,
      opacity: 0.75,
      fillColor: op.color,
      fillOpacity: 0.14,
      interactive: false,
    }).addTo(ringLayer);

    L.marker([selectedTower.lat, selectedTower.lng], {
      icon: createPinIcon(selectedTower, true),
      interactive: false,
      zIndexOffset: 1000,
    }).addTo(ringLayer);

    const currentZoom = map.getZoom();
    map.flyTo([selectedTower.lat, selectedTower.lng], Math.max(currentZoom, 15), {
      duration: 0.55,
    });
  }, [selectedTower]);

  // Fly to requested city/search target
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !targetView) return;
    map.flyTo([targetView.lat, targetView.lng], targetView.zoom, {
      duration: 0.85,
    });
  }, [targetView]);

  // Render user GPS location
  useEffect(() => {
    const userLayer = userLayerRef.current;
    if (!userLayer) return;

    userLayer.clearLayers();
    if (!userLocation) return;

    L.circle([userLocation.lat, userLocation.lng], {
      radius: Math.min(Math.max(userLocation.accuracy, 15), 500),
      color: '#2563eb',
      weight: 1.5,
      fillColor: '#3b82f6',
      fillOpacity: 0.12,
      interactive: false,
    }).addTo(userLayer);

    L.marker([userLocation.lat, userLocation.lng], {
      icon: L.divIcon({
        className: 'dakal-user-dot-wrapper',
        html: '<div class="dakal-user-dot" aria-label="موقعیت فعلی شما"></div>',
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      }),
      interactive: false,
      zIndexOffset: 900,
    }).addTo(userLayer);
  }, [userLocation]);

  // Render optional estimated coverage rings layer
  useEffect(() => {
    const layer = coverageLayerRef.current;
    if (!layer) return;

    layer.clearLayers();
    if (!showCoverageRings) return;

    // Cap to avoid cluttering very dense cities
    const subset = towers.slice(0, 350);
    for (const tower of subset) {
      const op = OPERATORS[tower.operatorId];
      const hasRealRange = typeof tower.rangeMeters === 'number' && tower.rangeMeters > 0;
      const radius = hasRealRange ? Math.min(Math.max(tower.rangeMeters!, 120), 2500) : 450;

      L.circle([tower.lat, tower.lng], {
        radius,
        color: op.color,
        weight: hasRealRange ? 1.5 : 1,
        opacity: hasRealRange ? 0.5 : 0.35,
        dashArray: hasRealRange ? undefined : '5 5',
        fillColor: op.color,
        fillOpacity: hasRealRange ? 0.08 : 0.05,
        interactive: false,
      }).addTo(layer);
    }
  }, [showCoverageRings, towers]);

  // Render user-picked draft pin while submitting a tower
  useEffect(() => {
    const layer = pickMarkerRef.current;
    if (!layer) return;

    layer.clearLayers();
    if (!pickedCoords) return;

    L.circleMarker([pickedCoords.lat, pickedCoords.lng], {
      radius: 10,
      color: '#0f172a',
      weight: 3,
      fillColor: '#14b8a6',
      fillOpacity: 0.95,
      interactive: false,
    }).addTo(layer);
  }, [pickedCoords]);

  return (
    <div
      ref={containerRef}
      className={`h-full w-full outline-none${isPickingLocation ? ' map-picking-cursor' : ''}`}
      role="application"
      aria-label="نقشه تعاملی دکل‌های مخابراتی ایران"
    />
  );
}
