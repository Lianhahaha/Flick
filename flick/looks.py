"""The art styles a film can be made in. The stage has the other half of each: `stage/styles.js`."""

LOOKS = {  # id: (name, what it is, the figures it uses)
    "toy3d": ("3D animation", "blocky toy figures, big cartoon faces", "toy"),
    "storybook3d": ("Soft 3D", "rounded figures, warm light", "soft"),
    "clay": ("Claymation", "fingerprints in the clay, moved by hand", "soft"),
    "bricks": ("Toy bricks", "a world built out of studded bricks", "toy"),
    "cel2d": ("Cartoon", "bold colour, ink lines", "cel"),
    "anime": ("Anime", "clean two-tone shade, thin lines, glowing light", "cel"),
    "comic": ("Comic book", "heavy ink and printed dots", "cel"),
    "vector": ("Flat vector", "plain flat shapes, no lines", "cel"),
    "watercolor": ("Storybook", "watercolour on paper, pencil lines", "soft"),
    "pixel": ("Pixel art", "chunky pixels, few colours", "toy"),
    "lowpoly": ("Retro low-poly", "faceted shapes from an old console", "soft"),
}
DEFAULT = "toy3d"


def base(look: str | None) -> str:
    return LOOKS[look][2] if look in LOOKS else "soft"
