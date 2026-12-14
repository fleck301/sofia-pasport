"""Run the full browser walkthrough against an ephemeral, isolated loopback server."""

import os
import socket
import subprocess
import threading
import time
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory

import httpx
import uvicorn
from pypdf import PdfReader


def verify_export(port):
    with httpx.Client(base_url=f"http://127.0.0.1:{port}", trust_env=False, timeout=100) as client:
        entry = client.get("/", follow_redirects=True)
        entry.raise_for_status()
        assert entry.url.path == "/sofia/motion.html"
        assert entry.url.params["id"] == "7"
        response = client.get("/api/sofia/person/7/pdf")
        response.raise_for_status()
        assert response.headers["content-type"] == "application/pdf"
        assert len(PdfReader(BytesIO(response.content)).pages) == 66
        print("Entry point and 66-page PDF ok")


def run():
    import ecosystem
    from seed_mvp import populate
    from server import app

    with ecosystem.connect() as c:
        populate(c)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
        server = uvicorn.Server(uvicorn.Config(app, log_level="warning"))
        thread = threading.Thread(target=server.run, kwargs={"sockets": [sock]}, daemon=True)
        thread.start()
        try:
            for _ in range(100):
                if server.started:
                    break
                time.sleep(0.05)
            if not server.started:
                raise RuntimeError("Test server failed to start")
            verify_export(port)
            subprocess.run(
                ["node", "tests/mvp-test.cjs"],
                check=True,
                cwd=ecosystem.ROOT,
                env={**os.environ, "QA_PORT": str(port)},
                timeout=240,
            )
        finally:
            server.should_exit = True
            thread.join(timeout=10)


if __name__ == "__main__":
    with TemporaryDirectory() as td:
        os.environ["PASSPORT_DB"] = str(Path(td) / "test.db")
        os.environ["SOFIA_DB"] = str(Path(td) / "center.db")
        os.environ["SOFIA_PLAN_PROVIDER"] = "local"
        run()
