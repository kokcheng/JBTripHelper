#!/usr/bin/env python3
"""
End-to-end mobile smoke test for JB Trip Helper built under a simulated GitHub Pages subpath (/jb-trip-helper/).

Verifies:
1. Subpath loading (/jb-trip-helper/) with zero console/page errors
2. Web App Manifest start_url, scope, and icon HTTP 200s
3. Static snapshot JSON loading (/jb-trip-helper/data/snapshot.json)
4. Service worker registration & activation under /jb-trip-helper/
5. Interactive flows: Today -> Checklist (mode-aware + MDAC 2027-01-01) -> Places -> Plan -> Money
6. True offline reload via Service Worker with persisted localStorage state & offline badge
7. GitHub Pages 404.html deep-link fallback (/jb-trip-helper/some/deep/route)
"""

from __future__ import annotations

import functools
import http.server
import json
import os
import socketserver
import sys
import threading
import urllib.parse
from pathlib import Path

from playwright.sync_api import sync_playwright

REPO_ROOT = Path(__file__).resolve().parents[2]
DIST_DIR = REPO_ROOT / "dist"
BASE_PREFIX = "/jb-trip-helper"


class GitHubPagesHandler(http.server.SimpleHTTPRequestHandler):
    """Mimics GitHub Pages project-site routing under /jb-trip-helper/ with 404.html fallback."""

    def translate_path(self, path: str) -> str:
        parsed = urllib.parse.urlsplit(path).path
        if parsed == BASE_PREFIX or parsed == f"{BASE_PREFIX}/":
            rel = "index.html"
        elif parsed.startswith(f"{BASE_PREFIX}/"):
            rel = parsed[len(BASE_PREFIX) + 1 :]
        else:
            return str(DIST_DIR / "__not_in_base__")
        return str((DIST_DIR / rel).resolve())

    def do_GET(self) -> None:  # noqa: N802
        parsed = urllib.parse.urlsplit(self.path).path
        target = Path(self.translate_path(self.path))
        if parsed.startswith(BASE_PREFIX) and (not target.exists() or target.is_dir()):
            fallback = DIST_DIR / "404.html"
            if fallback.exists():
                content = fallback.read_bytes()
                self.send_response(404)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(content)))
                self.end_headers()
                self.wfile.write(content)
                return
        super().do_GET()

    def log_message(self, format: str, *args: object) -> None:  # noqa: A002
        pass


def start_server() -> tuple[socketserver.TCPServer, int]:
    handler = functools.partial(GitHubPagesHandler, directory=str(DIST_DIR))
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    return httpd, port


