"""
Creative Studio — Processamento real de imagens (Fase 5.2).
Usa Pillow (verificado). Operações: redimensionar, converter, remover fundo
(chroma simples), gerar textura PBR procedural, gerar wallpaper/gradiente,
criar icone. NAO baixa modelos gigantes; apenas processamento leve.
Uso: python creative_image.py <op> <input> <output> [args...]
"""
import sys
import json
from PIL import Image, ImageFilter
import os


def resize(src, dst, w, h):
    img = Image.open(src)
    img.resize((int(w), int(h)), Image.LANCZOS).save(dst)
    return {"op": "resize", "size": [int(w), int(h)], "out": dst}


def convert(src, dst, fmt):
    img = Image.open(src)
    img.save(dst, format=fmt.upper())
    return {"op": "convert", "format": fmt.upper(), "out": dst}


def remove_bg(src, dst, tol=30):
    img = Image.open(src).convert("RGBA")
    px = img.load()
    w, h = img.size
    bg = px[0, 0]
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if abs(r - bg[0]) <= tol and abs(g - bg[1]) <= tol and abs(b - bg[2]) <= tol:
                px[x, y] = (r, g, b, 0)
    img.save(dst)
    return {"op": "remove_bg", "tolerance": tol, "out": dst}


def gradient(src, dst, w, h, c1="#7c3aed", c2="#2563eb"):
    def hx(c):
        c = c.lstrip("#")
        return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4))
    a, b = hx(c1), hx(c2)
    img = Image.new("RGB", (int(w), int(h)))
    px = img.load()
    for y in range(int(h)):
        t = y / max(1, int(h) - 1)
        px_row = tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))
        for x in range(int(w)):
            px[x, y] = px_row
    img.save(dst)
    return {"op": "gradient", "colors": [c1, c2], "out": dst}


def pbr_texture(src, dst, size=256, seed=7):
    import random
    random.seed(seed)
    img = Image.new("RGB", (int(size), int(size)))
    px = img.load()
    for y in range(int(size)):
        for x in range(int(size)):
            n = random.randint(-20, 20)
            base = 128 + n
            px[x, y] = (max(0, min(255, base)), max(0, min(255, base)), max(0, min(255, base)))
    img.save(dst)
    return {"op": "pbr_texture", "size": int(size), "out": dst}


def icon(src, dst, size=256):
    img = Image.open(src).convert("RGBA")
    img.resize((int(size), int(size)), Image.LANCZOS).save(dst)
    return {"op": "icon", "size": int(size), "out": dst}


OPS = {
    "resize": resize,
    "convert": convert,
    "remove_bg": remove_bg,
    "gradient": gradient,
    "pbr_texture": pbr_texture,
    "icon": icon,
}


def main():
    if len(sys.argv) < 2 or sys.argv[1] not in OPS:
        print(json.dumps({"ok": False, "error": "op invalida", "ops": list(OPS.keys())}))
        sys.exit(2)
    op = sys.argv[1]
    a = sys.argv[2:]
    try:
        if op == "gradient":
            # gradient <out> <w> <h> [c1] [c2]
            res = gradient("", a[0], a[1], a[2], a[3] if len(a) > 3 else "#7c3aed", a[4] if len(a) > 4 else "#2563eb")
        elif op == "pbr_texture":
            # pbr_texture <out> [size] [seed]
            res = pbr_texture("", a[0], int(a[1]) if len(a) > 1 else 256, int(a[2]) if len(a) > 2 else 7)
        else:
            # <op> <input> <output> [args...]
            res = OPS[op](a[0], a[1], *a[2:])
        res["ok"] = True
        print(json.dumps(res))
    except Exception as e:
        print(json.dumps({"ok": False, "error": str(e)}))
        sys.exit(1)


if __name__ == "__main__":
    main()