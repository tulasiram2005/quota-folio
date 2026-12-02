#!/bin/sh
# Run from Finder or a terminal. The key is read by Python with terminal echo disabled.
set -eu
cd "$(dirname "$0")/.."
exec python3 - <<'PY'
import getpass
import http.client
import json
import os
import sys
import tempfile
import warnings
from pathlib import Path
from docs.capture import capture

model = "openai/gpt-oss-20b"
folder = Path.cwd() / "local-captures"
print("Quota Folio · One request to Groq")
print("Use a key from Personal / Default Project on the Free plan.")
print("The key stays in memory and is sent only to api.groq.com.")
warnings.simplefilter("error", getpass.GetPassWarning)
try:
    key = getpass.getpass("Groq key (hidden, Return to submit): ").strip()
except (EOFError, getpass.GetPassWarning, KeyboardInterrupt):
    sys.exit("Capture cancelled. Run this file from Terminal.")
if not key or not key.isascii() or any(c.isspace() for c in key):
    sys.exit("A valid key is required.")
connection = http.client.HTTPSConnection("api.groq.com", timeout=30)
try:
    connection.request("POST", "/openai/v1/chat/completions", body=json.dumps({
        "model": model, "messages": [{"role":"user","content":"Reply OK."}],
        "max_completion_tokens": 16
    }), headers={"Authorization":"Bearer "+key, "Content-Type":"application/json"})
    response = connection.getresponse()
    if response.status != 200:
        sys.exit(f"Groq returned HTTP {response.status}. No capture saved.")
    record = capture(dict(response.getheaders()), "personal-default-free", model)
except (OSError, http.client.HTTPException, ValueError) as error:
    sys.exit(f"Capture failed ({type(error).__name__}). No automatic retry.")
finally:
    connection.close()
folder.mkdir(mode=0o700, exist_ok=True)
with tempfile.NamedTemporaryFile(mode="w", dir=folder, prefix="groq-", suffix=".jsonl", delete=False) as output:
    print(json.dumps(record), file=output)
print("Saved your private observation:", output.name)
print("Choose Import observations in Quota Folio and select that file.")
PY
