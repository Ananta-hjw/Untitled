"""Lay a ground texture over a whole map by scattering random patches of a small painting.

Repeating one piece of a painting edge to edge (even mirrored) shows the same shapes in rows and
seams down the middle. Here every patch is cut from a random place in the allowed areas of the
source, randomly flipped, and laid over the others with a soft round edge on a jittered grid, so
no shape repeats in a visible pattern. Patches keep the source's own pixel size (never enlarged).
"""
import numpy as np
from PIL import Image


def _feather(size):
    """A round mask: 1 in the middle, falling smoothly to 0 at the edge."""
    axis = np.linspace(-1, 1, size)
    dist = np.sqrt(axis[None, :] ** 2 + axis[:, None] ** 2)
    return np.clip((1 - dist) / 0.45, 0, 1) ** 1.5


def scatter(source, regions, size, patch=360, step=200, seed=1):
    """source: an RGB image. regions: (left, top, right, bottom) boxes a patch may be cut from,
    each at least `patch` px on both sides. size: (width, height) of the result."""
    rng = np.random.default_rng(seed)
    src = np.asarray(source.convert('RGB'), dtype=np.float32)
    width, height = size
    pad = patch
    shape = (height + 2 * pad, width + 2 * pad)
    mask = _feather(patch).astype(np.float32)
    boxes = [r for r in regions if r[2] - r[0] >= patch and r[3] - r[1] >= patch]
    areas = np.array([(r[2] - r[0] - patch + 1) * (r[3] - r[1] - patch + 1) for r in boxes], float)

    def pieces():
        cells = [(gx, gy) for gy in range(-patch // 2, height + patch // 2, step)
                 for gx in range(-patch // 2, width + patch // 2, step)]
        for i in rng.permutation(len(cells)):
            gx, gy = cells[i]
            left, top, right, bottom = boxes[rng.choice(len(boxes), p=areas / areas.sum())]
            sx = rng.integers(left, right - patch + 1)
            sy = rng.integers(top, bottom - patch + 1)
            piece = src[sy:sy + patch, sx:sx + patch]
            if rng.random() < .5:
                piece = piece[:, ::-1]
            if rng.random() < .5:
                piece = piece[::-1, :]
            x = gx + int(rng.integers(-step // 3, step // 3 + 1)) - patch // 2 + pad
            y = gy + int(rng.integers(-step // 3, step // 3 + 1)) - patch // 2 + pad
            yield piece, min(max(x, 0), shape[1] - patch), min(max(y, 0), shape[0] - patch)

    # 바탕: 조각을 고르게 평균해 빈틈이 없게 한다.
    acc = np.zeros(shape + (3,), np.float32)
    weight = np.zeros(shape, np.float32)
    for piece, x, y in pieces():
        acc[y:y + patch, x:x + patch] += piece * mask[..., None]
        weight[y:y + patch, x:x + patch] += mask
    out = acc / np.maximum(weight, 1e-4)[..., None]
    out[weight < 1e-3] = src.reshape(-1, 3).mean(0)
    # 위: 조각을 무작위 순서로 하나씩 덮는다. 가운데는 원본 그대로라 결이 흐려지지 않고 가장자리만 섞인다.
    for piece, x, y in pieces():
        a = mask[..., None]
        out[y:y + patch, x:x + patch] = out[y:y + patch, x:x + patch] * (1 - a) + piece * a
    out = out[pad:pad + height, pad:pad + width]
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), 'RGB')
