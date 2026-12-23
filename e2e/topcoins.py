"""Danh sách top coin: mở, chọn, đóng, lỗi mạng rồi tự tải lại, và hiển thị trên điện thoại."""
import asyncio, sys
from playwright.async_api import async_playwright

OUT = sys.argv[1]
URL = sys.argv[2] if len(sys.argv) > 2 else "http://localhost:5199/"


async def visit(browser, width, height):
    page = await browser.new_page(viewport={"width": width, "height": height})
    page.set_default_timeout(10000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    await page.goto(URL)
    await page.locator("aside h1").wait_for(timeout=20000)
    return page, page.get_by_role("button", name="Top coin"), page.get_by_role("region", name="Danh sách top coin"), errors


async def pick(browser, name, width, height):
    page, button, panel, errors = await visit(browser, width, height)
    await button.click()
    rows = panel.locator("li button")
    await rows.first.wait_for(timeout=15000)
    assert await rows.count() == 50, await rows.count()
    names = [(await rows.nth(i).locator("span.block").first.inner_text()) for i in range(50)]
    assert {"BTC", "ETH"} <= set(names) and not {"USDC", "NVDAB", "U", "EUR"} & set(names), names
    box = await panel.bounding_box()
    assert box["x"] >= 0 and box["x"] + box["width"] <= width, box
    assert not await page.evaluate("document.documentElement.scrollWidth > innerWidth")
    await page.screenshot(path=f"{OUT}/topcoins-{name}.png")

    await page.keyboard.press("Escape")
    assert not await panel.is_visible()
    await button.click()
    assert box["y"] + box["height"] < height - 5, "phải còn chỗ trống bên dưới để bấm đóng"
    await page.mouse.click(width / 2, height - 5)
    assert not await panel.is_visible(), "bấm ra ngoài phải đóng danh sách"

    index = next(i for i, n in enumerate(names) if n not in ("BTC", "ETH", "SOL", "BNB"))
    await button.click()
    await rows.nth(index).click()
    await page.locator("aside h1").filter(has_text=names[index] + "USDT").wait_for(timeout=20000)
    await page.get_by_role("status").filter(has_text="Trực tiếp").wait_for(timeout=20000)
    assert not await panel.is_visible() and not errors, errors
    print(name, "OK:", " ".join(names))


async def recover(browser):
    page, button, panel, errors = await visit(browser, 1440, 860)
    await page.route("**/ticker/24hr**", lambda route: route.abort())
    await button.click()
    await panel.get_by_role("alert").wait_for(timeout=10000)
    await page.unroute("**/ticker/24hr**")
    await panel.locator("li").first.wait_for(timeout=20000)
    assert not await panel.get_by_role("alert").is_visible() and not errors, errors
    print("recover OK")


async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        await asyncio.gather(
            pick(browser, "desktop", 1440, 860),
            pick(browser, "tablet", 800, 1000),
            pick(browser, "phone", 360, 740),
            recover(browser),
        )
        await browser.close()


asyncio.run(main())
