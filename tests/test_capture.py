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

    def test_offset_and_ambiguous_replay_times(self):
        from datetime import datetime
        headers = {"x-ratelimit-limit-tokens": "250000"}
        local = datetime.fromisoformat("2025-07-17T15:44:08+05:30")
        self.assertEqual(capture(headers, "public", "model", local)["at"],
                         "2025-07-17T10:14:08.000Z")
        with self.assertRaisesRegex(ValueError, "UTC offset"):
            capture(headers, "public", "model", local.replace(tzinfo=None))
