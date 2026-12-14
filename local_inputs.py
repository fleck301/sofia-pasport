"""Read text and speech locally. Binary uploads never enter the database."""

import subprocess
import tempfile
from io import BytesIO
from pathlib import Path

from fastapi import HTTPException, UploadFile
from pypdf import PdfReader

WHISPER = (
    Path.home() / "Library/Application Support/Whisper Video/models/ggml-large-v3-turbo-q5_0.bin"
)


def extract(file: UploadFile):
    raw = file.file.read(32 * 1024**2 + 1)
    if not raw or len(raw) > 32 * 1024**2:
        raise HTTPException(413, "Выберите непустой файл до 32 МБ.")
    if raw.startswith(b"%PDF-"):
        try:
            pdf = PdfReader(BytesIO(raw))
            if pdf.is_encrypted or len(pdf.pages) > 120:
                raise HTTPException(422, "Поддерживаются PDF без пароля до 120 страниц.")
            pages = [" ".join((page.extract_text() or "").split()) for page in pdf.pages]
        except HTTPException:
            raise
        except Exception:  # noqa: BLE001 - malformed PDF objects can raise parser-specific exceptions
            raise HTTPException(422, "Не удалось прочитать PDF. Проверьте файл.")
        missing = [i for i, p in enumerate(pages, 1) if not p]
        if missing:
            raise HTTPException(
                422,
                "Нет текста на страницах "
                + ", ".join(map(str, missing[:10]))
                + ". Для сканов нужен OCR.",
            )
        text = "\n".join(f"Стр. {i} · {p}" for i, p in enumerate(pages, 1))
        if len(text) > 240000:
            raise HTTPException(422, "В PDF больше 240 000 знаков. Разделите файл.")
        return {"text": text, "pages": len(pages)}
    with tempfile.TemporaryDirectory(prefix="sofia-voice-") as tmp:
        folder = Path(tmp)
        try:
            subprocess.run(
                [
                    "ffmpeg",
                    "-loglevel",
                    "error",
                    "-nostdin",
                    "-protocol_whitelist",
                    "pipe",
                    "-i",
                    "pipe:0",
                    "-vn",
                    "-t",
                    "601",
                    "-ac",
                    "1",
                    "-ar",
                    "16000",
                    "clip.wav",
                ],
                input=raw,
                cwd=tmp,
                check=True,
                timeout=60,
                capture_output=True,
            )
            if (folder / "clip.wav").stat().st_size > 600 * 32000 + 1024:
                raise HTTPException(422, "Разделите запись на фрагменты до 10 минут.")
            subprocess.run(
                [
                    "whisper-cli",
                    "-m",
                    str(WHISPER),
                    "-l",
                    "ru",
                    "-f",
                    "clip.wav",
                    "-otxt",
                    "-of",
                    "speech",
                ],
                cwd=tmp,
                check=True,
                timeout=300,
                capture_output=True,
            )
            text = (folder / "speech.txt").read_text().strip()
        except (OSError, subprocess.SubprocessError):
            raise HTTPException(
                422,
                "Не удалось распознать запись. Проверьте аудиодорожку, FFmpeg и Whisper.",
            )
        if not text:
            raise HTTPException(422, "Речь не обнаружена.")
        return {"text": text}
