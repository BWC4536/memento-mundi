import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { DEFAULT_TILE_URL, MAX_ZOOM, MIN_ZOOM, OSM_ATTRIBUTION, pinHtml, type AtlasPlace } from "./atlas-map-utils";

/** Más cerca de esto no se encuadra solo: con un único sitio se perdería el contexto. */
const FRAME_MAX_ZOOM = 6;

const reducedMotion = () => document.documentElement.classList.contains("reduce-motion") || !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Enseña los sitios. Si caben todos con las chinchetas a la vista, los encuadra; si no, centra el grupo más numeroso
 * sin cambiar el zoom, para que al acercar aparezcan chinchetas y no el mar.
 */
function framePlaces(map: L.Map, places: AtlasPlace[], revealZoom: number) {
  const all = L.latLngBounds(places.map((place) => [place.lat, place.lng]));
  const padding = L.point(48, 96);
  const fit = map.getBoundsZoom(all, false, padding);
  if (fit >= revealZoom) {
    map.setView(all.getCenter(), Math.min(fit, FRAME_MAX_ZOOM), { animate: false });
    return;
  }
  const half = map.getSize().subtract(padding).divideBy(2);
  const groups = places.map((origin) => {
    const middle = map.project([origin.lat, origin.lng], revealZoom);
    return places.filter((place) => {
      const offset = map.project([place.lat, place.lng], revealZoom).subtract(middle);
      return Math.abs(offset.x) <= half.x && Math.abs(offset.y) <= half.y;
    });
  });
  const best = groups.reduce((winner, group) => (group.length > winner.length ? group : winner));
  map.setView(L.latLngBounds(best.map((place) => [place.lat, place.lng])).getCenter(), map.getZoom(), { animate: false });
}

export type { AtlasPlace } from "./atlas-map-utils";

/**
 * Mapa del atlas con Leaflet + OpenStreetMap (sin claves ni cuentas).
 * Arrastre con ratón o dedo, pellizco táctil, doble toque/clic para acercar y
 * zoom con la rueda solo cuando el mapa tiene el foco (para no atrapar el scroll de la página).
 */

export type AtlasMapHandle = {
  zoomBy: (delta: number) => void;
  flyToPlace: (id: string, zoom?: number) => void;
};

type Props = {
  places: AtlasPlace[];
  selectedId?: string | null;
  initialCenter?: [number, number];
  initialZoom?: number;
  /** Las chinchetas aparecen al llegar a este zoom. */
  revealZoom?: number;
  className?: string;
  onSelect: (id: string) => void;
  onZoomChange?: (zoom: number) => void;
  /** Se llama si las teselas no se pueden descargar (sin red o servidor caído). */
  onTilesError?: () => void;
};

