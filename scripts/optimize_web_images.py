#!/usr/bin/env python3
"""Prepare a mirrored image folder, with optional backed-up replacement in the project.

Requires Pillow with WebP support. Run from the project root.
"""
import argparse
import csv
from dataclasses import dataclass
import os
from pathlib import Path
import re
import shutil

from PIL import Image, ImageOps, features

ASSET_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".svg", ".gif", ".ico", ".avif"}
TEXT_EXTENSIONS = {".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".css", ".scss",
                   ".html", ".php", ".json", ".webmanifest", ".md", ".sql", ".ps1"}
IGNORED = {".git", "node_modules", "dist", "build", "repro-out", "vendor", "__pycache__"}
SOURCE_ART = {
    Path("src/assets/NeuoMobius.png"),
    Path("src/assets/NeuroCerebro.png"),
    Path("src/assets/cerebro.png"),
}


@dataclass
class Result:
    source: Path
    output: Path
    size_before: int
    size_after: int
    dimensions_before: str
    dimensions_after: str
    note: str

    @property
    def savings(self):
        return (self.size_before - self.size_after) * 100 / max(self.size_before, 1)


def paths_under(base, suffixes, excluded):
    for directory, subdirs, filenames in os.walk(base):
        subdirs[:] = sorted(name for name in subdirs if name not in excluded and not name.startswith("."))
        for filename in sorted(filenames):
            path = Path(directory, filename)
            if not path.is_symlink() and path.suffix.lower() in suffixes:
                yield path


def is_protected_png(relative):
    return relative.suffix.lower() == ".png" and (
        relative.parts[:2] == ("server-php", "assets")
        or relative.parent == Path("public") and relative.name.startswith("pwa-")
    )


def transform(source, relative, root, output):
    out = output / relative
    out.parent.mkdir(parents=True, exist_ok=True)
    size = source.stat().st_size

    def unchanged(reason, dimensions):
        shutil.copy2(source, out)
        return Result(relative, relative, size, size, dimensions, dimensions, reason)

    ext = relative.suffix.lower()
    if ext == ".svg":
        return unchanged("SVG conservado para mantener IDs, trazos y compatibilidad", "vector")

    with Image.open(source) as original:
        dimensions = f"{original.width}x{original.height}"
        if getattr(original, "n_frames", 1) > 1 or ext in {".gif", ".ico", ".avif"}:
            return unchanged("Formato especializado o imagen animada", dimensions)
        if relative.parts[0] == "ClinicasLaudos" or relative in SOURCE_ART:
            return unchanged("Arte fuente o referencia técnica, fuera de la carga web", dimensions)
        if is_protected_png(relative):
            original.save(out, format="PNG", optimize=True, icc_profile=original.info.get("icc_profile"))
            with Image.open(out) as encoded:
                if (original.convert("RGBA").tobytes() != encoded.convert("RGBA").tobytes()
                        or out.stat().st_size + 256 >= size):
                    return unchanged("PNG exigido por PWA o generador de PDF; ahorro insuficiente", dimensions)
            return Result(relative, relative, size, out.stat().st_size, dimensions, dimensions,
                          "PNG optimizado sin alterar píxeles ni ruta")

        avatar = relative.parent == Path("public") and relative.stem == "dr-foto"
        if ext == ".webp" and size < 100 * 1024 and not avatar:
            return unchanged("WebP ligero existente", dimensions)
        oriented = ImageOps.exif_transpose(original)
        alpha = "A" in oriented.getbands() or "transparency" in oriented.info
        flat = alpha or "logo" in relative.stem.lower() or "icon" in relative.stem.lower()
        pixels = oriented.convert("RGBA" if alpha else "RGB")
        if avatar:
            edge = min(256, pixels.width, pixels.height)
            pixels = ImageOps.fit(pixels, (edge, edge), method=Image.Resampling.LANCZOS)
        elif not flat and pixels.width > 1600:
            pixels.thumbnail((1600, pixels.height), Image.Resampling.LANCZOS)

        target = out.with_suffix(".webp")
        live_target = root / target.relative_to(output)
        if target != out and live_target.exists():
            return unchanged("Ya existe un WebP con ese nombre; se conserva el archivo original", dimensions)
        pixels.save(target, format="WEBP", quality=78 if avatar else 80, method=6, lossless=flat,
                    exact=alpha, icc_profile=original.info.get("icc_profile"))
        with Image.open(target) as encoded:
            encoded.load()
            if encoded.format != "WEBP" or encoded.size != pixels.size or (
                alpha and encoded.convert("RGBA").getchannel("A").tobytes() != pixels.getchannel("A").tobytes()
            ):
                raise ValueError(f"No pasó la verificación de integridad: {relative}")
        if target.stat().st_size + 256 >= size:
            target.unlink()
            return unchanged("Ahorro insuficiente para justificar el cambio", dimensions)

        note = "WebP con recorte centrado para avatar" if avatar else "WebP sin pérdida" if flat else "WebP para web"
        if relative.suffix.lower() == ".png" and alpha and target != out:
            shutil.copy2(source, out)
            note += "; también conserva el PNG transparente"
        return Result(relative, target.relative_to(output), size, target.stat().st_size, dimensions,
                      f"{pixels.width}x{pixels.height}", note)


