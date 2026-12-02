"""Project a Groq response's headers into one local Quota Folio JSONL record."""
import argparse
import json
import re
import sys
from datetime import datetime, timezone


def capture(headers, scope, model, at=None):
    for label in (scope, model):
        if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9._/-]{0,79}", label):
            raise ValueError("Use a short pseudonym and model identifier.")
    headers = {key.lower(): str(value) for key, value in headers.items()}
    observed = at if at is not None else datetime.now(timezone.utc)
    if observed.utcoffset() is None:
        raise ValueError("Observation time requires an explicit UTC offset.")
    record = dict(version=1, provider="groq", scope=scope, model=model,
                  at=observed.astimezone(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z"))
    for field, suffix in (("rpd", "requests"), ("tpm", "tokens")):
        value = headers.get("x-ratelimit-limit-" + suffix)
        if value is None:
            continue
        if not re.fullmatch(r"[0-9]{1,15}", value):
            raise ValueError("Invalid limit header.")
        record[field] = int(value)
    if "rpd" not in record and "tpm" not in record:
        raise ValueError("Response has no supported limit headers.")
    return record


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--scope", required=True, help="Stable alias for one organization, project and tier")
    parser.add_argument("--model", required=True)
    args = parser.parse_args()
    try:
        raw = sys.stdin.buffer.read(32769)
        if len(raw) > 32768:
            raise ValueError("Header input exceeds 32 KiB.")
        headers = json.loads(raw)
        if not isinstance(headers, dict):
            raise ValueError("Expected a JSON object of response headers.")
        print(json.dumps(capture(headers, args.scope, args.model)))
    except (UnicodeError, ValueError) as error:
        parser.exit(2, f"Capture failed. {error}\n")
