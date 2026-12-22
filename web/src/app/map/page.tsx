"use client";

export const dynamic = "force-dynamic";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import BottomNav from "@/components/BottomNav";

type Marker = {
  animal_id: string;
  species: string;
  name: string | null;
  lat: number;
  lng: number;
  collected: boolean;
  photo_url: string | null;
};

export default function MapPage() {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("maplibre-gl").Map | null>(null);
  const [markers, setMarkers] = useState<Marker[]>([]);
  const [mapReady, setMapReady] = useState(false);

  // 載入地圖資料
  useEffect(() => {
    fetch("/api/map")
      .then(r => r.json())
      .then(d => setMarkers(d.markers ?? []));
  }, []);

  // 初始化 MapLibre
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    import("maplibre-gl").then(({ Map, NavigationControl, GeolocateControl }) => {
      if (!mapContainerRef.current) return;
      const map = new Map({
        container: mapContainerRef.current,
        style: "https://tiles.openfreemap.org/styles/liberty",
        center: [120.9738, 23.9739],
        zoom: 7,
        attributionControl: false,
      });

      mapRef.current = map;
      map.addControl(new NavigationControl({ showCompass: false }), "bottom-right");

      const geolocate = new GeolocateControl({
        positionOptions: { enableHighAccuracy: true },
        trackUserLocation: true,
      });
      map.addControl(geolocate, "bottom-right");

      map.on("load", () => {
        map.resize();
        setMapReady(true);
        geolocate.trigger();
      });
    });

    return () => {
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  // markers 或地圖就緒後更新 GeoJSON（解決 closure 問題）
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;

    const geojson: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: markers.map(m => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [m.lng, m.lat] },
        properties: { ...m },
      })),
    };

    if (map.getSource("animals")) {
      (map.getSource("animals") as import("maplibre-gl").GeoJSONSource).setData(geojson);
    } else {
      map.addSource("animals", { type: "geojson", data: geojson });

      // 未收藏：淡色圓點
      map.addLayer({
        id: "uncollected",
        type: "circle",
        source: "animals",
        filter: ["==", ["get", "collected"], false],
        paint: {
          "circle-radius": 14,
          "circle-color": "#F4EFE6",
          "circle-stroke-color": "#D9D1C3",
          "circle-stroke-width": 1,
          "circle-opacity": 0.85,
        },
      });

      // 已收藏：moss 圓點
      map.addLayer({
        id: "collected",
        type: "circle",
        source: "animals",
        filter: ["==", ["get", "collected"], true],
        paint: {
          "circle-radius": 18,
          "circle-color": "#2F5D50",
          "circle-stroke-color": "#2F5D50",
          "circle-stroke-width": 2,
          "circle-opacity": 0.9,
        },
      });
    }
  }, [mapReady, markers]);

  return (
    <div style={{ height: "100dvh", display: "flex", flexDirection: "column", backgroundColor: "var(--paper)", maxWidth: 390, margin: "0 auto" }}>
      <div style={{ flex: 1, position: "relative", overflow: "hidden", minHeight: 0 }}>
        <div ref={mapContainerRef} style={{ position: "absolute", inset: 0 }} />

        {/* Attribution */}
        <div style={{ position: "absolute", bottom: 8, left: 8, fontSize: 9, color: "rgba(0,0,0,0.5)", fontFamily: "var(--font-mono)", backgroundColor: "rgba(255,255,255,0.8)", padding: "2px 6px", borderRadius: 4, zIndex: 1 }}>
          © <a href="https://openfreemap.org" target="_blank" rel="noreferrer" style={{ color: "inherit" }}>OpenFreeMap</a>{" "}
          © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" style={{ color: "inherit" }}>OpenStreetMap</a>
        </div>

        {mapReady && markers.length === 0 && (
          <div style={{ position: "absolute", top: 16, left: "50%", transform: "translateX(-50%)", backgroundColor: "var(--paper-raised)", border: "1px solid var(--line)", borderRadius: 10, padding: "10px 16px", fontSize: 13, color: "var(--ink-soft)", fontFamily: "var(--font-body)", whiteSpace: "nowrap", zIndex: 1 }}>
            附近還沒有目擊紀錄
          </div>
        )}
      </div>

      <BottomNav />
    </div>
  );
}
