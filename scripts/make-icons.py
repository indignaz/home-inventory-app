"""Draws the app icons (a storage box on a green square) with no extra libraries."""
import struct
import zlib
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "app" / "icons"
BG = (47, 111, 94)
FG = (255, 255, 255)


def inside(x, y, x0, y0, x1, y1):
    return x0 <= x < x1 and y0 <= y < y1


def png(size):
    rows = bytearray()
    for py in range(size):
        rows.append(0)
        y = (py + 0.5) / size
        for px in range(size):
            x = (px + 0.5) / size
            colour = BG
            # Lid, then body, then the handle slot cut out of the body.
            if inside(x, y, 0.25, 0.31, 0.75, 0.41) or inside(x, y, 0.29, 0.44, 0.71, 0.71):
                colour = FG
            if inside(x, y, 0.42, 0.52, 0.58, 0.57):
                colour = BG
            rows.extend(colour)

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    header = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(bytes(rows), 9)) + chunk(b"IEND", b"")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, size in (("icon-192.png", 192), ("icon-512.png", 512), ("apple-touch-icon.png", 180)):
        (OUT / name).write_bytes(png(size))
        print(f"wrote {OUT / name}")


if __name__ == "__main__":
    main()