def run_smoke_test() -> None:
    if not (DIST_DIR / "index.html").exists():
        print("ERROR: dist/index.html missing. Run `VITE_BASE_PATH=/jb-trip-helper/ npm run build` first.")
        sys.exit(1)

    httpd, port = start_server()
    base_url = f"http://127.0.0.1:{port}{BASE_PREFIX}/"
    console_errors: list[str] = []
    page_errors: list[str] = []

    try:
        with sync_playwright() as p:
            launch_kwargs: dict[str, object] = {"headless": True}
            if os.path.exists("/usr/bin/google-chrome"):
                launch_kwargs["executable_path"] = "/usr/bin/google-chrome"
            browser = p.chromium.launch(**launch_kwargs)
            context = browser.new_context(
                viewport={"width": 390, "height": 844},
                is_mobile=True,
                has_touch=True,
                service_workers="allow",
            )
            page = context.new_page()
            page.on(
                "console",
                lambda msg: console_errors.append(msg.text) if msg.type == "error" else None,
            )
            page.on("pageerror", lambda err: page_errors.append(str(err)))

            # 1. Load subpath and check snapshot + UI
            res = page.goto(base_url, wait_until="networkidle")
            assert res is not None and res.status == 200, f"Expected 200, got {res.status if res else None}"
            page.wait_for_selector("text=Your JB Day-Trip Brief")
            page.wait_for_selector("text=RM3.3145")
            page.wait_for_selector("text=29°C")
            scroll_w = page.evaluate("() => document.documentElement.scrollWidth")
            assert scroll_w <= 390, f"Mobile horizontal overflow detected: scrollWidth={scroll_w}px"
            print("[PASS] Subpath /jb-trip-helper/ loaded cleanly at 390px with weather & FX snapshot data")

            # 2. Verify manifest and icons under subpath
            manifest_resp = page.request.get(f"{base_url}manifest.webmanifest")
            assert manifest_resp.status == 200, "manifest.webmanifest not 200"
            manifest = json.loads(manifest_resp.text())
            assert manifest["start_url"] == f"{BASE_PREFIX}/", f"Bad start_url: {manifest['start_url']}"
            assert manifest["scope"] == f"{BASE_PREFIX}/", f"Bad scope: {manifest['scope']}"
            for icon in manifest["icons"]:
                icon_resp = page.request.get(f"{base_url}{icon['src']}")
                assert icon_resp.status == 200, f"Icon {icon['src']} failed with {icon_resp.status}"
            print("[PASS] Manifest start_url, scope, and all icons verified under /jb-trip-helper/")

            # 3. Verify Service Worker registers & activates under subpath scope
            sw_scope = page.evaluate(
                """async () => {
                    const reg = await navigator.serviceWorker.ready;
                    return reg.scope;
                }"""
            )
            assert sw_scope.endswith(f"{BASE_PREFIX}/"), f"Unexpected SW scope: {sw_scope}"
            print(f"[PASS] Service Worker active at scope {sw_scope}")

            # 4. Mode-aware + MDAC date-aware Checklist check
            page.fill("#today-trip-date", "2027-01-05")
            # Default is train -> go to Checklist via mobile bottom nav
            page.click('nav[aria-label="Mobile navigation"] a[href="#/checklist"]')
            page.wait_for_selector("text=Submit MDAC within 3 days before arrival")
            assert page.locator("text=Fill fuel tank to at least 3/4 full").count() == 0, (
                "Driving items must be hidden for train mode"
            )
            # Switch to Car mode on Today tab and re-check Checklist
            page.click('nav[aria-label="Mobile navigation"] a[href="#/today"]')
            page.click('button:has-text("Car")')
            page.click('nav[aria-label="Mobile navigation"] a[href="#/checklist"]')
            page.wait_for_selector("text=Fill fuel tank to at least 3/4 full")
            page.wait_for_selector("text=Confirm active JPJ VEP-RFID tag")
            print("[PASS] Checklist adapts to Train vs Car mode and 2027-01-01 MDAC rule")

            # 5. Places -> Add to plan & Money -> Add expense
            page.click('nav[aria-label="Mobile navigation"] a[href="#/places"]')
            page.wait_for_selector("text=Curated JB Places")
            page.click('button:has-text("Eco Botanic")')
            page.wait_for_selector("text=Seven Oaks Bakery Cafe")
            page.click('article:has-text("Seven Oaks Bakery Cafe") button:has-text("Add to plan")')

            page.click('nav[aria-label="Mobile navigation"] a[href="#/money"]')
            page.fill("#exp-amount", "42.50")
            page.fill("#exp-note", "Kopi and toast")
            page.click('button:has-text("Add expense")')
            page.wait_for_selector("text=Kopi and toast")
            print("[PASS] Places filter/add and Money expense logging verified")

            # 6. True offline reload test
            # Ensure SW controls the current client before going offline
            page.reload(wait_until="networkidle")
            context.set_offline(True)
            page.reload(wait_until="domcontentloaded")
            page.wait_for_selector("text=Offline — showing your saved plan")
            page.wait_for_selector("text=Kopi and toast")
            page.click('nav[aria-label="Mobile navigation"] a[href="#/plan"]')
            page.wait_for_selector("text=Seven Oaks Bakery Cafe")
            print("[PASS] Offline reload works via Service Worker with persisted plan, expenses, and offline banner")

            # 7. Deep-link / 404.html fallback test
            context.set_offline(False)
            deep_resp = page.goto(f"{base_url}deep/nonexistent-route", wait_until="networkidle")
            # Note: SW navigateFallback serves cached index.html (200) once active,
            # while a fresh client without SW gets 404.html (verified via raw HTTP request below).
            assert deep_resp is not None and deep_resp.status in (200, 404)
            page.wait_for_selector("text=Your JB Day-Trip Brief")

            raw_404 = page.request.get(f"{base_url}deep/nonexistent-route")
            assert raw_404.status == 404, f"Expected raw 404 status from server, got {raw_404.status}"
            assert "JB Trip Helper" in raw_404.text(), "404.html fallback missing app shell"
            print("[PASS] GitHub Pages 404.html fallback & deep-link boot verified")

            assert not page_errors, f"Uncaught page errors: {page_errors}"
            # Ignore expected offline fetch failure logs if any; fail on unexpected runtime errors
            unexpected_console = [e for e in console_errors if "ERR_INTERNET_DISCONNECTED" not in e]
            assert not unexpected_console, f"Unexpected console errors: {unexpected_console}"

            browser.close()
    finally:
        httpd.shutdown()

    print("ALL MOBILE SUBPATH & OFFLINE SMOKE TESTS PASSED.")


if __name__ == "__main__":
    run_smoke_test()
