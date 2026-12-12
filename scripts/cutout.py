"""
Cut a person out of a photo for the memory portraits.

    pip install rembg pillow
    python scripts/cutout.py input.jpg public/images/girl.png

Produces a transparent PNG, trimmed to the person, about 900 px tall,
with a soft fade at the bottom so the portrait melts into the particles.
"""
import sys

import numpy as np
from PIL import Image
from rembg import new_session, remove


def main(src: str, dst: str, height: int = 900) -> None:
    session = new_session("u2net_human_seg")
    img = Image.open(src).convert("RGB")
    cut = np.array(remove(img, session=session, post_process_mask=True))
    alpha = cut[:, :, 3]
    ys, xs = np.where(alpha > 10)
    cut = cut[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
    h = cut.shape[0]
    ramp = np.clip((h - np.arange(h)) / (h * 0.28), 0, 1) ** 1.4
    cut[:, :, 3] = (cut[:, :, 3] * ramp[:, None]).astype(np.uint8)
    out = Image.fromarray(cut)
    scale = height / out.height
    out = out.resize((int(out.width * scale), height), Image.LANCZOS)
    out.save(dst)
    print(f"saved {dst} ({out.width}x{out.height})")


if __name__ == "__main__":
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(1)
    main(sys.argv[1], sys.argv[2])
