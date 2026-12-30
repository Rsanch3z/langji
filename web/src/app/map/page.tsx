"use client";

export const dynamic = "force-dynamic";

import "maplibre-gl/dist/maplibre-gl.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Cat, Dog, Camera, X } from "@phosphor-icons/react";
import BottomNav from "@/components/BottomNav";

type AnimalMarker = {
  animal_id: string;
  species: string;
  name: string | null;
  coat_color: string | null;
  lat: number;
  lng: number;
  radius_m: number;
  collected: boolean;
  photo_url: string | null;
  intensity: number;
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

// 收藏動物的小圓形中心標記（36px，放在圓圈中心）
function makeCollectedEl(m: AnimalMarker): HTMLElement {
  const el = document.createElement("div");
  el.style.cssText = `
    width: 36px; height: 36px; border-radius: 50%;
    border: 2px solid #2F5D50; overflow: hidden;
    background: #F4EFE6; cursor: pointer;
    box-shadow: 0 1px 5px rgba(0,0,0,0.2);
    pointer-events: auto;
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
    el.innerHTML = `<svg viewBox="0 0 24 24" fill="white" width="18" height="18">
      ${m.species === "cat"
        ? '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z"/>'
        : '<path d="M4.5 11.5c0-4.14 3.36-7.5 7.5-7.5s7.5 3.36 7.5 7.5S16.14 19 12 19s-7.5-3.36-7.5-7.5zM12 7c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 10c-2.67 0-5.33-1.33-6-2 1-1.5 3.5-2.5 6-2.5s5 1 6 2.5c-.67.67-3.33 2-6 2z"/>'}
    </svg>`;
  }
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
  const mapLayerCleanupRef = useRef<(() => void) | null>(null);
  const [animals, setAnimals] = useState<AnimalMarker[]>([]);
  const [partners, setPartners] = useState<PartnerPin[]>([]);
  const [mapReady, setMapReady] = useState(false);
  const [peekedAnimal, setPeekedAnimal] = useState<{ species: string; coat_color: string | null } | null>(null);
  const fetchMapDataRef = useRef<((lat: number, lng: number) => void) | null>(null);

  const fetchMapData = useCallback((lat: number, lng: number) => {
    fetch(`/api/map?lat=${lat}&lng=${lng}`)
      .then(r => r.json())
      .then((d: { markers?: AnimalMarker[]; partners?: PartnerPin[] }) => {
        setAnimals(d.markers ?? []);
        setPartners(d.partners ?? []);
      })
      .catch(() => {});
  }, []);

  // 保持 ref 同步，讓 geolocate callback 可存取最新版本
  useEffect(() => { fetchMapDataRef.current = fetchMapData; }, [fetchMapData]);

  // 初始拉取：用 localStorage 快取位置（SPEC §5.5.1）
  useEffect(() => {
    const [lng, lat] = getInitialCenter();
    fetchMapData(lat, lng);
  }, [fetchMapData]);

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

      geolocate.on("geolocate", (e: { coords: { longitude: number; latitude: number } }) => {
        const newLat = e.coords.latitude;
        const newLng = e.coords.longitude;
        try {
          localStorage.setItem(LOC_STORAGE_KEY, JSON.stringify([newLng, newLat]));
        } catch {}
        // 位置更新後重新拉資料，確保 15km 範圍以實際位置為準
        fetchMapDataRef.current?.(newLat, newLng);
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

  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;

    // 清除上一次的 layer/source 與 HTML 標記
    mapLayerCleanupRef.current?.();
    markerInstancesRef.current.forEach(mk => mk.remove());
    markerInstancesRef.current = [];

    import("maplibre-gl").then(({ Marker, Popup }) => {
      // 合作機構 pins（不變）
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

      // 動物活動範圍圓圈（GeoJSON layer）
      const features = animals.map(m => ({
        type: "Feature" as const,
        properties: {
          animal_id: m.animal_id,
          collected: m.collected,
          species: m.species,
          name: m.name ?? (m.species === "cat" ? "貓" : "狗"),
          coat_color: m.coat_color ?? null,
          radius_m: m.radius_m,
          intensity: m.intensity ?? 0.4,
        },
        geometry: { type: "Point" as const, coordinates: [m.lng, m.lat] },
      }));

      map.addSource("animal-ranges", {
        type: "geojson",
        data: { type: "FeatureCollection", features },
      });

      // 半透明圓圈：活動範圍示意
      // circle-opacity 與 circle-stroke-opacity 依 intensity 動態計算：
      //   intensity ∈ [0,1]，由紀錄數量（越多越深）與新鮮度（越新越明顯）決定
      map.addLayer({
        id: "animal-range-fill",
        type: "circle",
        source: "animal-ranges",
        paint: {
          "circle-color": ["case", ["get", "collected"], "#2F5D50", "#8B8B8B"],
          // fill opacity: 0.05（intensity=0）→ 0.22（intensity=1）
          "circle-opacity": [
            "+", 0.05,
            ["*", ["get", "intensity"], 0.17],
          ],
          "circle-stroke-color": ["case", ["get", "collected"], "#2F5D50", "#8B8B8B"],
          "circle-stroke-width": 1.5,
          // stroke opacity: collected 0.25→0.65；uncollected 0.10→0.30
          "circle-stroke-opacity": [
            "case", ["get", "collected"],
            ["+", 0.25, ["*", ["get", "intensity"], 0.40]],
            ["+", 0.10, ["*", ["get", "intensity"], 0.20]],
          ],
          // 半徑：依縮放換算台灣緯度（~25°N）的公尺→像素比
          "circle-radius": [
            "interpolate", ["exponential", 2], ["zoom"],
            10, ["max", 8, ["*", ["get", "radius_m"], 0.01444]],
            15, ["max", 16, ["*", ["get", "radius_m"], 0.4621]],
          ],
          "circle-pitch-alignment": "map",
        },
      } as Parameters<typeof map.addLayer>[0]);

      // 事件處理
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const handleClick = (e: any) => {
        if (!e.features?.length) return;
        const p = e.features[0].properties as Record<string, unknown>;
        if (p.collected) {
          router.push(`/animals/${p.animal_id}`);
        } else {
          setPeekedAnimal({ species: p.species as string, coat_color: (p.coat_color as string | null) ?? null });
        }
      };
      const handleEnter = () => { map.getCanvas().style.cursor = "pointer"; };
      const handleLeave = () => { map.getCanvas().style.cursor = ""; };

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (map as any).on("click", "animal-range-fill", handleClick);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (map as any).on("mouseenter", "animal-range-fill", handleEnter);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (map as any).on("mouseleave", "animal-range-fill", handleLeave);

      // 收藏動物的小圓形相片標記（放在圓圈中心）
      animals.forEach(m => {
        if (!m.collected) return;
        const el = makeCollectedEl(m);
        el.addEventListener("click", () => router.push(`/animals/${m.animal_id}`));
        const marker = new Marker({ element: el })
          .setLngLat([m.lng, m.lat])
          .addTo(map);
        markerInstancesRef.current.push(marker);
      });

      // 儲存清理函式
      mapLayerCleanupRef.current = () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (map as any).off("click", "animal-range-fill", handleClick);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (map as any).off("mouseenter", "animal-range-fill", handleEnter);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (map as any).off("mouseleave", "animal-range-fill", handleLeave);
        if (map.getLayer("animal-range-fill")) map.removeLayer("animal-range-fill");
        if (map.getSource("animal-ranges")) map.removeSource("animal-ranges");
      };
    });
  }, [mapReady, animals, partners, router]);

  const COAT_LABEL: Record<string, string> = {
    white: "白色", black: "黑色", gray: "灰色", orange: "橘色",
    brown: "棕色", cream: "奶油色", mixed: "雜色", calico: "三花",
    tabby: "虎斑", tuxedo: "賓士", bicolor: "雙色",
  };

  return (
    <div style={{ height: "100dvh", display: "flex", flexDirection: "column", backgroundColor: "var(--paper)" }}>
      <div style={{ flex: 1, position: "relative", overflow: "hidden", minHeight: 0 }}>
        <div ref={mapContainerRef} style={{ position: "absolute", inset: 0 }} />

        <div style={{ position: "absolute", bottom: 8, left: 8, fontSize: 9, color: "rgba(0,0,0,0.5)", fontFamily: "var(--font-mono)", backgroundColor: "rgba(255,255,255,0.8)", padding: "2px 6px", borderRadius: 4, zIndex: 1 }}>
          © <a href="https://openfreemap.org" target="_blank" rel="noreferrer" style={{ color: "inherit" }}>OpenFreeMap</a>{" "}
          © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" style={{ color: "inherit" }}>OpenStreetMap</a>
        </div>

        {mapReady && animals.length === 0 && (
          <div style={{ position: "absolute", top: 16, left: "50%", transform: "translateX(-50%)", backgroundColor: "var(--paper-raised)", border: "1px solid var(--line)", borderRadius: 10, padding: "10px 16px", fontSize: 13, color: "var(--ink-soft)", fontFamily: "var(--font-body)", whiteSpace: "nowrap", zIndex: 1 }}>
            附近還沒有目擊紀錄
          </div>
        )}

        {/* 未收藏動物底部卡片 */}
        {peekedAnimal && (
          <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, zIndex: 10, padding: "0 16px 16px" }}>
            <div style={{ backgroundColor: "var(--paper-raised)", borderRadius: 16, border: "1px solid var(--line)", boxShadow: "var(--shadow-raised)", padding: "20px 20px 16px", display: "flex", flexDirection: "column", gap: 16 }}>
              {/* 關閉按鈕 */}
              <button onClick={() => setPeekedAnimal(null)} style={{ position: "absolute", top: 12, right: 12, width: 32, height: 32, display: "flex", alignItems: "center", justifyContent: "center", background: "none", border: "none", cursor: "pointer" }}>
                <X size={18} color="var(--ink-soft)" />
              </button>

              <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                {/* 剪影 */}
                <div style={{ width: 60, height: 60, borderRadius: 12, backgroundColor: "var(--line)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  {peekedAnimal.species === "cat"
                    ? <Cat size={32} color="var(--ink-soft)" weight="duotone" />
                    : <Dog size={32} color="var(--ink-soft)" weight="duotone" />}
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontFamily: "var(--font-heading)", fontSize: 20, color: "var(--ink)", letterSpacing: 2 }}>？？？</p>
                  <div style={{ display: "flex", gap: 6, marginTop: 4, flexWrap: "wrap" as const }}>
                    <span style={{ fontSize: 12, fontFamily: "var(--font-body)", color: "var(--paper)", backgroundColor: "var(--ink-soft)", padding: "3px 10px", borderRadius: 999 }}>
                      {peekedAnimal.species === "cat" ? "貓" : "狗"}
                    </span>
                    {peekedAnimal.coat_color && (
                      <span style={{ fontSize: 12, fontFamily: "var(--font-body)", color: "var(--ink-soft)", backgroundColor: "var(--line)", padding: "3px 10px", borderRadius: 999 }}>
                        {COAT_LABEL[peekedAnimal.coat_color] ?? peekedAnimal.coat_color}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <button
                onClick={() => router.push("/capture")}
                style={{ width: "100%", padding: "14px 0", borderRadius: 12, border: "none", backgroundColor: "var(--persimmon)", color: "var(--paper)", fontSize: 16, fontFamily: "var(--font-heading)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 44 }}
              >
                <Camera size={20} weight="bold" />
                拍照來收集夥伴
              </button>
            </div>
          </div>
        )}
      </div>

      <BottomNav />
    </div>
  );
}
