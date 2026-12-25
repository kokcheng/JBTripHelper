#!/usr/bin/env python3
"""
End-to-end mobile verification & screenshot capture for JB Trip Helper under GitHub Pages subpath (/JBTripHelper/).

Verifies:
1. Subpath loading (/JBTripHelper/) with zero console/page errors
2. Manifest start_url, scope, maskable icon, and all icon HTTP 200s
3. Static snapshot JSON loading (/JBTripHelper/data/snapshot.json) + 12h evening weather rollover
4. Service worker registration & activation under /JBTripHelper/ + Install guidance panel
5. Evening past-plan state ("That plan has passed" + next reachable KTM / Plan for tomorrow)
6. Mobile layout containment (zero horizontal overflow & zero input clipping beyond card edges)
   at 360px, 390px, and 430px across Today, Plan, Places, Money, and Checklist in light & dark themes
7. Share/Copy accessible toast feedback
8. True offline reload via Service Worker across all 5 views with persisted plan, expenses, and offline banner
9. GitHub Pages 404.html deep-link fallback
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

from playwright.sync_api import Page, sync_playwright

REPO_ROOT = Path(__file__).resolve().parents[2]
DIST_DIR = REPO_ROOT / "dist"
BASE_PREFIX = os.environ.get("TEST_BASE_PREFIX", "/JBTripHelper")
SCREENSHOT_DIR = os.environ.get("SCREENSHOT_DIR")


class GitHubPagesHandler(http.server.SimpleHTTPRequestHandler):
    """Mimics GitHub Pages project-site routing under /JBTripHelper/ with 404.html fallback."""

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


def assert_no_mobile_overflow(page: Page, width: int, label: str) -> None:
    report = page.evaluate(
        """(vw) => {
            const scrollW = document.documentElement.scrollWidth;
            const clippedInputs = [];
            for (const el of document.querySelectorAll('input, select, textarea')) {
                const r = el.getBoundingClientRect();
                if (r.width === 0 || r.height === 0) continue;
                const card = el.closest('.app-card');
                if (card) {
                    const cr = card.getBoundingClientRect();
                    if (r.right > cr.right + 1.5 || r.left < cr.left - 1.5) {
                        clippedInputs.push({
                            id: el.id || el.type || el.tagName,
                            right: Math.round(r.right),
                            cardRight: Math.round(cr.right),
                        });
                    }
                }
                if (r.right > vw + 1.5) {
                    clippedInputs.push({
                        id: el.id || el.type || el.tagName,
                        right: Math.round(r.right),
                        viewportRight: vw,
                    });
                }
            }
            return { scrollW, clippedInputs };
        }""",
        width,
    )
    assert report["scrollW"] <= width + 1, (
        f"[{label} @ {width}px] Horizontal overflow: scrollWidth={report['scrollW']}px"
    )
    assert not report["clippedInputs"], (
        f"[{label} @ {width}px] Clipped inputs: {report['clippedInputs']}"
    )


def run_smoke_test() -> None:
    if not (DIST_DIR / "index.html").exists():
        print(f"ERROR: dist/index.html missing. Run `VITE_BASE_PATH={BASE_PREFIX}/ npm run build` first.")
        sys.exit(1)

    if SCREENSHOT_DIR:
        Path(SCREENSHOT_DIR).mkdir(parents=True, exist_ok=True)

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
                permissions=["clipboard-read", "clipboard-write"],
            )
            page = context.new_page()
            # Freeze browser clock to Fri 25 Dec 2026 6:31 pm SGT (10:31 UTC) to reproduce live review!
            page.clock.install(time="2026-12-25T10:31:00.000Z")
            page.on(
                "console",
                lambda msg: console_errors.append(msg.text) if msg.type == "error" else None,
            )
            page.on("pageerror", lambda err: page_errors.append(str(err)))

            # 1. Load subpath and check evening past-plan + 12h weather rollover + FX snapshot
            res = page.goto(base_url, wait_until="networkidle")
            assert res is not None and res.status == 200
            page.wait_for_selector("text=Your JB Day-Trip Brief")
            page.wait_for_selector("text=That plan has passed")
            page.wait_for_selector("text=RM3.3145")
            page.wait_for_selector("text=28°C")
            page.wait_for_selector("text=Next 12 hours (rolls into tomorrow · SGT)")
            page.wait_for_selector("text=26 Dec")
            assert_no_mobile_overflow(page, 390, "Today-evening")
            print("[PASS] Evening past-plan state & 12h weather rollover verified under /JBTripHelper/")

            # 2. Verify manifest, maskable icon, and all icon 200s
            manifest_resp = page.request.get(f"{base_url}manifest.webmanifest")
            assert manifest_resp.status == 200
            manifest = json.loads(manifest_resp.text())
            assert manifest["start_url"] == f"{BASE_PREFIX}/"
            assert manifest["scope"] == f"{BASE_PREFIX}/"
            assert any(i.get("purpose") == "maskable" for i in manifest["icons"]), "Missing maskable icon"
            for icon in manifest["icons"]:
                icon_resp = page.request.get(f"{base_url}{icon['src']}")
                assert icon_resp.status == 200, f"Icon {icon['src']} failed with {icon_resp.status}"
            print("[PASS] Manifest start_url, scope, maskable icon, and all icon URLs verified")

            # 3. Verify Service Worker registers & activates + Install guidance button works
            sw_scope = page.evaluate(
                """async () => {
                    const reg = await navigator.serviceWorker.ready;
                    return reg.scope;
                }"""
            )
            assert sw_scope.endswith(f"{BASE_PREFIX}/"), f"Unexpected SW scope: {sw_scope}"
            page.wait_for_selector("text=Offline-ready")
            page.click('button[aria-label*="Install"]')
            page.wait_for_selector("text=Offline cache active on this device.")
            page.click('button[aria-label="Close install guidance"]')
            print(f"[PASS] Service Worker active at scope {sw_scope} + Install guidance panel verified")

            # 4. Verify multi-width (360px, 390px, 430px) in dark and light themes across all 5 views
            views = [
                ("today", "Your JB Day-Trip Brief"),
                ("plan", "Departure & Day Itinerary Planner"),
                ("places", "Curated JB Places"),
                ("money", "Money, Budget & Expense Tracker"),
                ("checklist", "Pre-Trip & Return Checklist"),
            ]

            for theme_label, btn_label in [("dark", "Dark theme"), ("light", "Light theme")]:
                page.click(f'button[aria-label="{btn_label}"]')
                for width in (360, 390, 430):
                    page.set_viewport_size({"width": width, "height": 844})
                    for tab_id, heading in views:
                        page.click(f'nav[aria-label="Mobile navigation"] a[href="#/{tab_id}"]')
                        page.wait_for_selector(f"text={heading}")
                        assert_no_mobile_overflow(page, width, f"{tab_id}-{theme_label}")
                        if SCREENSHOT_DIR and width == 390:
                            page.evaluate("window.scrollTo(0, 0)")
                            page.screenshot(
                                path=str(Path(SCREENSHOT_DIR) / f"{tab_id}-{theme_label}-390.png"),
                                full_page=False,
                            )
                            if theme_label == "dark" and tab_id == "today":
                                page.locator("text=Johor Bahru Weather").scroll_into_view_if_needed()
                                page.screenshot(
                                    path=str(Path(SCREENSHOT_DIR) / "today-weather-dark-390.png"),
                                    full_page=False,
                                )
                            if theme_label == "dark" and tab_id == "plan":
                                page.locator("text=Hiap Joo Bakery").first.scroll_into_view_if_needed()
                                page.screenshot(
                                    path=str(Path(SCREENSHOT_DIR) / "plan-itinerary-dark-390.png"),
                                    full_page=False,
                                )
            print("[PASS] Zero overflow & zero clipped inputs at 360px/390px/430px in dark & light themes across all 5 views")

            # Reset to 390px dark for interactive & offline tests
            page.set_viewport_size({"width": 390, "height": 844})
            page.click('button[aria-label="Dark theme"]')

            # 5. Test Share/Copy toast + add stop + Money expense + mode-aware & 2027 MDAC checklist
            page.click('nav[aria-label="Mobile navigation"] a[href="#/plan"]')
            page.click('button:has-text("Share / Copy")')
            page.wait_for_selector("text=Plan copied")
            print("[PASS] Share / Copy accessible toast ('Plan copied') verified")

            page.click('nav[aria-label="Mobile navigation"] a[href="#/places"]')
            page.click('button:has-text("Eco Botanic")')
            page.wait_for_selector("text=Seven Oaks Bakery Cafe")
            page.wait_for_selector("text=3 places")
            page.click('article:has-text("Seven Oaks Bakery Cafe") button:has-text("Add to plan")')

            page.click('nav[aria-label="Mobile navigation"] a[href="#/money"]')
            page.fill("#exp-amount", "42.50")
            page.fill("#exp-note", "Kopi and toast")
            page.click('button:has-text("Add expense")')
            page.wait_for_selector("text=Kopi and toast")

            page.click('nav[aria-label="Mobile navigation"] a[href="#/today"]')
            page.fill("#today-trip-date", "2027-01-05")
            page.click('nav[aria-label="Mobile navigation"] a[href="#/checklist"]')
            page.wait_for_selector("text=Submit MDAC within 3 days before arrival")
            assert page.locator("text=Fill fuel tank to at least 3/4 full").count() == 0
            page.click('nav[aria-label="Mobile navigation"] a[href="#/today"]')
            page.click('button:has-text("Car")')
            page.click('nav[aria-label="Mobile navigation"] a[href="#/checklist"]')
            page.wait_for_selector("text=Fill fuel tank to at least 3/4 full")
            print("[PASS] Mode-aware & 2027-01-01 MDAC checklist, Places, and Money flows verified")

            # 6. True offline reload across ALL 5 views
            page.reload(wait_until="networkidle")
            context.set_offline(True)
            page.reload(wait_until="domcontentloaded")
            page.wait_for_selector("text=Offline — showing plan and data last updated")
            if SCREENSHOT_DIR:
                page.evaluate("window.scrollTo(0, 0)")
                page.screenshot(
                    path=str(Path(SCREENSHOT_DIR) / "offline-banner-dark-390.png"),
                    full_page=False,
                )
            for tab_id, heading in views:
                page.click(f'nav[aria-label="Mobile navigation"] a[href="#/{tab_id}"]')
                page.wait_for_selector(f"text={heading}")
            page.click('nav[aria-label="Mobile navigation"] a[href="#/money"]')
            page.wait_for_selector("text=Kopi and toast")
            page.click('nav[aria-label="Mobile navigation"] a[href="#/plan"]')
            page.wait_for_selector("text=Seven Oaks Bakery Cafe")
            print("[PASS] Offline reload works via Service Worker across all 5 views with persisted data")

            # 7. Deep-link / 404.html fallback
            context.set_offline(False)
            deep_resp = page.goto(f"{base_url}deep/nonexistent-route", wait_until="networkidle")
            assert deep_resp is not None and deep_resp.status in (200, 404)
            page.wait_for_selector("text=Your JB Day-Trip Brief")
            raw_404 = page.request.get(f"{base_url}deep/nonexistent-route")
            assert raw_404.status == 404
            assert "JB Trip Helper" in raw_404.text()
            print("[PASS] GitHub Pages 404.html fallback & deep-link boot verified")

            assert not page_errors, f"Uncaught page errors: {page_errors}"
            unexpected_console = [e for e in console_errors if "ERR_INTERNET_DISCONNECTED" not in e]
            assert not unexpected_console, f"Unexpected console errors: {unexpected_console}"

            browser.close()
    finally:
        httpd.shutdown()

    print("ALL MOBILE SUBPATH, LAYOUT, AND OFFLINE VERIFICATION CHECKS PASSED.")


if __name__ == "__main__":
    run_smoke_test()
