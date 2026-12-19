"""Launch the local API and Vite with matching ports, or validate local inputs."""

import argparse
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
from app.config import Settings
from app.core.vector_store import read_corpus


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    npm = shutil.which("npm")
    if not npm or not (ROOT / "frontend/node_modules/vite").is_dir():
        parser.error("Install Node and run npm ci in frontend")
    docs = read_corpus(Settings().corpus)
    if not docs:
        parser.error("The configured corpus is empty")
    if args.check:
        print(f"Read {len(docs)} documents and located Vite. The model loads on first launch.")
        return
    backend = [
        sys.executable,
        "-m",
        "uvicorn",
        "app.main:app",
        "--app-dir",
        "backend",
        "--port",
        str(args.port),
        "--reload",
        "--reload-dir",
        "backend",
    ]
    processes = []
    try:
        processes.append(subprocess.Popen(backend, cwd=ROOT))
        env = {**os.environ, "API_PROXY_TARGET": f"http://127.0.0.1:{args.port}"}
        processes.append(
            subprocess.Popen(
                [npm, "run", "dev", "--", "--strictPort"], cwd=ROOT / "frontend", env=env
            )
        )
        while all(p.poll() is None for p in processes):
            time.sleep(0.5)
        raise SystemExit("A server exited. Check the logs above.")
    except KeyboardInterrupt:
        pass
    finally:
        for process in processes:
            if process.poll() is None:
                process.terminate()
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()


if __name__ == "__main__":
    main()