const AtlasMap = forwardRef<AtlasMapHandle, Props>(function AtlasMap(
  { places, selectedId, initialCenter = [25, 8], initialZoom = 2, revealZoom = 4, className = "", onSelect, onZoomChange, onTilesError },
  ref,
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef(new globalThis.Map<string, L.Marker>());
  const layerRef = useRef<L.LayerGroup | null>(null);
  // Zoom al que se dirige el mapa mientras anima: así varios toques seguidos en + suman en lugar de repetirse.
  const targetZoomRef = useRef<number | null>(null);
  // En cuanto la persona mueve el mapa, ya no se vuelve a encuadrar solo.
  const movedRef = useRef(false);
  const framedRef = useRef("");
  const callbacks = useRef({ onSelect, onZoomChange, onTilesError, places, revealZoom });
  callbacks.current = { onSelect, onZoomChange, onTilesError, places, revealZoom };

  useImperativeHandle(ref, () => ({
    zoomBy: (delta) => {
      const map = mapRef.current;
      if (!map) return;
      movedRef.current = true;
      const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, (targetZoomRef.current ?? map.getZoom()) + delta));
      targetZoomRef.current = next;
      map.setZoom(next);
    },
    flyToPlace: (id, zoom = 7) => {
      const place = callbacks.current.places.find((item) => item.id === id);
      const map = mapRef.current;
      if (!place || !map) return;
      movedRef.current = true;
      if (reducedMotion()) map.setView([place.lat, place.lng], zoom, { animate: false });
      else map.flyTo([place.lat, place.lng], zoom, { duration: 0.8 });
    },
  }));

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const map = L.map(container, {
      center: initialCenter,
      zoom: initialZoom,
      minZoom: MIN_ZOOM,
      maxZoom: MAX_ZOOM,
      zoomControl: false,
      attributionControl: true,
      worldCopyJump: false,
      maxBounds: [[-85, -180], [85, 180]],
      maxBoundsViscosity: 1,
      scrollWheelZoom: false,
      zoomSnap: 0.5,
      inertia: true,
      bounceAtZoomLimits: false,
    });
    map.attributionControl.setPrefix(false);

    const tileUrl = (import.meta.env.VITE_MAP_TILE_URL as string | undefined) || DEFAULT_TILE_URL;
    let loaded = 0;
    let failed = 0;
    L.tileLayer(tileUrl, { maxZoom: 19, noWrap: true, attribution: OSM_ATTRIBUTION })
      .on("tileload", () => {
        loaded += 1;
      })
      .on("tileerror", () => {
        failed += 1;
        if (loaded === 0 && failed === 6) callbacks.current.onTilesError?.();
      })
      .addTo(map);

    const layer = L.layerGroup();
    layerRef.current = layer;
    mapRef.current = map;

    const syncMarkers = () => {
      const zoom = map.getZoom();
      callbacks.current.onZoomChange?.(zoom);
      if (zoom >= callbacks.current.revealZoom) layer.addTo(map);
      else layer.remove();
    };
    map.on("zoomend", () => {
      // Leaflet descarta un zoom nuevo mientras anima el anterior: si había toques en cola, se aplican ahora.
      const target = targetZoomRef.current;
      if (target !== null && Math.abs(target - map.getZoom()) > 0.01) map.setZoom(target);
      else targetZoomRef.current = null;
      syncMarkers();
    });

    // La rueda hace zoom solo cuando el mapa tiene el foco (clic o toque).
    map.on("click focus", () => map.scrollWheelZoom.enable());
    map.on("mouseout blur", () => map.scrollWheelZoom.disable());

    syncMarkers();

    const moved = () => {
      movedRef.current = true;
    };
    map.on("dragstart dblclick", moved);
    const onKey = (event: KeyboardEvent) => {
      if (/^(Arrow|[+=-]$)/.test(event.key)) moved();
    };
    const onTouch = (event: TouchEvent) => {
      if (event.touches.length > 1) moved();
    };
    container.addEventListener("keydown", onKey);
    container.addEventListener("wheel", moved, { passive: true });
    container.addEventListener("touchstart", onTouch, { passive: true });

    // Si el contenedor cambia de tamaño (giro del móvil, cambio de layout) el mapa se reajusta.
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => map.invalidateSize()) : null;
    observer?.observe(container);

    return () => {
      observer?.disconnect();
      container.removeEventListener("keydown", onKey);
      container.removeEventListener("wheel", moved);
      container.removeEventListener("touchstart", onTouch);
      framedRef.current = "";
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
      markersRef.current.clear();
    };
    // El mapa se crea una sola vez; los cambios llegan por la ref de callbacks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Las chinchetas se rehacen cuando cambian los sitios (p. ej. al terminar de cargar los scrapbooks).
  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    layer.clearLayers();
    markersRef.current.clear();
    for (const place of places) {
      const marker = L.marker([place.lat, place.lng], {
        icon: L.divIcon({ className: "atlas-pin", html: pinHtml(place, place.id === selectedId), iconSize: [0, 0] }),
        keyboard: true,
        title: place.city,
      });
      marker.on("click", () => callbacks.current.onSelect(place.id));
      marker.addTo(layer);
      markersRef.current.set(place.id, marker);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [places]);

  // Al cargar (o cambiar) los sitios se encuadran, salvo que ya se haya movido el mapa.
  useEffect(() => {
    const map = mapRef.current;
    const key = places.map((place) => `${place.id}:${place.lat},${place.lng}`).join("|");
    if (!map || !places.length || movedRef.current || key === framedRef.current) return;
    framedRef.current = key;
    framePlaces(map, places, callbacks.current.revealZoom);
  }, [places]);

  useEffect(() => {
    for (const place of places) {
      markersRef.current.get(place.id)?.setIcon(L.divIcon({ className: "atlas-pin", html: pinHtml(place, place.id === selectedId), iconSize: [0, 0] }));
    }
  }, [places, selectedId]);

  return <div ref={containerRef} role="application" aria-label="Mapa del atlas: arrastra para moverte y pellizca para acercar" className={`atlas-map ${className}`} />;
});

export default AtlasMap;
