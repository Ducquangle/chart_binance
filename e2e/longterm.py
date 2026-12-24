"""Chế độ Spot dài hạn: BTC, coin mới, lỗi mạng khi tải lịch sử tuần, đổi qua lại chế độ, điện thoại."""
import asyncio, sys
from playwright.async_api import async_playwright

OUT = sys.argv[1]
URL = sys.argv[2] if len(sys.argv) > 2 else "http://localhost:5199/"


async def visit(browser, width=1440, height=860):
    page = await browser.new_page(viewport={"width": width, "height": height})
    page.set_default_timeout(15000)
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    await page.goto(URL)
    await page.locator("aside h1").wait_for()
    return page


async def go_long(page):
    await page.get_by_role("button", name="Spot dài hạn").click()


async def panel(page):
    return (await page.locator("aside").inner_text()).replace("\n", " | ")


async def bitcoin(browser):
    page = await visit(browser)
    await go_long(page)
    await page.get_by_text("Mua rồi giữ nguyên").wait_for()
    text = await panel(page)
    assert "BTCUSDT 1 tuần" in text and "chưa đủ dữ liệu" not in text, text
    assert "Chờ bán" not in text and "Nghiêng về" not in text, text
    assert "Dự đoán dài hạn: giá sau 24 tuần" in text and "không chính xác hơn" in text, text
    assert "BTC và ETH từng mất" in text, text
    names = await page.get_by_role("group", name="Khung thời gian").inner_text()
    assert names.split() == "1d 1 tuần 1 tháng".split(), names
    await page.wait_for_timeout(800)
    await page.screenshot(path=f"{OUT}/long-btc.png")
    for label in ("1d", "1 tháng"):
        await page.get_by_role("button", name=label, exact=True).click()
        await page.get_by_text("Mua rồi giữ nguyên").wait_for()
        await page.wait_for_timeout(800)
        await page.screenshot(path=f"{OUT}/long-btc-{label[-1]}.png")
    await page.get_by_role("button", name="Ngắn hạn").click()
    await page.locator("aside h1").filter(has_text="1h").wait_for()
    await page.get_by_text("Gợi ý giá vào lệnh").wait_for()
    assert not page.errors, page.errors
    print("bitcoin OK:", text[:1500])


async def altcoins(browser):
    page = await visit(browser)
    await go_long(page)
    for symbol in ("SOLUSDT", "HYPEUSDT", "PEPEUSDT"):
        await page.get_by_label("Nhập cặp coin").fill(symbol)
        await page.keyboard.press("Enter")
        await page.locator("aside h1").filter(has_text=symbol).wait_for()
        await page.get_by_text("Phần lớn coin ngoài BTC và ETH").wait_for()
        await page.wait_for_timeout(500)
        await page.screenshot(path=f"{OUT}/long-{symbol}.png")
        print(symbol, (await panel(page))[:900])
    assert not page.errors, page.errors


async def retry(browser):
    page = await visit(browser)
    pattern = "**/klines?*limit=1000*"
    await page.route(pattern, lambda route: route.abort())
    await go_long(page)
    await page.get_by_text("Đang tải toàn bộ lịch sử").wait_for()
    await page.wait_for_timeout(1500)
    await page.unroute(pattern)
    await page.get_by_text("Mua rồi giữ nguyên").wait_for(timeout=25000)
    assert not page.errors, page.errors
    print("retry OK")


async def phone(browser):
    page = await visit(browser, 360, 740)
    await go_long(page)
    await page.get_by_text("Mua rồi giữ nguyên").wait_for()
    assert not await page.evaluate("document.documentElement.scrollWidth > innerWidth")
    await page.wait_for_timeout(800)
    await page.screenshot(path=f"{OUT}/long-phone.png", full_page=True)
    await page.get_by_role("button", name="Ngắn hạn").click()
    await page.get_by_text("Gợi ý giá vào lệnh").wait_for()
    await page.wait_for_timeout(800)
    await page.screenshot(path=f"{OUT}/short-phone.png")
    assert not page.errors, page.errors
    print("phone OK")


async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        await asyncio.gather(bitcoin(browser), altcoins(browser), retry(browser), phone(browser))
        await browser.close()


asyncio.run(main())
