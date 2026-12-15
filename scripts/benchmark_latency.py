"""Measure warm HTTP requests in-process. External calls require explicit opt-in."""

import argparse
import json
import sys
from collections import Counter
from pathlib import Path
from secrets import token_hex
from tempfile import TemporaryDirectory
from time import perf_counter

import numpy as np
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from app.config import Settings
from app.main import create_app


def bench(cfg, args):
    headers = {"x-workspace-token": token_hex(32)}
    if cfg.access_key:
        headers["Authorization"] = "Bearer " + cfg.access_key.get_secret_value()
    audio = args.wav.read_bytes() if args.wav else None
    rows = []
    modes = Counter()
    with TestClient(create_app(cfg), headers=headers) as client:
        qs = client.get("/api/v1/datasets").raise_for_status().json()["examples"]
        if not qs and not audio:
            raise ValueError("The corpus needs example queries")
        for i in range(args.n + 1):
            start = perf_counter()
            if audio:
                res = client.post(
                    "/api/v1/voice-query",
                    files={"file": ("voice.wav", audio, "audio/wav")},
                    data={"language": args.language, "use_gemini": args.live},
                )
            else:
                res = client.post(
                    "/api/v1/query", json={"query": qs[i % len(qs)], "use_gemini": args.live}
                )
            data = res.raise_for_status().json()
            elapsed = (perf_counter() - start) * 1000
            if i:
                rows.append(dict(data["latency"], http_ms=elapsed))
                modes[data.get("notice") or data["mode"]] += 1
    metrics = {}
    for field in rows[0]:
        times = [r[field] for r in rows if r[field] is not None]
        if times:
            metrics[field] = {
                "samples": len(times),
                **{
                    f"p{p}": round(float(np.percentile(times, p)), 3) for p in (50, 70, 95, 99, 100)
                },
            }
    print(
        json.dumps(
            {
                "samples": len(rows),
                "live": args.live,
                "voice": bool(audio),
                "outcomes": modes,
                "ms": metrics,
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("-n", type=int, default=10)
    parser.add_argument("--live", action="store_true")
    parser.add_argument("--wav", type=Path)
    parser.add_argument("--language", default="en-IN")
    args = parser.parse_args()
    with TemporaryDirectory() as tmp:
        cfg = Settings(data_dir=Path(tmp), requests_per_minute=max(60, args.n + 5))
        if args.n < 1 or (args.wav and not args.live):
            parser.error("Use positive n. Audio requires --live.")
        if args.live and (not cfg.gemini_api_key or (args.wav and not cfg.sarvam_api_key)):
            parser.error("Live runs require the corresponding provider credentials")
        bench(cfg, args)
