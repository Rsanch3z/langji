"use client";

export const dynamic = "force-dynamic";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import BottomNav from "@/components/BottomNav";
import { cachedFetch } from "@/lib/page-cache";

type AnimalMarker = {
  animal_id: string;
  species: string;
  name: string | null;
  lat: number;
  lng: number;
  collected: boolean;
  photo_url: string | null;
};

type PartnerPin = {
  org_id: string;
  name: string;
  org_type: string;
  lat: number;
  lng: number;
  address: string | null;
  phone: string | null;
};

// 合作機構 pin
function makePartnerEl(p: PartnerPin): HTMLElement {
  const el = document.createElement("div");
  const color = p.org_type === "vet_hospital" ? "#1A6B8A"
    : p.org_type === "shelter" ? "#7B4F20"
    : p.org_type === "gov_dept" ? "#2F5D50"
    : "#666";
  const icon = p.org_type === "vet_hospital" ? "✚"
    : p.org_type === "shelter" ? "⌂"
    : "●";
  el.style.cssText = `
    width: 32px; height: 32px; border-radius: 8px;
    background: ${color}; color: white; font-size: 15px;
    display: flex; align-items: center; justify-content: center;
    box-shadow: 0 1px 6px rgba(0,0,0,0.25); cursor: pointer;
  `;
  el.textContent = icon;
  return el;
}

// 建立已收藏動物的圓形頭像 HTML 標記
function makeCollectedEl(m: AnimalMarker): HTMLElement {
  const el = document.createElement("div");
  el.style.cssText = `
    width: 44px; height: 44px; border-radius: 50%;
    border: 2.5px solid #2F5D50; overflow: hidden;
    background: #F4EFE6; cursor: pointer;
    box-shadow: 0 1px 6px rgba(0,0,0,0.18);
  `;
  if (m.photo_url) {
    const img = document.createElement("img");
    img.src = m.photo_url;
    img.style.cssText = "width:100%;height:100%;object-fit:cover;";
    el.appendChild(img);
  } else {
    el.style.background = "#2F5D50";
    el.style.display = "flex";
    el.style.alignItems = "center";
    el.style.justifyContent = "center";
    el.innerHTML = `<svg viewBox="0 0 24 24" fill="white" width="22" height="22">
      ${m.species === "cat"
        ? '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z"/>'
        : '<path d="M4.5 11.5c0-4.14 3.36-7.5 7.5-7.5s7.5 3.36 7.5 7.5S16.14 19 12 19s-7.5-3.36-7.5-7.5zM12 7c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 10c-2.67 0-5.33-1.33-6-2 1-1.5 3.5-2.5 6-2.5s5 1 6 2.5c-.67.67-3.33 2-6 2z"/>'}
    </svg>`;
  }
  return el;
}

// 建立未收藏動物的剪影 + 虛線網格框 HTML 標記
function makeUncollectedEl(m: AnimalMarker): HTMLElement {
  const el = document.createElement("div");
  el.style.cssText = `
    width: 44px; height: 44px;
    border: 1.5px dashed #D9D1C3; border-radius: 8px;
    background: rgba(244,239,230,0.85);
    display: flex; align-items: center; justify-content: center;
    cursor: pointer;
  `;
  el.innerHTML = `<svg viewBox="0 0 24 24" fill="#2B2B2B" width="24" height="24" opacity="0.3">
    ${m.species === "cat"
      ? '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z"/>'
      : '<path d="M4.5 11.5c0-4.14 3.36-7.5 7.5-7.5s7.5 3.36 7.5 7.5S16.14 19 12 19s-7.5-3.36-7.5-7.5zM12 7c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 10c-2.67 0-5.33-1.33-6-2 1-1.5 3.5-2.5 6-2.5s5 1 6 2.5c-.67.67-3.33 2-6 2z"/>'}
  </svg>`;
  return el;
}

const TAIWAN_CENTER: [number, number] = [120.9738, 23.9739];
const LOC_STORAGE_KEY = "langji_last_lnglat";

function getInitialCenter(): [number, number] {
  try {
    const stored = localStorage.getItem(LOC_STORAGE_KEY);
    if (stored) {
      const [lng, lat] = JSON.parse(stored);
      if (typeof lng === "number" && typeof lat === "number") return [lng, lat];
    }
  } catch {}
  return TAIWAN_CENTER;
}

