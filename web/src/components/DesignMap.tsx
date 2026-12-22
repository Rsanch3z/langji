"use client";

import { useEffect, useRef } from "react";
import "maplibre-gl/dist/maplibre-gl.css";

const DEMO_CLINICS = [
  { lng: 121.566, lat: 25.034, name: "東區動物醫院" },
  { lng: 121.558, lat: 25.030, name: "仁愛寵物醫院" },
  { lng: 121.572, lat: 25.038, name: "信義動物醫院" },
];

const DEMO_ANIMALS = [
  { lng: 121.562, lat: 25.032, type: "cat", name: "橘柚" },
  { lng: 121.564, lat: 25.036, type: "dog", name: "No.0038" },
  { lng: 121.569, lat: 25.033, type: "cat", name: "No.0051" },
  { lng: 121.555, lat: 25.035, type: "dog", name: "小黑" },
];

export default function DesignMap() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    let map: import("maplibre-gl").Map | null = null;

    import("maplibre-gl").then(({ Map, Marker, Popup }) => {
      map = new Map({
        container: containerRef.current!,
        style: "https://tiles.openfreemap.org/styles/liberty",
        center: [121.563, 25.034],
        zoom: 13.5,
        attributionControl: false,
      });

      map.on("load", () => {
        DEMO_CLINICS.forEach((c) => {
          const el = document.createElement("div");
          el.style.cssText =
            "width:28px;height:28px;border-radius:50%;background:var(--moss);display:flex;align-items:center;justify-content:center;border:2px solid var(--paper);box-shadow:0 1px 4px rgba(0,0,0,.3);font-size:11px;font-weight:600;cursor:pointer;color:var(--paper);font-family:sans-serif;";
          el.textContent = "醫";
          new Marker({ element: el })
            .setLngLat([c.lng, c.lat])
            .setPopup(
              new Popup({ offset: 20, closeButton: false }).setHTML(
                `<strong style="font-size:12px">${c.name}</strong><br><span style="font-size:11px;color:var(--ink-soft)">寵物醫院</span>`
              )
            )
            .addTo(map!);
        });

        DEMO_ANIMALS.forEach((a) => {
          const color = a.name.startsWith("No.") ? "var(--silhouette)" : "var(--persimmon)";
          const el = document.createElement("div");
          el.style.cssText = `width:24px;height:24px;border-radius:50%;background:${color};display:flex;align-items:center;justify-content:center;border:2px solid var(--paper);box-shadow:0 1px 4px rgba(0,0,0,.3);font-size:10px;font-weight:600;cursor:pointer;color:var(--paper);font-family:sans-serif;`;
          el.textContent = a.type === "cat" ? "貓" : "狗";
          new Marker({ element: el })
            .setLngLat([a.lng, a.lat])
            .setPopup(
              new Popup({ offset: 18, closeButton: false }).setHTML(
                `<strong style="font-size:12px">${a.name}</strong><br><span style="font-size:11px;color:var(--ink-soft)">${a.type === "cat" ? "貓" : "狗"} · 目擊位置</span>`
              )
            )
            .addTo(map!);
        });
      });
    });

    return () => {
      map?.remove();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      style={{ width: "100%", height: "280px", borderRadius: "14px", overflow: "hidden" }}
      aria-label="示意地圖：顯示動物目擊位置與附近寵物醫院"
    />
  );
}
