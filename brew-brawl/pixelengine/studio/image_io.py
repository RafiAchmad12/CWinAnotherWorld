"""Pure-Python RGBA PNG, GIF89a, and concept image I/O utilities."""

from __future__ import annotations

import base64
import math
import os
import struct
import subprocess
import tempfile
import zlib
from pathlib import Path
from typing import Dict, Iterable, List, Tuple

RGBA = Tuple[int, int, int, int]


def _png_chunk(chunk_type: bytes, data: bytes) -> bytes:
    chunk = chunk_type + data
    crc = zlib.crc32(chunk) & 0xFFFFFFFF
    return struct.pack(">I", len(data)) + chunk + struct.pack(">I", crc)


def write_rgba_png(path: str | Path, width: int, height: int, pixels: List[List[RGBA]]) -> None:
    """Write a lossless 8-bit RGBA PNG using uncompressed scanline filters (type 0)."""
    raw = bytearray()
    for y in range(height):
        raw.append(0)
        row = pixels[y]
        for x in range(width):
            r, g, b, a = row[x]
            raw.extend((r, g, b, a))

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(raw), level=9)

    png_bytes = bytearray(b"\x89PNG\r\n\x1a\n")
    png_bytes.extend(_png_chunk(b"IHDR", ihdr))
    png_bytes.extend(_png_chunk(b"IDAT", idat))
    png_bytes.extend(_png_chunk(b"IEND", b""))

    Path(path).write_bytes(png_bytes)


def decode_rgba_png(path: str | Path) -> Tuple[int, int, List[List[RGBA]]]:
    """Decode an 8-bit RGBA or RGB non-interlaced PNG file using Python stdlib."""
    data = Path(path).read_bytes()
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError(f"{path} is not a valid PNG file")

    pos = 8
    width = height = 0
    color_type = bit_depth = -1
    idat_chunks: List[bytes] = []

    while pos < len(data):
        length = struct.unpack(">I", data[pos : pos + 4])[0]
        ctype = data[pos + 4 : pos + 8]
        cdata = data[pos + 8 : pos + 8 + length]
        pos += 12 + length
        if ctype == b"IHDR":
            width, height, bit_depth, color_type, _comp, _flt, interlace = struct.unpack(
                ">IIBBBBB", cdata
            )
            if bit_depth != 8 or color_type not in (2, 6) or interlace != 0:
                raise ValueError(
                    f"Unsupported PNG format in {path}: depth={bit_depth}, type={color_type}, interlace={interlace}"
                )
        elif ctype == b"IDAT":
            idat_chunks.append(cdata)
        elif ctype == b"IEND":
            break

    bpp = 4 if color_type == 6 else 3
    raw = zlib.decompress(b"".join(idat_chunks))
    stride = width * bpp
    rows: List[List[RGBA]] = []
    prev_row = bytearray(stride)

    def paeth(a: int, b: int, c: int) -> int:
        p = a + b - c
        pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
        if pa <= pb and pa <= pc:
            return a
        return b if pb <= pc else c

    idx = 0
    for _ in range(height):
        ftype = raw[idx]
        idx += 1
        scan = bytearray(raw[idx : idx + stride])
        idx += stride
        recon = bytearray(stride)
        for i in range(stride):
            x = scan[i]
            a = recon[i - bpp] if i >= bpp else 0
            b = prev_row[i]
            c = prev_row[i - bpp] if i >= bpp else 0
            if ftype == 0:
                recon[i] = x
            elif ftype == 1:
                recon[i] = (x + a) & 0xFF
            elif ftype == 2:
                recon[i] = (x + b) & 0xFF
            elif ftype == 3:
                recon[i] = (x + ((a + b) >> 1)) & 0xFF
            elif ftype == 4:
                recon[i] = (x + paeth(a, b, c)) & 0xFF
            else:
                raise ValueError(f"Unsupported PNG filter {ftype}")
        prev_row = recon
        if bpp == 4:
            rows.append(
                [(recon[i], recon[i + 1], recon[i + 2], recon[i + 3]) for i in range(0, stride, 4)]
            )
        else:
            rows.append(
                [(recon[i], recon[i + 1], recon[i + 2], 255) for i in range(0, stride, 3)]
            )
    return width, height, rows


def load_any_image_rgba(path: str | Path) -> Tuple[int, int, List[List[RGBA]]]:
    """Load PNG natively or convert JPEG/BMP/GIF/WebP via Windows .NET System.Drawing."""
    p = Path(path)
    if p.suffix.lower() == ".png":
        try:
            return decode_rgba_png(p)
        except ValueError:
            pass  # Fall through to System.Drawing for indexed/grayscale PNGs

    fd, tmp_name = tempfile.mkstemp(suffix=".png")
    os.close(fd)
    tmp_png = Path(tmp_name)
    try:
        src_escaped = str(p.resolve()).replace("'", "''")
        dst_escaped = str(tmp_png.resolve()).replace("'", "''")
        ps_script = (
            "Add-Type -AssemblyName System.Drawing; "
            f"$bmp = [System.Drawing.Bitmap]::FromFile('{src_escaped}'); "
            "$rgba = New-Object System.Drawing.Bitmap($bmp.Width, $bmp.Height, "
            "[System.Drawing.Imaging.PixelFormat]::Format32bppArgb); "
            "$g = [System.Drawing.Graphics]::FromImage($rgba); "
            "$g.DrawImage($bmp, 0, 0, $bmp.Width, $bmp.Height); "
            f"$rgba.Save('{dst_escaped}', [System.Drawing.Imaging.ImageFormat]::Png); "
            "$g.Dispose(); $rgba.Dispose(); $bmp.Dispose()"
        )
        encoded = base64.b64encode(ps_script.encode("utf-16le")).decode("ascii")
        subprocess.run(
            ["powershell", "-NoProfile", "-EncodedCommand", encoded],
            check=True,
            capture_output=True,
        )
        return decode_rgba_png(tmp_png)
    finally:
        if tmp_png.exists():
            tmp_png.unlink()


