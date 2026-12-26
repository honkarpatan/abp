import re, sys, glob, os
from playwright.sync_api import sync_playwright

TOL = 1.6
res_total = {'pass': 0, 'fail': 0}
chrome_path = os.environ.get('CHROME_PATH', '/usr/bin/google-chrome')

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome_path, args=['--no-sandbox'])
    for f in sorted(glob.glob(os.path.join(os.path.dirname(__file__), 'fixtures', '*.xml'))):
        name = os.path.basename(f)[:-4]
        if len(sys.argv) > 1 and sys.argv[1] not in name:
            continue
        xml = open(f).read()
        m = re.search(r'size:(\d+)x(\d+)', xml)
        W, H = (int(m.group(1)), int(m.group(2))) if m else (360, 640)
        exp = [l.split() for l in re.findall(r'expect:\s*([^\n>-]+)', xml)]
        rng = [l.split() for l in re.findall(r'range:\s*([^\n>-]+)', xml)]
        html = os.path.join(os.path.dirname(__file__), 'out', f'{name}.html')
        if not os.path.exists(html):
            print(name, 'NO HTML')
            continue
        pg = b.new_page(viewport={'width': W, 'height': H})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('file://' + os.path.abspath(html))
        pg.wait_for_timeout(400)
        rects = pg.evaluate("""()=>{const r=document.querySelector('.xhlp-root').getBoundingClientRect();const o={};
          document.querySelectorAll('[id]').forEach(e=>{const b=e.getBoundingClientRect();if(!(e.id in o))o[e.id]=[b.left-r.left,b.top-r.top,b.width,b.height]});return o}""")
        bad = []
        for e in exp:
            i = e[0]; want = list(map(float, e[1:5])); got = rects.get(i)
            if not got: bad.append(f'{i}: MISSING in DOM'); continue
            if any(abs(a - c) > TOL for a, c in zip(want, got)):
                bad.append(f'{i}: want {want} got {[round(v, 1) for v in got]}')
        for r in rng:
            i = r[0]; wmin, wmax, hmin, hmax = map(float, r[1:5]); got = rects.get(i)
            if not got: bad.append(f'{i}: MISSING in DOM'); continue
            if not (wmin <= got[2] <= wmax and hmin <= got[3] <= hmax):
                bad.append(f'{i}: want w[{wmin},{wmax}] h[{hmin},{hmax}] got w{round(got[2],1)} h{round(got[3],1)}')
        exp = exp + rng; ok = len(exp) - len(bad)
        res_total['pass'] += ok; res_total['fail'] += len(bad)
        print(f'== {name}: {ok}/{len(exp)} ok', ('| JS errors: ' + '; '.join(errs)) if errs else '')
        for x in bad: print('   x', x)
        pg.screenshot(path=os.path.join(os.path.dirname(__file__), 'out', f'{name}.png'))
        pg.close()
    b.close()
print(res_total)
