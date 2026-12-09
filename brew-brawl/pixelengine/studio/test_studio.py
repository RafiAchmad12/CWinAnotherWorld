"""Unit and integration tests for Brew Brawl 16-Bit Pixel Asset Studio."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from studio.brew_brawl_assets import build_all_assets
from studio.palette import load_palette
from studio.qa_audit import audit_brew_brawl_assets


class TestBrewBrawlPixelStudio(unittest.TestCase):
    def test_palette_under_16bit_budget(self) -> None:
        pal = load_palette(ROOT / "palettes" / "brew_brawl_16bit.json", max_colors=32)
        self.assertLessEqual(len(pal.colors), 32)
        self.assertEqual(pal.colors["transparent"], (0, 0, 0, 0))
        self.assertIn(pal.outline_token, pal.colors)

    def test_build_and_audit_all_masterconfig_assets(self) -> None:
        written = build_all_assets(root=ROOT, write_previews=True)
        self.assertGreaterEqual(len(written), 35)
        report = audit_brew_brawl_assets(root=ROOT)
        self.assertEqual(report["status"], "PASS", msg=str(report["failures"]))


if __name__ == "__main__":
    unittest.main(verbosity=2)