def _lzw_encode(indices: List[int], min_code_size: int) -> bytes:
    """GIF89a variable-width LZW encoder."""
    clear_code = 1 << min_code_size
    eoi_code = clear_code + 1
    code_size = min_code_size + 1
    next_code = eoi_code + 1
    dictionary: Dict[Tuple[int, ...], int] = {(i,): i for i in range(clear_code)}

    bit_buffer = 0
    bit_count = 0
    output = bytearray()

    def emit(code: int, size: int) -> None:
        nonlocal bit_buffer, bit_count
        bit_buffer |= code << bit_count
        bit_count += size
        while bit_count >= 8:
            output.append(bit_buffer & 0xFF)
            bit_buffer >>= 8
            bit_count -= 8

    emit(clear_code, code_size)
    if not indices:
        emit(eoi_code, code_size)
        if bit_count > 0:
            output.append(bit_buffer & 0xFF)
        return bytes(output)

    prefix: Tuple[int, ...] = (indices[0],)
    for k in indices[1:]:
        candidate = prefix + (k,)
        if candidate in dictionary:
            prefix = candidate
        else:
            emit(dictionary[prefix], code_size)
            if next_code < 4096:
                dictionary[candidate] = next_code
                next_code += 1
                if next_code > (1 << code_size) and code_size < 12:
                    code_size += 1
            else:
                emit(clear_code, code_size)
                dictionary = {(i,): i for i in range(clear_code)}
                code_size = min_code_size + 1
                next_code = eoi_code + 1
            prefix = (k,)

    emit(dictionary[prefix], code_size)
    emit(eoi_code, code_size)
    if bit_count > 0:
        output.append(bit_buffer & 0xFF)
    return bytes(output)


def write_animated_gif(
    path: str | Path,
    frames_rgba: List[List[List[RGBA]]],
    durations_ms: List[int],
    palette_colors: Iterable[RGBA] | None = None,
    scale: int = 4,
    bg_color: Tuple[int, int, int] = (34, 38, 52),
) -> None:
    """Write a crisp nearest-neighbor animated GIF89a supporting up to 255 opaque colors."""
    if not frames_rgba:
        raise ValueError("frames_rgba cannot be empty")
    src_h = len(frames_rgba[0])
    src_w = len(frames_rgba[0][0])
    out_w = src_w * scale
    out_h = src_h * scale

    gct_colors: List[Tuple[int, int, int]] = [bg_color]
    rgba_to_gif_idx: Dict[RGBA, int] = {}

    if palette_colors is not None:
        for rgba in palette_colors:
            if rgba[3] == 0:
                rgba_to_gif_idx[rgba] = 0
            elif rgba not in rgba_to_gif_idx:
                rgba_to_gif_idx[rgba] = len(gct_colors)
                gct_colors.append(rgba[:3])

    # Include any colors observed directly in frames as fallback
    for frame in frames_rgba:
        for row in frame:
            for rgba in row:
                if rgba[3] == 0:
                    rgba_to_gif_idx[rgba] = 0
                elif rgba not in rgba_to_gif_idx:
                    if len(gct_colors) >= 256:
                        raise ValueError("GIF global color table exceeded 256 colors")
                    rgba_to_gif_idx[rgba] = len(gct_colors)
                    gct_colors.append(rgba[:3])

    bits_needed = max(2, int(math.ceil(math.log2(max(4, len(gct_colors))))))
    table_size = 1 << bits_needed
    while len(gct_colors) < table_size:
        gct_colors.append((0, 0, 0))

    gif = bytearray(b"GIF89a")
    gif.extend(struct.pack("<HHBBB", out_w, out_h, 0x80 | 0x70 | (bits_needed - 1), 0, 0))
    for r, g, b in gct_colors:
        gif.extend((r, g, b))

    gif.extend(b"\x21\xFF\x0BNETSCAPE2.0\x03\x01\x00\x00\x00")

    for frame_pixels, dur_ms in zip(frames_rgba, durations_ms):
        delay_cs = max(2, round(dur_ms / 10))
        gif.extend(b"\x21\xF9\x04\x08")
        gif.extend(struct.pack("<HBB", delay_cs, 0, 0))
        gif.extend(struct.pack("<BHHHHB", 0x2C, 0, 0, out_w, out_h, 0))

        flat_indices: List[int] = []
        for y in range(src_h):
            row_idx = [rgba_to_gif_idx.get(frame_pixels[y][x], 0) for x in range(src_w)]
            scaled_row: List[int] = []
            for idx in row_idx:
                scaled_row.extend([idx] * scale)
            for _ in range(scale):
                flat_indices.extend(scaled_row)

        min_code_size = bits_needed
        lzw_bytes = _lzw_encode(flat_indices, min_code_size=min_code_size)
        gif.append(min_code_size)
        for i in range(0, len(lzw_bytes), 255):
            sub = lzw_bytes[i : i + 255]
            gif.append(len(sub))
            gif.extend(sub)
        gif.append(0)

    gif.append(0x3B)
    Path(path).write_bytes(gif)
