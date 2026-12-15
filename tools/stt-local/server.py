"""Liss local speech-to-text: faster-whisper behind a tiny HTTP server.

Why local: free, private (the call audio never leaves the machine) and it runs on the CPU, so
the GPU stays free for the live model. Measured on an i7-9700K: Whisper "small" int8 turns
8.5 s of Spanish into text in ~2 s, accents and names included.

    POST /transcribe?lang=es&prompt=Ca%20Pepa%20Teresa   body = audio (webm/ogg/wav)
         -> {"text": "...", "ms": 812, "duration": 3.4}
    GET  /health -> {"ok": true, "model": "small", "device": "cpu"}

Run:  npm run stt     (env: STT_MODEL=small, STT_DEVICE=auto|cpu|cuda, STT_PORT=8765, STT_THREADS=4)
"""

from __future__ import annotations

import io
import json
import os
import re
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

# Model cache on the big drive by default (C: is short on space).
os.environ.setdefault("HF_HOME", r"W:\ai-cache\huggingface")

from faster_whisper import WhisperModel  # noqa: E402

MODEL = os.environ.get("STT_MODEL", "small")
# CPU by default: the GPU belongs to the live model (Whisper on CUDA also needs cuBLAS 12).
DEVICE = os.environ.get("STT_DEVICE", "cpu")
PORT = int(os.environ.get("STT_PORT", "8765"))
THREADS = int(os.environ.get("STT_THREADS", "4"))

# Whisper's classic hallucinations on silence/noise (Spanish YouTube subtitles, mostly).
HALLUCINATIONS = re.compile(
    r"(subt[ií]tulos (realizados )?por|amara\.org|gracias por ver|suscr[ií]bete|"
    r"no olvides suscribirte|www\.|\.com\b|m[uú]sica de fondo|\[m[uú]sica\])",
    re.I,
)


def load_model() -> tuple[WhisperModel, str]:
    devices = ["cuda", "cpu"] if DEVICE == "auto" else [DEVICE]
    last: Exception | None = None
    for dev in devices:
        try:
            ctype = "int8_float16" if dev == "cuda" else "int8"
            try:
                m = WhisperModel(MODEL, device=dev, compute_type=ctype, cpu_threads=THREADS, local_files_only=True)
            except Exception:
                m = WhisperModel(MODEL, device=dev, compute_type=ctype, cpu_threads=THREADS)
            # a real (tiny) decode proves the device works: CUDA can load and still fail at run time
            import numpy as np

            list(m.transcribe(np.zeros(16000, dtype=np.float32), language="es")[0])
            return m, dev
        except Exception as err:  # noqa: BLE001
            last = err
            print(f"[stt] {dev} not usable: {err}", file=sys.stderr)
    if "malloc" in str(last) or "memory" in str(last).lower():
        print("[stt] Windows has no memory left to commit (RAM + page file). Close heavy apps "
              "(Docker/WSL, NVIDIA overlay, extra dev servers) or enlarge the page file, then retry. "
              "Liss keeps working meanwhile: /api/stt falls back to Deepgram.", file=sys.stderr)
    raise RuntimeError(f"No device could run Whisper: {last}")


t0 = time.time()
model, device = load_model()
lock = threading.Lock()
print(f"[stt] Whisper {MODEL} ready on {device} in {time.time() - t0:.1f}s - http://127.0.0.1:{PORT}", flush=True)


def transcribe(audio: bytes, lang: str, prompt: str) -> dict:
    start = time.time()
    with lock:
        segments, info = model.transcribe(
            io.BytesIO(audio),
            language=lang or None,
            beam_size=1,
            vad_filter=True,
            vad_parameters={"min_silence_duration_ms": 300},
            condition_on_previous_text=False,
            initial_prompt=prompt or None,
        )
        parts = []
        for s in segments:
            if s.no_speech_prob > 0.6 and s.avg_logprob < -1.0:
                continue
            if HALLUCINATIONS.search(s.text):
                continue
            parts.append(s.text.strip())
    return {"text": " ".join(p for p in parts if p).strip(), "ms": int((time.time() - start) * 1000), "duration": round(info.duration, 2)}


class Handler(BaseHTTPRequestHandler):
    def _send(self, code: int, payload: dict) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:  # noqa: N802
        if urlparse(self.path).path == "/health":
            self._send(200, {"ok": True, "model": MODEL, "device": device})
        else:
            self._send(404, {"error": "not found"})

    def do_POST(self) -> None:  # noqa: N802
        url = urlparse(self.path)
        if url.path != "/transcribe":
            self._send(404, {"error": "not found"})
            return
        size = int(self.headers.get("Content-Length") or 0)
        if size <= 0 or size > 25 * 1024 * 1024:
            self._send(400, {"error": "audio missing or too large"})
            return
        q = parse_qs(url.query)
        try:
            out = transcribe(self.rfile.read(size), (q.get("lang") or ["es"])[0][:5], (q.get("prompt") or [""])[0][:400])
            self._send(200, out)
        except Exception as err:  # noqa: BLE001
            self._send(500, {"error": str(err)[:300]})

    def log_message(self, fmt: str, *args) -> None:  # quiet: one line per request is enough
        if os.environ.get("STT_VERBOSE"):
            super().log_message(fmt, *args)


if __name__ == "__main__":
    # loopback only: the Next.js server is the only client
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
