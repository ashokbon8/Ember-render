"""Create a portable source download without deployment state, secrets or test data."""

from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

source = [
    Path(name)
    for name in (
        "README.md",
        "HANDOFF.md",
        ".env.example",
        ".gitignore",
        "package.json",
        "package-lock.json",
        "tsconfig.json",
        "vite.config.ts",
        "playwright.config.ts",
        "eslint.config.js",
        "offline.mjs",
        "index.html",
        "requirements.txt",
        "tools_media.py",
        "tools_package.py",
    )
]
for root in ("backend", "src", "public", "tests", "supabase/migrations", "worker"):
    source.extend(
        p
        for p in Path(root).rglob("*")
        if p.is_file()
        and "__pycache__" not in p.parts
        and p.suffix
        in {
            ".py",
            ".ts",
            ".mjs",
            ".css",
            ".tsx",
            ".svg",
            ".webp",
            ".mp3",
            ".mp4",
            ".json",
            ".sql",
        }
    )
source.extend(
    Path("evidence") / f
    for f in [
        "welcome-1440.webp",
        "welcome-390.webp",
        "dashboard-1440.webp",
        "dashboard-390.webp",
        "admin-1440.webp",
        "admin-390.webp",
        "synthetic-owner-dashboard.webp",
        "synthetic-brief.pdf",
    ]
    if (Path("evidence") / f).exists()
)
with ZipFile("dist/ember-project.zip", "w", ZIP_DEFLATED) as out:
    for p in sorted(source):
        out.write(p, "ember/" + p.as_posix())
