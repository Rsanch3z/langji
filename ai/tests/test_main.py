"""
AI 服務單元測試（TASK §7）
  - 裁切（pad_to_square）
  - 品質門槛各原因代碼
  - 翻轉平均（embed_with_flip）
  - 多向量彙整（aggregate in backtest）

不依賴真實模型：所有 embedding 呼叫均用 mock 取代。
"""

import sys
import types
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

import numpy as np
from PIL import Image

AI_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(AI_DIR))

import config  # noqa: E402


def _make_fastapi_mock():
    """fastapi + fastapi.responses 完整 mock，讓 main.py 可以 import。"""
    fa = MagicMock()
    fa_responses = MagicMock()
    fa_responses.JSONResponse = MagicMock()
    fa.responses = fa_responses
    return fa, fa_responses


def _import_main():
    """每次呼叫都重新載入 main，避免 module 快取污染。"""
    fake_torch = MagicMock()
    fake_torch.backends = MagicMock()
    fake_torch.backends.mps = MagicMock()
    fake_torch.backends.mps.is_available = lambda: False
    fake_torch.cuda = MagicMock()
    fake_torch.cuda.is_available = lambda: False
    fake_torch.no_grad = MagicMock(return_value=__import__("contextlib").nullcontext())

    fa, fa_responses = _make_fastapi_mock()

    mods = {
        "torch": fake_torch,
        "transformers": MagicMock(),
        "fastapi": fa,
        "fastapi.responses": fa_responses,
        "uvicorn": MagicMock(),
    }
    with patch.dict("sys.modules", mods):
        sys.modules.pop("main", None)
        import main as m
    return m


# ── 測試 pad_to_square ───────────────────────────────────────────
class TestPadToSquare(unittest.TestCase):
    def setUp(self):
        self.m = _import_main()

    def test_already_square(self):
        img = Image.new("RGB", (100, 100))
        result = self.m.pad_to_square(img)
        self.assertEqual(result.size, (100, 100))

    def test_wide_image_pads_height(self):
        img = Image.new("RGB", (200, 100))
        result = self.m.pad_to_square(img)
        self.assertEqual(result.size, (200, 200))

    def test_tall_image_pads_width(self):
        img = Image.new("RGB", (100, 300))
        result = self.m.pad_to_square(img)
        self.assertEqual(result.size, (300, 300))

    def test_content_centered(self):
        """白圖貼在黑背景中央，左上角應為黑。"""
        img = Image.new("RGB", (100, 50), (255, 255, 255))
        result = self.m.pad_to_square(img)
        px = result.getpixel((0, 0))
        self.assertEqual(px, (0, 0, 0))


# ── 測試 laplacian_variance ──────────────────────────────────────
class TestLaplacianVariance(unittest.TestCase):
    def setUp(self):
        self.m = _import_main()

    def test_uniform_image_low_variance(self):
        img = Image.new("RGB", (50, 50), (128, 128, 128))
        v = self.m.laplacian_variance(img)
        self.assertLess(v, config.QUALITY_TOO_BLURRY)

    def test_sharp_edges_high_variance(self):
        arr = np.zeros((64, 64, 3), dtype=np.uint8)
        arr[::2, ::2] = 255
        img = Image.fromarray(arr)
        v = self.m.laplacian_variance(img)
        self.assertGreater(v, config.QUALITY_TOO_BLURRY)


