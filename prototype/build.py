"""Joins src/ into two standalone pages: pots.html and naira.html. Run: python3 prototype/build.py"""
import base64, json, pathlib
here = pathlib.Path(__file__).resolve().parent; src = here / 'src'; read = lambda n: (src / n).read_text()
logos = {t: 'data:image/webp;base64,' + base64.b64encode((here.parent / 'naira/logos' / f'{t}.webp').read_bytes()).decode() for t in ['ZENITHBANK', 'GTCO', 'MTNN', 'DANGCEM', 'UBA', 'NESTLE', 'SEPLAT']}
for app in ['pots', 'naira']:
    if not (src / f'{app}.html').exists(): continue
    page = read(f'{app}.html').replace('/*BASE*/', read('base.css')).replace('/*STAGE*/', read('stage.js')).replace('/*APP*/', read(f'{app}.js')).replace('/*LOGOS*/{}', json.dumps(logos))
    (here / f'{app}.html').write_text(page); print(app, len(page))
