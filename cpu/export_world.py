"""Read the scene emitted by tools/compose.gd without starting Godot.

The web runtime uses Godot world coordinates, clockwise triangles, and
Transform3D's nine row-major basis elements followed by the origin.
"""

import base64
import json
import math
from pathlib import Path
import re
import struct


SCENE = Path(__file__).resolve().parents[1] / "level" / "bund.tscn"
IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]


def numbers(value):
    return [float(v) for v in value.partition("(")[2].rstrip(")").split(",")]


def quoted_arg(value):
    """Extract the payload of SubResource("…") or PackedByteArray("…")."""
    return value.split('"')[1]


def rgb(value):
    return "#" + bytes(round(x * 255) for x in numbers(value)[:3]).hex()


def point(m, x, y, z):
    return [round(m[i] * x + m[i + 1] * y + m[i + 2] * z + m[9 + i // 3], 6)
            for i in (0, 3, 6)]


def compose(parent, local):
    basis = [sum(parent[r + k] * local[3 * k + c] for k in range(3))
             for r in (0, 3, 6) for c in range(3)]
    return basis + point(parent, *local[9:])


def segment_box(p, q, width):
    """A square rail with its local Z axis along the two visible endpoints."""
    x, y, z = (b-a for a, b in zip(p, q))
    flat = math.hypot(x, z)
    length = math.hypot(flat, y)
    c, s = (z/flat, x/flat) if flat else (1, 0)
    u, v = flat/length, y/length
    m = [c, -s*v, x/length, 0, u, v, -s, -c*v, z/length]
    return {"m": m + [(a+b)/2 for a, b in zip(p, q)], "size": [width, width, length]}


def place_boxes(m, boxes):
    return [{"size": b["size"], "m": compose(m, b["m"])} for b in boxes]


def array_mesh(surfaces, resources):
    vertices, indices, colors = [], [], []
    for surface in surfaces.split("}, {"):
        fields = {k: v.rstrip(",") for k, v in re.findall(r'^"(\w+)": (.+)$', surface, re.M)}
        material = resources[quoted_arg(fields["material"])]
        if "transparency" in material:  # The prop kit's auxiliary contact shadow.
            continue
        # Godot v2 arrays: vertex, normal, tangent; optional color and index.
        if fields["primitive"] != "3" or int(fields["format"]) not in (0x800000007, 0x80000100F):
            raise ValueError("Unsupported surface layout in level/bund.tscn")

        # Position data precedes the normals. Props also have an RGBA8 stream
        # and 16-bit indices. Each of their faces has a single flat color.
        count = int(fields["vertex_count"])
        offset = len(vertices) // 3
        data = base64.b64decode(quoted_arg(fields["vertex_data"]))
        vertices.extend(round(x, 6) for x in struct.unpack_from(f"<{count * 3}f", data))
        if "index_data" in fields:
            data = base64.b64decode(quoted_arg(fields["index_data"]))
            faces = struct.unpack(f'<{fields["index_count"]}H', data)
            rgba = base64.b64decode(quoted_arg(fields["attribute_data"]))
            colors.extend("#" + rgba[j * 4:j * 4 + 3].hex() for j in faces[::3])
        else:
            faces = range(count)
            colors.extend([rgb(material["shader_parameter/tint"])] * (count // 3))
        indices.extend(offset + j for j in faces)
    return {"v": vertices, "i": indices, "c": colors}


def sphere_mesh(mesh, color):
    """Low-detail geometry for the three distant Pearl Tower spheres."""
    rows, cols = 8, 12
    radius, half = float(mesh["radius"]), float(mesh["height"]) / 2
    vertices, indices = [], []
    for row in range(rows + 1):
        angle = math.pi * row / rows
        r, y = radius * math.sin(angle), half * math.cos(angle)
        for col in range(cols):
            phi = math.tau * col / cols
            vertices.extend(round(x, 6) for x in (r * math.cos(phi), y, r * math.sin(phi)))
            a, b = row * cols + col, row * cols + (col + 1) % cols
            if row < rows - 1:
                indices.extend((a, a + cols, b + cols))
            if 0 < row < rows:
                indices.extend((a, b + cols, b))
    return {"v": vertices, "i": indices, "c": [color] * (len(indices) // 3)}


def mesh_instance(path, m, props, resources, meshes):
    obj = {"id": path, "m": m, "mesh": "", "layer": int(props.get("layers", 1)), "shapes": []}
    mesh = resources[quoted_arg(props["mesh"])]
    if mesh["type"] == "ArrayMesh":
        name = json.loads(mesh["resource_name"]) if "resource_name" in mesh else path
        if name not in meshes:
            meshes[name] = array_mesh(mesh["surface_data"], resources)
        obj["mesh"] = name
    else:
        material = resources[quoted_arg(mesh["material"])]
        color = rgb(material["shader_parameter/tint"])
        if mesh["type"] == "SphereMesh":
            meshes[path] = sphere_mesh(mesh, color)
            obj["mesh"] = path
        else:
            obj.update(size=numbers(mesh["size"]), mat=json.loads(material["resource_name"]), color=color)
    return obj


def world_dict():
    resources, transforms, objects, meshes, signs = {}, {}, {}, {}, []
    for block in SCENE.read_text(encoding="utf-8").split("\n\n"):
        header, _, body = block.partition("\n")
        if not header.startswith(("[sub_resource ", "[node ")):
            continue
        meta = dict(re.findall(r'(\w+)="([^"]*)"', header))
        kind = meta["type"]
        props = dict(line.split(" = ", 1) for line in body.splitlines() if " = " in line)
        if header.startswith("[sub_resource "):
            props["type"] = kind
            if kind == "ArrayMesh":
                props["surface_data"] = body
            resources[meta["id"]] = props
            continue

        parent = meta.get("parent")
        path = meta["name"] if parent else "."
        if parent and parent != ".":
            path = parent + "/" + path
        m = transforms[parent] if parent else IDENTITY
        if "transform" in props:
            m = compose(m, numbers(props["transform"]))
        transforms[path] = m

        if kind == "MeshInstance3D":
            objects[path] = mesh_instance(path, m, props, resources, meshes)
        elif kind == "CollisionShape3D":
            solid = resources[quoted_arg(props["shape"])]
            shapes = objects[parent.rsplit("/", 1)[0]]["shapes"]
            if "size" in solid:
                shapes.append({"m": m, "size": numbers(solid["size"])})
            else:
                xyz = numbers(solid["data"])
                tri = [v for j in range(0, len(xyz), 3) for v in point(m, *xyz[j:j + 3])]
                shapes.append({"tri": tri})
        elif kind == "Label3D":
            signs.append({"m": m, "text": json.loads(props["text"]),
                          "height": round(float(props["pixel_size"]) * int(props["font_size"]), 5),
                          "color": rgb(props["modulate"]) if "modulate" in props else "#ffffff"})
    return {"objects": list(objects.values()), "meshes": meshes, "signs": signs}


if __name__ == "__main__":
    world = world_dict()
    print({key: len(items) for key, items in world.items()},
          "shapes", sum(len(obj["shapes"]) for obj in world["objects"]))
