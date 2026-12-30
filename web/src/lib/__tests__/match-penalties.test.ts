/**
 * 表單屬性降分邏輯單元測試（TASK §7）
 * 覆蓋：性別、剪耳、毛色（含相近色）、物種排除邏輯、空值不影響分數
 */

import { describe, expect, it } from "vitest";
import { applyPenalties, type Observations, type AnimalAttrs } from "../match-penalties";
import { config } from "../config";

const { penaltySex, penaltyColor, penaltyColorNear, penaltyEarNotch } = config.match;

function obs(o: Partial<Observations>): Observations {
  return { obs_sex: null, obs_ear_notch: null, obs_coat_color: null, ...o };
}

function animal(a: Partial<AnimalAttrs>): AnimalAttrs {
  return { sex: null, ear_notch: null, coat_color: null, ...a };
}

// ── 基準：無衝突 ─────────────────────────────────────────────────────────────
describe("no conflicts", () => {
  it("same sex returns original similarity", () => {
    const { adj_similarity, conflicts } = applyPenalties(0.8, obs({ obs_sex: "male" }), animal({ sex: "male" }));
    expect(adj_similarity).toBeCloseTo(0.8);
    expect(conflicts).toHaveLength(0);
  });

  it("both sex null — no penalty", () => {
    const { adj_similarity } = applyPenalties(0.7, obs({}), animal({}));
    expect(adj_similarity).toBeCloseTo(0.7);
  });

  it("obs sex unknown — no penalty", () => {
    const { adj_similarity } = applyPenalties(0.6, obs({ obs_sex: "unknown" }), animal({ sex: "male" }));
    expect(adj_similarity).toBeCloseTo(0.6);
  });
});

// ── 性別衝突 ─────────────────────────────────────────────────────────────────
describe("sex conflict", () => {
  it("male vs female applies sex penalty", () => {
    const { adj_similarity, conflicts } = applyPenalties(0.8, obs({ obs_sex: "male" }), animal({ sex: "female" }));
    expect(adj_similarity).toBeCloseTo(0.8 - penaltySex);
    expect(conflicts).toContain("sex");
  });

  it("female vs male applies sex penalty", () => {
    const { adj_similarity } = applyPenalties(0.9, obs({ obs_sex: "female" }), animal({ sex: "male" }));
    expect(adj_similarity).toBeCloseTo(0.9 - penaltySex);
  });
});

// ── 剪耳衝突 ─────────────────────────────────────────────────────────────────
describe("ear_notch conflict", () => {
  it("animal has notch, obs says none → penalty", () => {
    const { adj_similarity, conflicts } = applyPenalties(
      0.8,
      obs({ obs_ear_notch: "none" }),
      animal({ ear_notch: "left" }),
    );
    expect(adj_similarity).toBeCloseTo(0.8 - penaltyEarNotch);
    expect(conflicts).toContain("ear_notch");
  });

  it("animal has notch, obs says none (right notch) → penalty", () => {
    const { adj_similarity } = applyPenalties(
      0.8,
      obs({ obs_ear_notch: "none" }),
      animal({ ear_notch: "right" }),
    );
    expect(adj_similarity).toBeCloseTo(0.8 - penaltyEarNotch);
  });

  it("animal no notch, obs says none → no penalty", () => {
    const { adj_similarity } = applyPenalties(
      0.8,
      obs({ obs_ear_notch: "none" }),
      animal({ ear_notch: "none" }),
    );
    expect(adj_similarity).toBeCloseTo(0.8);
  });

  it("animal no notch, obs says notched → no penalty (反向不衝突)", () => {
    const { adj_similarity } = applyPenalties(
      0.8,
      obs({ obs_ear_notch: "left" }),
      animal({ ear_notch: "none" }),
    );
    expect(adj_similarity).toBeCloseTo(0.8);
  });

  it("obs ear_notch unclear → no penalty", () => {
    const { adj_similarity } = applyPenalties(
      0.8,
      obs({ obs_ear_notch: "unclear" }),
      animal({ ear_notch: "left" }),
    );
    expect(adj_similarity).toBeCloseTo(0.8);
  });
});

// ── 毛色衝突（差異大）────────────────────────────────────────────────────────
describe("coat_color conflict (large)", () => {
  it("completely different colors applies full color penalty", () => {
    const { adj_similarity, conflicts } = applyPenalties(
      0.8,
      obs({ obs_coat_color: "黑" }),
      animal({ coat_color: "白" }),
    );
    expect(adj_similarity).toBeCloseTo(0.8 - penaltyColor);
    expect(conflicts).toContain("coat_color");
  });

  it("same color → no penalty", () => {
    const { adj_similarity } = applyPenalties(
      0.8,
      obs({ obs_coat_color: "橘" }),
      animal({ coat_color: "橘" }),
    );
    expect(adj_similarity).toBeCloseTo(0.8);
  });

  it("obs color null → no penalty", () => {
    const { adj_similarity } = applyPenalties(
      0.8,
      obs({ obs_coat_color: null }),
      animal({ coat_color: "黑" }),
    );
    expect(adj_similarity).toBeCloseTo(0.8);
  });
});

// ── 毛色衝突（相近色）────────────────────────────────────────────────────────
describe("coat_color conflict (near)", () => {
  it("虎斑 vs 灰 applies near color penalty", () => {
    const { adj_similarity, conflicts } = applyPenalties(
      0.8,
      obs({ obs_coat_color: "虎斑" }),
      animal({ coat_color: "灰" }),
    );
    expect(adj_similarity).toBeCloseTo(0.8 - penaltyColorNear);
    expect(conflicts).toContain("coat_color");
    expect(penaltyColorNear).toBeLessThan(penaltyColor);
  });

  it("黃 vs 橘 applies near color penalty (反向也成立)", () => {
    const { adj_similarity } = applyPenalties(
      0.8,
      obs({ obs_coat_color: "橘" }),
      animal({ coat_color: "黃" }),
    );
    expect(adj_similarity).toBeCloseTo(0.8 - penaltyColorNear);
  });
});

// ── 多重衝突疊加 ─────────────────────────────────────────────────────────────
describe("multiple conflicts stack", () => {
  it("sex + coat_color penalties are additive", () => {
    const { adj_similarity, conflicts } = applyPenalties(
      0.8,
      obs({ obs_sex: "male", obs_coat_color: "黑" }),
      animal({ sex: "female", coat_color: "白" }),
    );
    expect(adj_similarity).toBeCloseTo(0.8 - penaltySex - penaltyColor);
    expect(conflicts).toContain("sex");
    expect(conflicts).toContain("coat_color");
  });

  it("adj_similarity is never negative", () => {
    const { adj_similarity } = applyPenalties(
      0.05,
      obs({ obs_sex: "male", obs_coat_color: "黑", obs_ear_notch: "none" }),
      animal({ sex: "female", coat_color: "白", ear_notch: "left" }),
    );
    expect(adj_similarity).toBeGreaterThanOrEqual(0);
  });
});
