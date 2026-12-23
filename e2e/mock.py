"""Dữ liệu giả lập: kịch bản sideway, cập nhật nến, sang nến mới, hụt nến."""
import asyncio, json, sys, time
from playwright.async_api import async_playwright

OUT = sys.argv[1]
H = 3600
T0 = int(time.time()) // H * H


def series(shift=0):
    closes, leg = [], 0
    while len(closes) < 300:
        a, b = (110, 120) if leg == 0 else ((120, 100) if leg % 2 else (100, 120))
        closes += [a + (b - a) * i / 8 for i in range(8)]
        leg += 1
    return [
        [(T0 + (i - 299 + shift) * H) * 1000] + [f"{x:.2f}" for x in (c - 0.3, c + 0.5, c - 0.5, c)] + ["100", 0]
        for i, c in enumerate(closes[:300])
    ]


def msg(t, close, closed):
    k = dict(t=t * 1000, o="109", h="112", l="107", c=str(close), v="50", x=closed)
    return json.dumps({"e": "kline", "k": k})


async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        page = await browser.new_page(viewport={"width": 1440, "height": 860})
        errors, sockets, state = [], [], {"rest": 0, "shift": 0}
        page.on("pageerror", lambda e: errors.append(str(e)))

        async def rest(route):
            state["rest"] += 1
            await route.fulfill(json=series(state["shift"]), headers={"access-control-allow-origin": "*"})

        await page.route("**/api/v3/klines**", rest)
        await page.route_web_socket("**/*kline*", lambda ws: sockets.append(ws))
        await page.goto("http://localhost:5199/")
        await page.get_by_role("status").filter(has_text="Trực tiếp").wait_for(timeout=15000)
        await asyncio.sleep(0.5)

        async def send(raw):
            sockets[-1].send(raw)
            await asyncio.sleep(0.5)
            return await page.locator("aside p").first.inner_text()

        trend = await page.locator("aside section").nth(1).inner_text()
        assert "Sideway" in trend, trend
        plan = await page.locator("aside section").nth(3).inner_text()
        assert "Chờ mua ở hỗ trợ" in plan and "Chờ bán ở kháng cự" in plan, plan
        await page.screenshot(path=OUT + "/sideways.png")
        before = state["rest"]
        assert await send(msg(T0, 109.11, False)) == "109.11"
        assert await send(msg(T0, 109.22, True)) == "109.22"
        assert await send(msg(T0 + H, 109.33, False)) == "109.33"
        assert await send("garbage") == "109.33"
        assert await send(msg(T0 - 5 * H, 1, True)) == "109.33"
        assert state["rest"] == before, "không được gọi lại REST khi không hụt nến"
        state["shift"] = 3
        await send(msg(T0 + 3 * H, 109.44, False))
        assert state["rest"] == before + 1, "hụt nến phải tải lại lịch sử"
        assert await send(msg(T0 + 3 * H, 109.55, False)) == "109.55"
        assert not errors, errors
        print("mock OK")
        await browser.close()


asyncio.run(main())
