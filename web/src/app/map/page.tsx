"use client";

export const dynamic = "force-dynamic";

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
  const mapRef = useRef<HTMLDivElement>(null);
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
    if (!mapRef.current) return;
    let map: import("maplibre-gl").Map;

    import("maplibre-gl").then(({ Map, NavigationControl }) => {
      map = new Map({
        container: mapRef.current!,
        style: "https://tiles.openfreemap.org/styles/liberty",
        center: [120.9738, 23.9739], // 台灣中心
        zoom: 7,
        attributionControl: false,
      });

      map.addControl(new NavigationControl({ showCompass: false }), "bottom-right");

      map.on("load", () => {
        setMapReady(true);

        // 將 markers 資料加到地圖
        map.addSource("animals", {
          type: "geojson",
          data: {
            type: "FeatureCollection",
            features: markers.map(m => ({
              type: "Feature",
              geometry: { type: "Point", coordinates: [m.lng, m.lat] },
              properties: { ...m },
            })),
          },
        });

        // 未收藏：淡色剪影圓點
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

        // 已收藏：moss 外框圓點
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
      });
    });

    return () => { map?.remove(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div style={{ height: "100dvh", display: "flex", flexDirection: "column", backgroundColor: "var(--paper)", maxWidth: 390, margin: "0 auto" }}>
      {/* Map container */}
      <div style={{ flex: 1, position: "relative", overflow: "hidden" }}>
        <div ref={mapRef} style={{ width: "100%", height: "100%" }} />

        {/* Attribution */}
        <div style={{ position: "absolute", bottom: 8, left: 8, fontSize: 9, color: "rgba(0,0,0,0.5)", fontFamily: "var(--font-mono)", backgroundColor: "rgba(255,255,255,0.8)", padding: "2px 6px", borderRadius: 4 }}>
          © <a href="https://openfreemap.org" target="_blank" rel="noreferrer" style={{ color: "inherit" }}>OpenFreeMap</a>{" "}
          © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" style={{ color: "inherit" }}>OpenStreetMap</a>
        </div>

        {/* 未登入或無資料提示 */}
        {mapReady && markers.length === 0 && (
          <div style={{ position: "absolute", top: 16, left: "50%", transform: "translateX(-50%)", backgroundColor: "var(--paper-raised)", border: "1px solid var(--line)", borderRadius: 10, padding: "10px 16px", fontSize: 13, color: "var(--ink-soft)", fontFamily: "var(--font-body)", whiteSpace: "nowrap" }}>
            附近還沒有目擊紀錄
          </div>
        )}
      </div>

      <BottomNav />
    </div>
  );
}
