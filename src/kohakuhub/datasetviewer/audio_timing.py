"""从有界的容器头部读取时长，并定位普通 PCM WAV 的采样帧。"""

from dataclasses import dataclass
from struct import pack, unpack_from

HEADER_LIMIT = 64 * 1024


@dataclass(frozen=True)
class PCM:
    rate: int
    frame_bytes: int
    offset: int
    size: int
    format_chunk: bytes

    def segment(self, start_ms):
        frame = min(start_ms * self.rate // 1000, self.size // self.frame_bytes - 1)
        skipped = frame * self.frame_bytes
        remaining = self.size - skipped
        chunks = self.format_chunk + pack("<4sI", b"data", remaining)
        padding = remaining % 2
        header = pack("<4sI4s", b"RIFF", 4 + len(chunks) + remaining + padding, b"WAVE")
        return header + chunks, self.offset + skipped, self.offset + self.size, padding


@dataclass(frozen=True)
class AudioTiming:
    duration_ms: int
    pcm: PCM | None = None


def milliseconds(samples, rate):
    return max(1, (samples * 1000 + rate // 2) // rate)


def audio_timing(header, size, media_type):
    if media_type == "audio/flac":
        if len(header) >= 42 and header[:4] == b"fLaC":
            if header[4] & 0x7F == 0 and header[5:8] == b"\x00\x00\x22":
                info = int.from_bytes(header[18:26], "big")
                rate, samples = info >> 44, info & ((1 << 36) - 1)
                if rate and samples:
                    return AudioTiming(milliseconds(samples, rate))
        return None
    if media_type != "audio/wav" or len(header) < 12:
        return None
    if header[:4] != b"RIFF" or header[8:12] != b"WAVE":
        return None

    riff_end = unpack_from("<I", header, 4)[0] + 8
    if riff_end > size:
        return None
    position = 12
    format_chunk = None
    while position + 8 <= min(riff_end, len(header)):
        kind, length = unpack_from("<4sI", header, position)
        start = position + 8
        stop = start + length
        padded_stop = stop + length % 2
        if stop > riff_end:
            return None
        if kind == b"fmt ":
            if length < 16 or padded_stop > len(header):
                return None
            codec, channels, rate, _, frame_bytes, bits = unpack_from(
                "<HHIIHH", header, start
            )
            # WAVE_FORMAT_EXTENSIBLE may identify the same PCM encoding by GUID.
            pcm_extensible = (
                codec == 0xFFFE
                and length >= 40
                and header[start + 24 : start + 40]
                == bytes.fromhex("0100000000001000800000aa00389b71")
            )
            if (
                (codec != 1 and not pcm_extensible)
                or not channels
                or not rate
                or bits not in (8, 16, 24, 32)
                or frame_bytes != channels * bits // 8
            ):
                return None
            format_chunk = header[position:padded_stop]
        elif kind == b"data" and format_chunk:
            if not length or length % frame_bytes:
                return None
            pcm = PCM(rate, frame_bytes, start, length, format_chunk)
            return AudioTiming(milliseconds(length // frame_bytes, rate), pcm)
        position = padded_stop
    return None
