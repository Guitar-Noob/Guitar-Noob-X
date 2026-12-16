"""Regression tests for automatic riff alignment without a media library."""
import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "audio"))
import rhythm


class AutoRiff(unittest.TestCase):
    def setUp(self):
        self.chunks = [(0, np.ones((800, 46), dtype="f"))]
        self.tracks = {
            "guitar": [[i * .15, i * .15 + .1, 40, .8] for i in range(48)],
            "drums": [[i * .3, i * .3 + .1, 36, 1] for i in range(24)],
            "bass": [[.317, .417, 28, .7]],
        }

    def test_half_time_and_band_alignment(self):
        original = self.tracks["guitar"]
        self.assertEqual(rhythm.refine(self.tracks, 101, 7.2, self.chunks), 200)
        self.assertIsNot(self.tracks["guitar"], original)
        self.assertAlmostEqual(self.tracks["bass"][0][0], .3)
        self.assertAlmostEqual(self.tracks["bass"][0][1], .4)

    def test_leave_solo_unchanged(self):
        for event in self.tracks["guitar"]:
            event[2] = 70
        original = self.tracks["guitar"]
        self.assertEqual(rhythm.refine(self.tracks, 101, 7.2, self.chunks), 101)
        self.assertIs(self.tracks["guitar"], original)
        self.assertEqual(self.tracks["bass"][0][0], .317)

    def test_manual_tempo(self):
        self.assertEqual(rhythm.refine(self.tracks, 180, 7.2, self.chunks, False), 180)

    def test_too_few_distinct_attacks(self):
        self.tracks["guitar"] = [[0, .1, 40, .8]] * 32
        self.chunks[0][1].fill(0)
        self.assertEqual(rhythm.refine(self.tracks, 100, 7.2, self.chunks), 100)
        self.assertEqual(self.tracks["bass"][0][0], .317)


if __name__ == "__main__":
    unittest.main()
