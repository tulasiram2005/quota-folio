import unittest
from docs.capture import capture


class CaptureTests(unittest.TestCase):
    def test_projection(self):
        record = capture({"X-Ratelimit-Limit-Requests": "42", "authorization": "private",
                          "x-ratelimit-remaining-tokens": "9"}, "classroom", "model-a")
        self.assertEqual(set(record), {"version", "provider", "at", "scope", "model", "rpd"})
        self.assertEqual(record["rpd"], 42)

    def test_missing_or_corrupt(self):
        for headers in [{}, {"x-ratelimit-limit-tokens": "-1"}]:
            with self.assertRaises(ValueError):
                capture(headers, "classroom", "model-a")
