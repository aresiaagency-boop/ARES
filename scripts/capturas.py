#!/usr/bin/env python3
"""QA visual de A.R.E.S.: captura el portal y cada sección de la consola en escritorio, tablet y móvil.

Uso:  python3 scripts/capturas.py http://localhost:3000
Necesita la app arrancada, OWNER_EMAILS / OWNER_PASSWORD en el entorno y Playwright para Python
(pip install playwright) con Chrome instalado. Las capturas van a capturas/ (ignorada por Git).
El trabajo visual se verifica con evidencia visual: ver → comparar → detectar → corregir.
"""
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000").rstrip("/")
EMAIL = os.environ.get("OWNER_EMAILS", "").split(",")[0].strip()
CLAVE = os.environ.get("OWNER_PASSWORD", "")
SALIDA = Path("capturas")
SALIDA.mkdir(exist_ok=True)
SECCIONES = ["", "ares", "hermes", "crm", "presupuestos", "facturas", "hacienda", "estudio-viral", "cobros", "conexiones"]
TAMANOS = {"escritorio": (1440, 900), "tablet": (834, 1112), "movil": (390, 844)}
BARRIDO = (360, 601, 700, 901, 1024, 1180, 1280)
errores = []

with sync_playwright() as p:
    nav = p.chromium.launch(channel="chrome", args=["--no-sandbox"])
    for nombre, (ancho, alto) in TAMANOS.items():
        ctx = nav.new_context(viewport={"width": ancho, "height": alto}, device_scale_factor=1)
        pag = ctx.new_page()
        pag.on("pageerror", lambda e, n=nombre: errores.append(f"[{n}] JS: {e}"))
        pag.on("console", lambda m, n=nombre: errores.append(f"[{n}] consola: {m.text}") if m.type == "error" and "fonts.g" not in m.text else None)

        pag.goto(f"{BASE}/", wait_until="networkidle")
        pag.wait_for_timeout(1500)
        pag.screenshot(path=SALIDA / f"portal-{nombre}.png")
        for producto in ("burofast", "agora", "r4"):
            pag.locator(f"#{producto}").scroll_into_view_if_needed()
            pag.wait_for_timeout(500)
            pag.locator(f"#{producto}").screenshot(path=SALIDA / f"portal-{producto}-{nombre}.png")
        ancho_doc = pag.evaluate("document.documentElement.scrollWidth")
        if ancho_doc > ancho + 1: errores.append(f"[{nombre}] el portal se desborda: {ancho_doc}px en {ancho}px")
        pag.locator("#contacto").scroll_into_view_if_needed()
        pag.wait_for_timeout(600)
        pag.screenshot(path=SALIDA / f"portal-contacto-{nombre}.png")
        pag.click(".ar-chat-boton")
        pag.fill("#ar-chat-input", "¿Cuánto cuesta HEFESTO?")
        pag.press("#ar-chat-input", "Enter")
        pag.wait_for_selector(".ar-chat__hilo .ar-msj--agente >> nth=1", timeout=15000)
        pag.wait_for_timeout(700)
        pag.screenshot(path=SALIDA / f"portal-chat-{nombre}.png")

        pag.goto(f"{BASE}/login", wait_until="networkidle")
        pag.fill("input[name=email]", EMAIL)
        pag.fill("input[name=password]", CLAVE)
        pag.click("button[type=submit]")
        pag.wait_for_url(f"{BASE}/consola", timeout=15000)
        for s in SECCIONES:
            pag.goto(f"{BASE}/consola/{s}".rstrip("/"), wait_until="networkidle")
            pag.wait_for_timeout(500)
            pag.screenshot(path=SALIDA / f"consola-{s or 'mission-control'}-{nombre}.png", full_page=True)
            ancho_doc = pag.evaluate("document.documentElement.scrollWidth")
            if ancho_doc > ancho + 1: errores.append(f"[{nombre}] /consola/{s} se desborda: {ancho_doc}px en {ancho}px")
            if nombre == "escritorio":
                # Los tres tamaños no cubren los anchos intermedios (iPad en horizontal, portátil pequeño): se miden sin capturar.
                for w in BARRIDO:
                    pag.set_viewport_size({"width": w, "height": alto})
                    pag.wait_for_timeout(150)
                    ancho_doc = pag.evaluate("document.documentElement.scrollWidth")
                    if ancho_doc > w + 1: errores.append(f"[{w}px] /consola/{s} se desborda: {ancho_doc}px en {w}px")
                pag.set_viewport_size({"width": ancho, "height": alto})
        ctx.close()
    nav.close()

print(f"Capturas en {SALIDA}/")
if errores:
    print("Errores detectados:")
    for e in errores:
        print("  ", e)
    sys.exit(1)
