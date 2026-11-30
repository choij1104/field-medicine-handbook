import sys
from playwright.sync_api import sync_playwright
url="http://localhost:8765/index.html"
def run(p, w, h, scale, out):
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":w,"height":h},device_scale_factor=scale,color_scheme="light")
    pg=ctx.new_page(); pg.goto(url); pg.wait_for_timeout(300)
    if pg.locator("#ok").count(): pg.click("#ok")
    pg.wait_for_timeout(200); pg.screenshot(path=f"{out}/01-home.png")
    def card(term):
        pg.click("nav.tabs [data-tab=book]"); pg.fill("#q", term); pg.wait_for_timeout(200)
        pg.locator("#results [data-card]", has_text=term).first.click(); pg.wait_for_timeout(200)
    card("Tourniquet (arm"); pg.screenshot(path=f"{out}/02-tourniquet.png")
    card("Carbon monoxide (CO)"); pg.screenshot(path=f"{out}/03-carbon-monoxide.png")
    card("Tourniquet (arm"); pg.click("[data-logcard]")
    pg.click("#addp"); pg.fill("#askin","Dad"); pg.click("#askok")
    pg.select_option("#ev","tq"); pg.click("#addev")
    pg.select_option("#ev","vitals"); pg.fill("#pulse","112"); pg.fill("#resp","22"); pg.select_option("#avpu","Alert"); pg.click("#addev")
    pg.wait_for_timeout(3500)
    if w<600: pg.mouse.wheel(0,500); pg.wait_for_timeout(300)
    pg.screenshot(path=f"{out}/04-care-log.png")
    pg.click("nav.tabs [data-tab=kit]"); pg.wait_for_timeout(200); pg.screenshot(path=f"{out}/05-home-kit.png")
    pg.click("nav.tabs [data-tab=about]"); pg.wait_for_timeout(200)
    s=pg.locator(".src").first
    if s.count(): s.scroll_into_view_if_needed()
    pg.screenshot(path=f"{out}/06-sources.png")
    b.close()
with sync_playwright() as p:
    run(p,402,874,3,"store/shots-63")
    run(p,1032,1376,2,"store/shots-ipad13")
