"""将已授权的 WAV / FLAC 字节流编码成低延迟 Ogg Opus。"""

import asyncio
from contextlib import aclosing, asynccontextmanager, suppress
from functools import lru_cache
from shutil import which
from subprocess import DEVNULL, PIPE, SubprocessError, run

from anyio import CancelScope

INPUT_FORMATS = {"audio/wav": "wav", "audio/flac": "flac"}
ENCODING_IDLE_TIMEOUT = 20


@lru_cache(maxsize=1)
def opus_encoder():
    ffmpeg = which("ffmpeg")
    if ffmpeg:
        try:
            result = run(
                [ffmpeg, "-hide_banner", "-encoders"],
                stdout=PIPE,
                stderr=DEVNULL,
                timeout=3,
                check=True,
            )
            if b"libopus" in result.stdout:
                return ffmpeg
        except (OSError, SubprocessError):
            pass
    return None


@asynccontextmanager
async def open_opus_stream(encoder, source, media_type, *, input_file=None, start_ms=0):
    input_options = (
        ["-ss", f"{start_ms / 1000:.3f}", "-i", input_file]
        if input_file else ["-i", "pipe:0"]
    )
    process = await asyncio.create_subprocess_exec(
        encoder,
        "-nostdin", "-hide_banner", "-loglevel", "error",
        "-protocol_whitelist", "file" if input_file else "pipe",
        "-f", INPUT_FORMATS[media_type],
        "-threads", "1", "-probesize", "32768", "-analyzeduration", "100000",
        *input_options,
        "-map", "0:a:0", "-map_metadata", "-1", "-map_chapters", "-1",
        "-c:a", "libopus", "-b:a", "48k", "-vbr", "on", "-ar", "48000",
        "-frame_duration", "20", "-page_duration", "100000",
        "-flush_packets", "1", "-f", "ogg", "pipe:1",
        stdin=asyncio.subprocess.DEVNULL if input_file else asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.DEVNULL,
    )

    async def feed():
        try:
            async with aclosing(source):
                async for chunk in source:
                    process.stdin.write(chunk)
                    await process.stdin.drain()
        finally:
            process.stdin.close()

    feeder = (
        asyncio.create_task(feed(), name="dataset-audio-opus-input")
        if not input_file else None
    )
    async def output():
        while chunk := await asyncio.wait_for(
            process.stdout.read(16 * 1024), ENCODING_IDLE_TIMEOUT
        ):
            yield chunk
        if await asyncio.wait_for(process.wait(), ENCODING_IDLE_TIMEOUT):
            raise OSError("FFmpeg could not encode dataset audio")
        if feeder:
            await asyncio.wait_for(asyncio.shield(feeder), ENCODING_IDLE_TIMEOUT)

    try:
        yield output()
    finally:
        with CancelScope(shield=True):
            if feeder:
                feeder.cancel()
            if process.returncode is None:
                with suppress(ProcessLookupError):
                    process.kill()
            drains = [process.stdout.read()]
            if feeder:
                drains.extend((feeder, process.stdin.wait_closed()))
            await asyncio.gather(*drains, return_exceptions=True)
            await process.wait()
