"""Reproduce the two original, speech-free instrumental and motion studies."""

import json, subprocess as sp
from pathlib import Path
import numpy as np

out = Path("public/media")
catalog = []
for k, (name, track, film, topics, keys, colors) in enumerate(
    [
        (
            "dusk",
            "Evening keys",
            "Violet tide",
            ["sleep", "connection"],
            [48, 55, 62, 64, 59, 55, 52, 60],
            [[26, 22, 69], [152, 124, 199], [255, 196, 162]],
        ),
        (
            "dew",
            "A quiet morning",
            "Soft horizons",
            ["exam", "work", "ground", "general"],
            [50, 57, 61, 66, 64, 57, 54, 61],
            [[27, 67, 73], [108, 175, 171], [249, 222, 180]],
        ),
    ]
):
    rate = 32000
    t = np.arange(36 * rate) / rate
    song = np.zeros_like(t)
    for i in range(24):
        dt = np.maximum(0, t - i * 1.41)
        for key, amp in [(keys[i % 8], 0.18), (keys[(i // 8 * 3) % 8] - 12, 0.07)]:
            w = 440 * 2 ** ((key - 69) / 12) * 2 * np.pi * dt
            song += (
                amp
                * (np.sin(w) + 0.25 * np.sin(2.002 * w) + 0.32 * np.sin(1.001 * w))
                * (1 - np.exp(-4 * dt))
                * np.exp(-0.72 * dt)
            )
    song *= np.minimum(1, (36 - t) * 0.35)
    sp.run(
        [
            "ffmpeg",
            "-loglevel",
            "error",
            "-y",
            "-f",
            "f32le",
            "-ar",
            str(rate),
            "-ac",
            "1",
            "-i",
            "-",
            "-b:a",
            "80k",
            str(out / (name + ".mp3")),
        ],
        input=song.astype("f").tobytes(),
        check=True,
    )
    w, h = 640, 360
    proc = sp.Popen(
        [
            "ffmpeg",
            "-loglevel",
            "error",
            "-y",
            "-f",
            "rawvideo",
            "-s",
            "640x360",
            "-r",
            "24",
            "-pixel_format",
            "rgb24",
            "-i",
            "-",
            "-vcodec",
            "libx264",
            "-threads",
            "2",
            "-preset",
            "fast",
            "-crf",
            "21",
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "faststart",
            str(out / (name + ".mp4")),
        ],
        stdin=sp.PIPE,
    )
    y, x = np.mgrid[:h, :w].astype("f")
    x /= w
    y /= h
    a, b, c = np.array(colors, dtype="f")
    for i in range(432):
        v = i / 432 * 2 * np.pi
        z = 0.12 + 0.88 * np.exp(-4 * (y - 0.54) ** 2)
        light = np.exp(
            -5
            * ((x - 0.48 - 0.19 * np.sin(v)) ** 2 + (y - 0.47 - 0.08 * np.cos(v)) ** 2)
        )
        img = (a + (b - a) * z[..., None]) * (1 - light[..., None]) + c * light[
            ..., None
        ]
        for j in range(5):
            wave = (
                0.50
                + 0.064 * j
                + 0.115 * np.sin(4.4 * x + v + j * 0.91)
                + 0.045 * np.sin(x * 7 - v * 2 + j)
            )
            alpha = (0.28 + 0.04 * j) * np.clip((y - wave) * 85, 0, 1)
            img += ((b * (1 - j * 0.23) + a * j * 0.23) - img) * alpha[..., None] + (
                13 * np.exp(-100 * np.abs(y - wave))
            )[..., None]
        proc.stdin.write(np.clip(img, 0, 255).astype("uint8").tobytes())
    proc.stdin.close()
    assert proc.wait() == 0
    sp.run(
        [
            "ffmpeg",
            "-loglevel",
            "error",
            "-y",
            "-i",
            str(out / (name + ".mp4")),
            "-frames:v",
            "1",
            str(out / (name + ".webp")),
        ],
        check=True,
    )
    catalog.append(
        dict(
            id=name,
            track=track,
            film=film,
            topics=topics,
            audioSeconds=36,
            videoSeconds=18,
            source="tools_media.py",
            license="Original project media, supplied for use with Ember",
            attribution="Ember • synthesized piano tones and procedural waves",
        )
    )
(out / "catalog.json").write_text(json.dumps(catalog, indent=2))
