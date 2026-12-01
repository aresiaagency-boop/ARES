#!/usr/bin/env python3
"""Emblema de A.R.E.S. en oro puro brillante → favicon, iconos y logos de toda la plataforma.

Fuente: marca/ares-emblema-1024.png (el emblema original, en gris). No se dibuja un logo nuevo:
se aplica un mapa de degradado de oro sobre la luminancia, con una curva en S para el brillo metálico.
Salidas (no se editan a mano; regenerar con `npm run marca`):
  marca/ares-oro-1024.webp            maestro en oro
  marca/cabecera-112.webp             logo del portal (incrustado en public/portal.html y docs/bloque-ghl.html)
  marca/favicon-192.webp              favicon grande del bloque de GoHighLevel
  public/favicon.ico · favicon.png    favicon 16/32/48
  public/icon-192.png · icon-512.png  iconos de la app
  public/apple-touch-icon.png         iOS (sobre fondo tinta: iOS no admite transparencia)
  public/ares-oro.webp                logo de la consola, el acceso y los documentos
Necesita Pillow y numpy (pip install pillow numpy).
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

RAIZ = Path(__file__).resolve().parent.parent
FUENTE = RAIZ / "marca" / "ares-emblema-1024.png"
# Paleta del oro: de la sombra bruñida al reflejo casi blanco.
ORO = [(0.00, (22, 12, 0)), (0.22, (78, 48, 6)), (0.45, (150, 104, 24)), (0.62, (208, 160, 58)),
       (0.78, (240, 204, 110)), (0.90, (252, 232, 160)), (1.00, (255, 250, 226))]

def dorar(origen: Image.Image) -> Image.Image:
    la = origen.convert("LA")
    l = np.asarray(la.getchannel("L"), dtype=np.float32) / 255
    l = np.clip((l - 0.08) / 0.86, 0, 1)
    l = l * l * (3 - 2 * l) * 0.55 + l * 0.45  # curva en S: más brillo en los relieves
    xs = np.array([p for p, _ in ORO]); cs = np.array([c for _, c in ORO], dtype=np.float32)
    rgba = np.zeros(l.shape + (4,), dtype=np.uint8)
    for i in range(3):
        rgba[..., i] = np.interp(l, xs, cs[:, i]).astype(np.uint8)
    rgba[..., 3] = np.asarray(la.getchannel("A"))
    return Image.fromarray(rgba, "RGBA")

def main() -> None:
    oro = dorar(Image.open(FUENTE))
    def a(n: int) -> Image.Image:
        r = oro.resize((n, n), Image.LANCZOS)
        return r.filter(ImageFilter.UnsharpMask(radius=0.6, percent=60, threshold=2)) if n <= 64 else r
    oro.save(RAIZ / "marca" / "ares-oro-1024.webp", "WEBP", quality=94, method=6)
    a(112).save(RAIZ / "marca" / "cabecera-112.webp", "WEBP", quality=90, method=6)
    a(192).save(RAIZ / "marca" / "favicon-192.webp", "WEBP", quality=88, method=6)
    pub = RAIZ / "public"
    a(48).save(pub / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    a(32).save(pub / "favicon.png", optimize=True)
    a(192).save(pub / "icon-192.png", optimize=True)
    a(512).quantize(colors=256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(pub / "icon-512.png", optimize=True)
    a(256).save(pub / "ares-oro.webp", "WEBP", quality=90, method=6)
    fondo = Image.new("RGBA", (180, 180), (2, 8, 5, 255))
    fondo.alpha_composite(oro.resize((150, 150), Image.LANCZOS), (15, 15))
    fondo.convert("RGB").save(pub / "apple-touch-icon.png", optimize=True)
    print("Emblema en oro generado en marca/ y public/.")

if __name__ == "__main__":
    main()
