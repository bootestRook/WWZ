"""Four upper-storey elevations. RGB is albedo and A controls glass reflection."""
import numpy as np


def highrise(kind, X, Y, rng):
    """Bake a four by four repeat of 128 px bays with Y pointing upwards."""
    u, v = X % 128, Y % 128
    x = np.abs(u - 63.5)
    # Balance lit rooms, blinds and plain glass independently for each block.
    room = rng.permutation(16).reshape(4, 4)[(Y // 128).astype(int), (X // 128).astype(int)]
    cast = rng.uniform(-10, 10, 16)[room]
    out = np.empty((*u.shape, 4), dtype=np.float32)

    def paint(mask, color, tone=0, shine=0):
        out[mask, :3] = color
        if isinstance(tone, np.ndarray):
            out[mask, :3] += tone[mask, None]
        out[mask, 3] = shine

    def band(lo, hi, color, width=64):
        paint((v >= lo) & (v < hi) & (x < width), color)

    def windows(width, low, high, color, shine, warm=False):
        edge = np.minimum(width - x, np.minimum(v - low, high - v))
        pane = edge > 0
        tint = cast + (v - low) * .21
        paint(pane, color, tint, shine)
        if warm:
            paint(pane & (room <= 1), (153, 108, 61), tint, 95)
            curtain = pane & (room < 9) & (x > width - 7 - room * 2)
            paint(curtain, (154, 131, 100), tint + np.cos(u * .98) * 19, 104)
        else:
            # Staggered reflected bays and office lighting behind the glass.
            paint(pane & ((X + .42 * Y) % 256 < 63), color, tint + 14, shine)
            paint(pane & (room < 5) & (v == high - 17) & (x < 42), (205, 217, 202), shine=130)
        blind = pane & (room >= 11) & (v > high - (room-10)*12)
        paint(blind, (149, 134, 110) if warm else (113, 139, 149), cast - (v % 4 == 0)*19, 124)
        paint(pane & ((v > high-6) | (u < 68-width)), (35, 44, 49), shine=72)
        paint((edge >= -3) & ~pane, (34, 41, 43))

    if kind == 'bronze':
        # Fluted limestone piers, paired bronze casements and stepped spandrel.
        out[:] = (88, 64, 46, 0)
        paint(x >= 39, (199, 167, 120), -((u % 6) * 4))
        paint(x >= 50, (228, 200, 155), -(u % 12 < 3).astype(int)*26)
        paint((u > 98) & (u < 105), (68, 52, 43))
        paint((u >= 25) & (u < 29), (241, 197, 125))
        for i in range(3):
            band(3+i*4, 6+i*4, (216, 163, 83), 33-i*9)
        band(15, 20, (141, 97, 61), 37)
        band(19, 21, (250, 204, 125), 37)
        windows(30, 25, 119, (38, 53, 65), 139, True)
        paint((v > 24) & (v < 120) & ((x < 2) | (np.abs(v-96) < 2)), (97, 70, 46))
        band(98, 99, (204, 151, 89), 30)
        band(123, 127, (52, 41, 40), 39)

    elif kind == 'ribbon':
        # Continuous white overhang with dark blue spandrel and a recessed strip.
        out[:] = (62, 98, 122, 0)
        band(0, 6, (122, 148, 157))
        band(6, 28, (221, 221, 207))
        band(28, 31, (247, 247, 232))
        band(31, 36, (36, 55, 71))
        windows(62, 40, 113, (46, 88, 119), 173)
        paint((u < 3) & (v > 35), (124, 160, 172))
        band(84, 87, (28, 50, 66))
        band(87, 88, (155, 183, 196))
        band(117, 128, (33, 51, 68))

    elif kind == 'jade':
        # Tall, narrow fins across a green curtain wall. A few deeper fins
        # span several floors, breaking the square grid at oblique angles.
        out[:] = (29, 57, 57, 0)
        windows(58, 6, 125, (31, 85, 84), 198)
        band(16, 33, (35, 75, 73), 57)
        band(33, 35, (81, 124, 118), 57)
        paint(u <= 5, (168, 186, 169))
        paint(u >= 121, (22, 47, 49))
        paint((X % 256) < 13, (92, 133, 126))
        paint((X % 256) < 4, (197, 211, 191))

    elif kind == 'clay':
        # Buff stone surrounds and inset balconies over warm running bond.
        course = (Y // 4).astype(int)
        offset = (X + (course % 2)*6) % 512
        brick = rng.uniform(-11, 11, (128, 43))[course, (offset//12).astype(int)]
        paint(u >= 0, (173, 95, 65), brick)
        paint((v % 4 == 0) | (offset % 12 == 0), (157, 111, 85))
        band(19, 121, (226, 194, 157), 46)
        band(24, 113, (90, 61, 52), 41)
        windows(35, 29, 108, (57, 65, 70), 113, True)
        paint((v > 28) & (v < 109) & ((x < 2) | (np.abs(v-85) < 2)), (211, 191, 161))
        band(116, 121, (244, 221, 179), 49)
        band(0, 14, (117, 62, 48))
        band(14, 18, (159, 128, 106))
        band(18, 23, (239, 212, 174))
        paint((x <= 47) & (v >= 23) & (v < 52) & (u % 9 < 2), (48, 54, 55))
        band(48, 53, (46, 54, 56), 46)
        band(53, 54, (183, 157, 121), 46)
    else:
        raise ValueError(kind)
    return out.clip(0, 255)
