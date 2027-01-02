"""Offline access to the same bundled SoftN XDB service used in the viewer."""
import json
import os
from pathlib import Path
import subprocess
import tempfile


_BUNDLE = Path(__file__).resolve().parent / "viewer" / "xdb18.js"
_FIELDS = ("action", "year", "text", "spans", "trial", "approved")
_BRIDGE = """
const {apply} = require(process.argv[1]);
const {image, decisions} = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
apply(image, decisions).then(result => process.stdout.write(JSON.stringify(result)))
  .catch(error => { console.error(error.message); process.exitCode = 1; });
"""


def _decision(d):
    # Keep model diagnostics and labels out of the Node request too. Leave
    # validation of approved events and stored images to the shared adapter.
    if not isinstance(d, dict) or "action" not in d:
        raise ValueError("Missing decision action")
    if d["action"] is None:
        return {"action": None}
    row = {key: d[key] for key in _FIELDS if key in d}
    if isinstance(row.get("spans"), dict):
        row["spans"] = {key: d["spans"][key] for key in ("person", "value") if key in d["spans"]}
    return row


def apply(image, decisions):
    """Validate one batch and return {image, events}. None starts a private ledger."""
    if not isinstance(decisions, (list, tuple)):
        raise ValueError("Expected a list of decisions")
    try:
        payload = json.dumps({"image": image, "decisions": [_decision(d) for d in decisions]},
                             allow_nan=False, separators=(",", ":"))
    except TypeError as exc:
        raise ValueError("Expected JSON data") from exc
    try:
        result = subprocess.run(
            ["node", "-e", _BRIDGE, "--", str(_BUNDLE)], input=payload,
            encoding="utf-8", capture_output=True, check=False,
        )
    except FileNotFoundError as exc:
        raise RuntimeError("Node.js is required to run the bundled SoftN XDB service") from exc
    if result.returncode:
        raise ValueError(result.stderr.strip() or "XDB request failed")
    return json.loads(result.stdout)


def apply_file(path, decisions=()):
    """Open or append to one explicitly chosen JSON image. Use a single writer."""
    target = Path(path)
    try:
        raw = target.read_text(encoding="utf-8")
    except FileNotFoundError:
        previous = None
    else:
        previous = json.loads(raw)
        if previous is None:
            raise ValueError("Expected an XDB image in the existing file")
    result = apply(previous, decisions)
    if result["image"]["count"] == (previous["count"] if previous else 0):
        return result
    save_atomic(target, result["image"])
    return result


def save_atomic(target, data):
    """Publish an image or a chat wrapper by same-directory replacement."""
    target = Path(target)
    tmp = tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=target.parent,
                                      delete=False, suffix=".tmp")
    try:
        with tmp:
            json.dump(data, tmp, separators=(",", ":"), allow_nan=False)
            tmp.flush()
            os.fsync(tmp.fileno())
        os.replace(tmp.name, target)
    finally:
        Path(tmp.name).unlink(missing_ok=True)