def apply_results(root, source_dir, output, backup, results):
    if backup.exists():
        raise SystemExit(f"Ya existe el respaldo {backup}. Usa otro --backup para una ejecución nueva.")
    converted = [r for r in results if r.size_after < r.size_before]
    # Reject stale staging data before any changes to live assets.
    for result in results:
        live = root / result.source
        staged_source = source_dir / result.source
        if not live.is_file() or live.is_symlink() or live.read_bytes() != staged_source.read_bytes():
            raise SystemExit(f"La imagen de origen y la ruta activa difieren: {result.source}")

    renamed = {r.source.name: r.output.name for r in converted if r.source != r.output}
    stem_counts = {}
    for r in results:
        stem_counts[r.source.name] = stem_counts.get(r.source.name, 0) + 1
    collision = next((n for n in renamed if stem_counts[n] > 1), None)
    # A basename can appear in both a browser path and a compatible PNG path.
    # Resolve duplicate basenames by retaining references outside the web source.
    if collision:
        unsafe = [n for n in renamed if stem_counts[n] > 1 and
                  not all(r.source.parts[0] in {"src", "server-php"} for r in results if r.source.name == n)]
        if unsafe:
            raise SystemExit(f"Hay nombres ambiguos. Verifica las rutas de: {', '.join(unsafe)}")

    excluded = IGNORED | {source_dir.name, output.name, backup.name}
    ref_edits = {}
    for path in paths_under(root, TEXT_EXTENSIONS, excluded):
        data = path.read_bytes()
        updated = data
        for old, new in renamed.items():
            if stem_counts[old] > 1 and path.relative_to(root).parts[0] != "src":
                continue
            pattern = rb"(?<![\w.-])" + re.escape(old.encode()) + rb"(?![\w.-])"
            updated = re.sub(pattern, new.encode(), updated)
        if data != updated:
            ref_edits[path] = updated

    backup.mkdir(parents=True)
    for path in [*(root / r.source for r in results), *ref_edits]:
        snapshot = backup / path.relative_to(root)
        snapshot.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(path, snapshot)

    try:
        for result in converted:
            shutil.copyfile(output / result.output, root / result.output)
        for path, updated in ref_edits.items():
            path.write_bytes(updated)
        for result in converted:
            if result.source != result.output and not (output / result.source).exists():
                (root / result.source).unlink()
    except OSError:
        for result in converted:
            if result.source != result.output:
                (root / result.output).unlink(missing_ok=True)
        for path in [*(root / r.source for r in converted), *ref_edits]:
            shutil.copy2(backup / path.relative_to(root), path)
        raise

    print(f"Respaldo: {backup}")
    print("Referencias actualizadas:")
    for path in ref_edits:
        print(f"  {path.relative_to(root)}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=Path("imagenes-para-convertir"))
    parser.add_argument("--output", type=Path, default=Path("imagenes-convertidas"))
    parser.add_argument("--backup", type=Path, default=Path("_backup-imagenes-originales"))
    parser.add_argument("--apply", action="store_true", help="Aplica los resultados en el proyecto después de respaldar.")
    args = parser.parse_args()
    root = Path.cwd()
    if not features.check("webp"):
        parser.error("Pillow debe incluir soporte WebP.")
    if not args.source.is_dir() or args.output.exists() or args.source.resolve() == root:
        parser.error("Se necesita una carpeta de origen existente y una carpeta de salida nueva.")
    if args.apply and args.backup.exists():
        parser.error("El respaldo ya existe. Elige otro con --backup.")
    if len({p.resolve() for p in (args.source, args.output, args.backup)}) != 3:
        parser.error("Origen, salida y respaldo deben ser rutas distintas.")

    results = [transform(path, path.relative_to(args.source), root, args.output)
               for path in paths_under(args.source, ASSET_EXTENSIONS, IGNORED)]
    if not results:
        parser.error("No se encontraron imágenes elegibles.")
    summary = args.output / "resumen.csv"
    with summary.open("w", encoding="utf-8", newline="") as file:
        writer = csv.writer(file)
        writer.writerow(["original", "formato original", "bytes original", "dimensiones originales",
                         "resultado", "formato nuevo", "bytes nuevo", "dimensiones nuevas", "ahorro %", "nota"])
        for r in results:
            writer.writerow([r.source, r.source.suffix, r.size_before, r.dimensions_before,
                             r.output, r.output.suffix, r.size_after, r.dimensions_after, f"{r.savings:.1f}", r.note])
            print(f"{r.source} | {r.source.suffix} {r.size_before / 1024:.1f} KiB {r.dimensions_before}"
                  f" → {r.output.suffix} {r.size_after / 1024:.1f} KiB {r.dimensions_after} | {r.savings:.1f}% | {r.note}")
    print(f"Informe: {summary}")
    if args.apply:
        apply_results(root, args.source, args.output, args.backup, results)


if __name__ == "__main__":
    main()