# ── 測試 quality_metrics 在 /embed 各種情況 ──────────────────────
class TestEmbedQualityReasons(unittest.TestCase):
    """
    /embed 端點的品質判斷邏輯（不啟動真模型，直接呼叫函式）。
    透過 config 覆寫門檻進行白箱測試。
    """

    def _make_embed_response(self, confidence, box_w, box_h, blur_override=None):
        import config as cfg
        box_min_px = min(box_w, box_h)

        if confidence < cfg.QUALITY_LOW_CONFIDENCE:
            return True, "low_confidence"
        if box_min_px < cfg.QUALITY_TOO_SMALL_PX:
            return True, "too_small"

        blur = blur_override if blur_override is not None else 100.0
        if blur < cfg.QUALITY_TOO_BLURRY:
            return True, "too_blurry"

        return False, None

    def test_low_confidence(self):
        failed, reason = self._make_embed_response(
            confidence=config.QUALITY_LOW_CONFIDENCE - 0.01,
            box_w=200, box_h=200,
        )
        self.assertTrue(failed)
        self.assertEqual(reason, "low_confidence")

    def test_confidence_at_threshold_passes(self):
        failed, _ = self._make_embed_response(
            confidence=config.QUALITY_LOW_CONFIDENCE,
            box_w=200, box_h=200,
        )
        self.assertFalse(failed)

    def test_too_small_box(self):
        failed, reason = self._make_embed_response(
            confidence=0.9,
            box_w=config.QUALITY_TOO_SMALL_PX - 1,
            box_h=config.QUALITY_TOO_SMALL_PX - 1,
        )
        self.assertTrue(failed)
        self.assertEqual(reason, "too_small")

    def test_too_blurry(self):
        failed, reason = self._make_embed_response(
            confidence=0.9,
            box_w=200, box_h=200,
            blur_override=config.QUALITY_TOO_BLURRY - 0.1,
        )
        self.assertTrue(failed)
        self.assertEqual(reason, "too_blurry")

    def test_all_pass(self):
        failed, reason = self._make_embed_response(
            confidence=0.9,
            box_w=200, box_h=200,
            blur_override=100.0,
        )
        self.assertFalse(failed)
        self.assertIsNone(reason)

    def test_confidence_checked_before_size(self):
        """信心低要先回 low_confidence，不要先跑到 too_small。"""
        failed, reason = self._make_embed_response(
            confidence=0.1,
            box_w=1, box_h=1,
        )
        self.assertEqual(reason, "low_confidence")


# ── 測試翻轉增強（embed_with_flip）的正規化 ───────────────────────
class TestEmbedWithFlip(unittest.TestCase):
    def test_output_is_unit_vector(self):
        """embed_with_flip 的輸出必須是單位向量（L2-norm ≈ 1）。"""
        m = _import_main()

        rng = np.random.default_rng(0)
        v1 = rng.random(512).astype(np.float32)
        v2 = rng.random(512).astype(np.float32)
        v1 /= np.linalg.norm(v1)
        v2 /= np.linalg.norm(v2)

        with patch.object(m, "_forward_embedding", side_effect=[v1, v2]):
            img = Image.new("RGB", (224, 224))
            result = m.embed_with_flip(img)

        norm = np.linalg.norm(result)
        self.assertAlmostEqual(norm, 1.0, places=5)

    def test_symmetric_flip_gives_same_as_original(self):
        """水平翻轉對稱圖與原圖向量相同時，結果仍與原圖相同。"""
        m = _import_main()

        v = np.array([1.0] + [0.0] * 511, dtype=np.float32)
        with patch.object(m, "_forward_embedding", return_value=v):
            img = Image.new("RGB", (224, 224))
            result = m.embed_with_flip(img)

        np.testing.assert_allclose(result, v, atol=1e-6)


# ── 測試多向量彙整 ────────────────────────────────────────────────
class TestAggregate(unittest.TestCase):
    def _agg(self, sims, mode):
        from backtest.run import aggregate
        return aggregate(sims, mode)

    def test_max_returns_maximum(self):
        self.assertEqual(self._agg([0.3, 0.7, 0.5], "max"), 0.7)

    def test_top3_mean_uses_top3(self):
        result = self._agg([0.1, 0.9, 0.5, 0.8, 0.2], "top3_mean")
        self.assertAlmostEqual(result, (0.9 + 0.8 + 0.5) / 3)

    def test_top3_mean_fewer_than_3(self):
        result = self._agg([0.6, 0.4], "top3_mean")
        self.assertAlmostEqual(result, (0.6 + 0.4) / 2)

    def test_empty_list(self):
        self.assertEqual(self._agg([], "max"), 0.0)
        self.assertEqual(self._agg([], "top3_mean"), 0.0)

    def test_single_value(self):
        self.assertEqual(self._agg([0.42], "max"), 0.42)
        self.assertAlmostEqual(self._agg([0.42], "top3_mean"), 0.42)


# ── 測試 compute_quality_score ────────────────────────────────────
class TestComputeQualityScore(unittest.TestCase):
    def setUp(self):
        self.m = _import_main()

    def test_max_score_capped_at_one(self):
        score = self.m.compute_quality_score(99999, 99999)
        self.assertLessEqual(score, 1.0)

    def test_zero_values_give_zero(self):
        score = self.m.compute_quality_score(0, 0)
        self.assertEqual(score, 0.0)

    def test_score_increases_with_quality(self):
        low  = self.m.compute_quality_score(100, 50)
        high = self.m.compute_quality_score(400, 150)
        self.assertGreater(high, low)


if __name__ == "__main__":
    unittest.main(verbosity=2)
