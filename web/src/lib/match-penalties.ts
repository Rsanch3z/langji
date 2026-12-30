/**
 * 表單屬性降分邏輯（TASK §5）
 * 原則：只降分，不直接排除；物種不同才直接排除。
 * 任一邊填「不確定 / unknown / unclear」或 null → 不影響分數。
 */
import { config } from "@/lib/config";

/** 相近色對，降幅用 penaltyColorNear 而非 penaltyColor */
const NEAR_COLOR_PAIRS: [string, string][] = [
  ["虎斑", "灰"],
  ["黃", "橘"],
  ["棕", "黃"],
  ["棕", "橘"],
  ["棕", "黑"],
  ["灰", "白"],
  ["黑白", "黑"],
  ["黑白", "白"],
];

function isNearColor(a: string, b: string): boolean {
  return NEAR_COLOR_PAIRS.some(
    ([x, y]) => (x === a && y === b) || (x === b && y === a)
  );
}

export interface Observations {
  obs_sex?: string | null;
  obs_ear_notch?: string | null;
  obs_coat_color?: string | null;
}

export interface AnimalAttrs {
  sex: string | null;
  ear_notch: string | null;
  coat_color: string | null;
}

export interface PenaltyResult {
  adj_similarity: number;
  conflicts: string[];  // e.g. ['sex', 'coat_color']
}

const SKIP_VALUES = new Set(["unknown", "unclear", "不確定", "其他", null, undefined, ""]);

export function applyPenalties(
  rawSimilarity: number,
  obs: Observations,
  animal: AnimalAttrs,
): PenaltyResult {
  const { penaltySex, penaltyColor, penaltyColorNear, penaltyEarNotch } = config.match;
  let penalty = 0;
  const conflicts: string[] = [];

  // ── 性別 ───────────────────────────────────────────────────────────────────
  if (!SKIP_VALUES.has(obs.obs_sex) && !SKIP_VALUES.has(animal.sex)) {
    if (obs.obs_sex !== animal.sex) {
      penalty += penaltySex;
      conflicts.push("sex");
    }
  }

  // ── 剪耳（動物已剪耳 + 觀察到未剪耳 → 降分；反向不算衝突）────────────────
  const animalHasNotch = animal.ear_notch === "left" || animal.ear_notch === "right";
  const obsNoNotch = obs.obs_ear_notch === "none";
  if (animalHasNotch && obsNoNotch) {
    penalty += penaltyEarNotch;
    conflicts.push("ear_notch");
  }

  // ── 毛色 ────────────────────────────────────────────────────────────────────
  if (!SKIP_VALUES.has(obs.obs_coat_color) && !SKIP_VALUES.has(animal.coat_color)) {
    const obsColor  = obs.obs_coat_color!;
    const aniColor  = animal.coat_color!;
    if (obsColor !== aniColor) {
      const p = isNearColor(obsColor, aniColor) ? penaltyColorNear : penaltyColor;
      penalty += p;
      conflicts.push("coat_color");
    }
  }

  return {
    adj_similarity: Math.max(0, rawSimilarity - penalty),
    conflicts,
  };
}

/** 衝突文字 — 前端候選卡片小字提示 */
export const CONFLICT_LABEL: Record<string, string> = {
  sex:        "性別紀錄不同",
  ear_notch:  "剪耳紀錄不同",
  coat_color: "毛色紀錄不同",
};