export default function MapPage() {
  const router = useRouter();
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("maplibre-gl").Map | null>(null);
  const markerInstancesRef = useRef<import("maplibre-gl").Marker[]>([]);
  const [animals, setAnimals] = useState<AnimalMarker[]>([]);
  const [partners, setPartners] = useState<PartnerPin[]>([]);
  const [mapReady, setMapReady] = useState(false);

  // 載入動物資料 + 合作機構
  useEffect(() => {
    cachedFetch<{ markers?: AnimalMarker[]; partners?: PartnerPin[]; error?: string }>("/api/map")
      .then(d => {
        setAnimals(d.markers ?? []);
        setPartners(d.partners ?? []);
      })
      .catch(() => {});
  }, []);

  // 初始化 MapLibre
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    import("maplibre-gl").then(({ Map, NavigationControl, GeolocateControl, setWorkerUrl }) => {
      if (!mapContainerRef.current) return;
      setWorkerUrl("/maplibre-gl-worker.mjs");
      const initialCenter = getInitialCenter();
      const initialZoom = initialCenter === TAIWAN_CENTER ? 7 : 15;
      const map = new Map({
        container: mapContainerRef.current,
        style: "https://tiles.openfreemap.org/styles/liberty",
        center: initialCenter,
        zoom: initialZoom,
        attributionControl: false,
      });

      mapRef.current = map;
      map.addControl(new NavigationControl({ showCompass: false }), "bottom-right");

      const geolocate = new GeolocateControl({
        positionOptions: { enableHighAccuracy: true },
        trackUserLocation: true,
      });
      map.addControl(geolocate, "bottom-right");

      // 取得位置後存入 localStorage，下次直接定位到這裡
      geolocate.on("geolocate", (e: { coords: { longitude: number; latitude: number } }) => {
        try {
          localStorage.setItem(LOC_STORAGE_KEY, JSON.stringify([e.coords.longitude, e.coords.latitude]));
        } catch {}
      });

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

  // 地圖就緒且有資料後，放置 HTML 標記
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;

    import("maplibre-gl").then(({ Marker, Popup }) => {
      // 清除舊標記
      markerInstancesRef.current.forEach(mk => mk.remove());
      markerInstancesRef.current = [];

      // 合作機構 pins
      partners.forEach(p => {
        const el = makePartnerEl(p);
        const orgTypeLabel: Record<string, string> = {
          gov_dept: "政府機構", ngo: "動保團體",
          vet_hospital: "合作獸醫院", shelter: "收容/收養中心", station: "借籠點",
        };
        const popup = new Popup({ offset: 25, closeButton: false })
          .setHTML(`<div style="font-family:sans-serif;font-size:13px;color:#1F2A24;padding:2px 4px">
            <strong>${p.name}</strong>
            <div style="font-size:11px;color:#5B655E">${orgTypeLabel[p.org_type] ?? p.org_type}</div>
            ${p.address ? `<div style="font-size:11px;color:#5B655E;margin-top:2px">${p.address}</div>` : ""}
            ${p.phone ? `<div style="font-size:11px;color:#5B655E">${p.phone}</div>` : ""}
          </div>`);
        const marker = new Marker({ element: el })
          .setLngLat([p.lng, p.lat])
          .setPopup(popup)
          .addTo(map);
        markerInstancesRef.current.push(marker);
      });

      animals.forEach(m => {
        const el = m.collected ? makeCollectedEl(m) : makeUncollectedEl(m);

        // popup 顯示名字
        const popupHtml = m.collected
          ? `<div style="font-family:sans-serif;font-size:13px;color:#1F2A24;padding:2px 4px">
               <strong>${m.name ?? m.species === "cat" ? "貓" : "狗"}</strong>
               <div style="font-size:11px;color:#5B655E">點擊查看詳情</div>
             </div>`
          : `<div style="font-family:sans-serif;font-size:13px;color:#5B655E;padding:2px 4px">???（未收藏）</div>`;

        const popup = new Popup({ offset: 25, closeButton: false })
          .setHTML(popupHtml);

        const marker = new Marker({ element: el })
          .setLngLat([m.lng, m.lat])
          .setPopup(popup)
          .addTo(map);

        // 點擊已收藏的動物跳到個體頁
        if (m.collected) {
          el.addEventListener("click", () => {
            router.push(`/animals/${m.animal_id}`);
          });
        }

        markerInstancesRef.current.push(marker);
      });
    });
  }, [mapReady, animals, partners, router]);

  return (
    <div style={{ height: "100dvh", display: "flex", flexDirection: "column", backgroundColor: "var(--paper)" }}>
      <div style={{ flex: 1, position: "relative", overflow: "hidden", minHeight: 0 }}>
        <div ref={mapContainerRef} style={{ position: "absolute", inset: 0 }} />

        {/* Attribution */}
        <div style={{ position: "absolute", bottom: 8, left: 8, fontSize: 9, color: "rgba(0,0,0,0.5)", fontFamily: "var(--font-mono)", backgroundColor: "rgba(255,255,255,0.8)", padding: "2px 6px", borderRadius: 4, zIndex: 1 }}>
          © <a href="https://openfreemap.org" target="_blank" rel="noreferrer" style={{ color: "inherit" }}>OpenFreeMap</a>{" "}
          © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" style={{ color: "inherit" }}>OpenStreetMap</a>
        </div>

        {mapReady && animals.length === 0 && (
          <div style={{ position: "absolute", top: 16, left: "50%", transform: "translateX(-50%)", backgroundColor: "var(--paper-raised)", border: "1px solid var(--line)", borderRadius: 10, padding: "10px 16px", fontSize: 13, color: "var(--ink-soft)", fontFamily: "var(--font-body)", whiteSpace: "nowrap", zIndex: 1 }}>
            附近還沒有目擊紀錄
          </div>
        )}
      </div>

      <BottomNav />
    </div>
  );
}
