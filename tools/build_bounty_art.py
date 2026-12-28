"""Repaint chapter 12 elite motion sheets without moving any animation pixels."""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageColor

ASSETS = Path(__file__).resolve().parents[1] / "src/assets"
MONSTERS = ASSETS / "monsters"
ROCK_SHELL = ASSETS / "chapter4/main2/monsters/rock-shell"

# Shadow, midtone and light. Very bright source accents retain their material colour.
VARIANTS = {
    "wall-roller": (MONSTERS / "ash-roller", ["#282333", "#73565c", "#edb77d"]),
    "cliff-plume": (MONSTERS / "cliff-hawk", ["#1d242d", "#756958", "#eadac4"]),
    "ash-pack-alpha": (MONSTERS / "ember-wolf", ["#211b28", "#5b4148", "#aea0a1"]),
    "gorge-ember-hound": (MONSTERS / "ember-wolf", ["#2b1a19", "#9c5141", "#eab278"]),
    "camp-shell-brute": (ROCK_SHELL, ["#172825", "#53693f", "#c0c991"]),
    "camp-frost-stalker": (MONSTERS / "frost-wolf", ["#202638", "#646b93", "#d9e0f0"]),
}


def recolour(image: Image.Image, palette: list[str]) -> Image.Image:
    rgba = np.asarray(image.convert("RGBA"))
    rgb = rgba[..., :3].astype(np.float32)
    lum = rgb @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    ramp = np.array([ImageColor.getrgb(tone) for tone in palette])
    toned = np.stack([np.interp(lum, (18, 115, 242), channel) for channel in ramp.T], axis=-1)
    # Keep the original lit eyes, fire and reflections visible on top of the painted palette.
    strength = (0.84 - 0.47 * np.clip((lum - 143) / 106, 0, 1))[..., None]
    result = rgba.copy()
    result[..., :3] = np.uint8(np.clip(rgb * (1 - strength) + toned * strength, 0, 255))
    return Image.fromarray(result)


def build() -> None:
    for ident, (source, palette) in VARIANTS.items():
        target = ASSETS / "chapter12/bounties" / ident
        target.mkdir(parents=True, exist_ok=True)
        sheets = json.loads((source / "animation_frames.json").read_text())["sheets"]
        for sheet in sheets:
            name = Path(sheet).with_suffix(".webp").name
            with Image.open(source / name) as image:
                recolour(image, palette).save(target / name, quality=89, method=5)


if __name__ == "__main__":
    build()
