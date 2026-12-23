"""Lịch sử dài lỗi lần đầu thì phải tự tải lại và hiện kết quả."""
import asyncio
from playwright.async_api import async_playwright


async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        page = await browser.new_page()
        await page.clock.install()
        blocked = {"on": True, "hits": 0}

        async def handle(route):
            if blocked["on"]:
                blocked["hits"] += 1
                await route.abort()
            else:
                await route.continue_()

        await page.route("**/klines?*limit=1000*", handle)
        await page.goto("http://localhost:5199/")
        loading = page.get_by_text("Đang đo trên dữ liệu quá khứ")
        await loading.wait_for(timeout=15000)
        for _ in range(50):
            if blocked["hits"] >= 3:
                break
            await asyncio.sleep(0.2)
        await asyncio.sleep(0.5)
        assert blocked["hits"] == 3 and await loading.is_visible(), blocked
        blocked["on"] = False
        await page.clock.fast_forward(61_000)
        await page.get_by_text("Giá nằm trong nón 80%").wait_for(timeout=15000)
        print("retry OK")
        await browser.close()


asyncio.run(main())
