import asyncio, sys, time
from playwright.async_api import async_playwright
OUT=sys.argv[1]; URL='http://localhost:5199/'
async def scenario(b,name,fn,**ctx):
    c=await b.new_context(viewport=ctx.pop('viewport',{'width':1440,'height':860}),timezone_id='Asia/Ho_Chi_Minh',**ctx)
    p=await c.new_page(); errs=[]
    p.on('pageerror',lambda e:errs.append('PAGEERROR '+str(e)))
    p.on('console',lambda m:errs.append(m.type+': '+m.text[:160]) if m.type in('error','warning') else None)
    try: r=await fn(c,p)
    except Exception as e: r='FAIL '+repr(e)[:400]
    await p.screenshot(path=f'{OUT}/{name}.png'); await c.close()
    print(f'== {name}: {r}\n   console: {errs[:5]} ({len(errs)})',flush=True)
status=lambda p:p.get_by_role('status').inner_text()
price=lambda p:p.locator('aside p').first.inner_text()
async def live(p,t=25000): await p.get_by_role('status').filter(has_text='Trực tiếp').wait_for(timeout=t)
async def normal(c,p):
    await p.goto(URL); await live(p); a=await price(p); seen={a}
    for _ in range(16):
        await asyncio.sleep(1); seen.add(await price(p))
    return dict(prices=len(seen),side=(await p.locator('aside').inner_text()).replace('\n',' | '))
async def switch(c,p):
    await p.goto(URL); await live(p); out=[]
    for s in ['ETH','SOL','BNB']:
        await p.get_by_role('button',name=s+'/USDT').click(); await live(p); out.append((await p.locator('h1').inner_text(),await price(p)))
    for i in ['15m','4h','1d','1 tuần','1 tháng']:
        await p.get_by_role('button',name=i,exact=True).click(); await live(p); out.append(await p.locator('h1').inner_text())
    await p.get_by_role('button',name='1d',exact=True).click()
    await p.get_by_label('Nhập cặp coin').fill('pepe/usdt'); await p.keyboard.press('Enter'); await live(p)
    out.append((await p.locator('h1').inner_text(),await price(p)))
    await p.locator('select').select_option('10'); await p.mouse.move(500,300); await asyncio.sleep(1)
    return out
async def longframes(c,p):
    await p.goto(URL); out=[]
    for label,file in [('1 tuần','week'),('1 tháng','month')]:
        await p.get_by_role('button',name=label,exact=True).click(); await live(p)
        await p.get_by_text('có quá ít dữ liệu quá khứ').wait_for(timeout=15000); a=await price(p); await asyncio.sleep(4)
        await p.screenshot(path=f'{OUT}/{file}.png'); t=await p.locator('aside section').nth(5).inner_text()
        out.append((await p.locator('h1').inner_text(),a,await price(p),t.replace('\n',' ')))
    return out
async def invalid(c,p):
    await p.goto(URL); await live(p); await p.get_by_label('Nhập cặp coin').fill('BTC'); await p.keyboard.press('Enter')
    await p.get_by_role('alert').wait_for(timeout=15000); return (await p.get_by_role('alert').inner_text()).replace('\n',' | ')
async def hostblocked(c,p):
    await p.route('https://api.binance.com/**',lambda r:r.abort()); await p.goto(URL); await live(p); return 'live via fallback '+await price(p)
async def allblocked(c,p):
    await p.route('**/api/v3/klines**',lambda r:r.abort()); await p.goto(URL); await p.get_by_role('alert').wait_for(timeout=15000)
    t=await p.get_by_role('alert').inner_text(); await p.unroute('**/api/v3/klines**'); await live(p,30000); return t.replace('\n',' | ')+' -> recovered'
async def nows(c,p):
    await p.route_web_socket('**/*kline*',lambda ws:asyncio.ensure_future(ws.close())); n=[0]
    p.on('request',lambda r:n.__setitem__(0,n[0]+('klines?' in r.url)))
    await p.goto(URL); await p.get_by_role('status').filter(has_text='nối lại').wait_for(timeout=20000); k=n[0]; await asyncio.sleep(23)
    return f'{await status(p)}; REST polls in 23s: {n[0]-k}'
async def offline(c,p):
    await p.goto(URL); await live(p); await c.set_offline(True); await asyncio.sleep(2); a=await status(p)
    await c.set_offline(False); await live(p); return f'{a} -> {await status(p)}'
async def mobile(c,p):
    await p.goto(URL); await live(p); await asyncio.sleep(1)
    return 'overflow-x: %s'%await p.evaluate('document.documentElement.scrollWidth>innerWidth')
async def main():
    t=time.time()
    async with async_playwright() as pw:
        b=await pw.chromium.launch()
        await asyncio.gather(*[scenario(b,f.__name__,f) for f in (normal,switch,longframes,invalid,hostblocked,allblocked,nows,offline)],
            scenario(b,'mobile',mobile,viewport={'width':390,'height':844}))
        await b.close()
    print('elapsed',round(time.time()-t))
asyncio.run(main())
