# Lists the college sites in out.jsonl.gz that may be unsafe or no longer the college's. Reads only files beside it.
# Usage: python3 -I flag.py out.jsonl.gz [--save-baseline]
import json, gzip, re, sys, os
D = os.path.dirname(os.path.abspath(__file__))
R = [json.loads(l) for l in gzip.open(sys.argv[1], 'rt')]
load = lambda n, d: json.load(open(os.path.join(D, n))) if os.path.exists(os.path.join(D, n)) else d
known, base = load('known.json', {}), load('baseline.json', {})
host = lambda h: re.sub(r'^https?://(www\.)?', '', h or '').split('/')[0].split(':')[0].lower()
STRONG = re.compile(r'casino|gacor|judi\b|togel|sbobet|\bpoker|jackpot|\bporn|viagra|\bsatta\b(?! news)|\bsitus\b|\b1win|1xbet|cialis\b|sildenafil|levitra|kamagra|zenegra|vardenafil|xanax|ivermectin|online pharmacy|payday loan|mostbet|jojobet|\bbahis\b|giri[sş]|hacklink|\brummy|\breplicas? (?:watch|bag|hand|rolex|louis|lv|gucci|dior|chanel|hermes|ysl|designer|balenc|bottega|christian|fendi|datejust|jordan|handbags)|replicas?\.|replica-|rolex|superclone|breitling|hublot|louis vuitton (?!pgdm)|birkin|yeezy|cheap (?:air )?jordan|adderall|diazepam|alprazolam|oxycodone|phentermine|write my essay|essay writing service|buy (?:an )?(?:essay|thesis)|ghostwriter|\bnulled\b|onlyfans|sex ?(?:cam|doll|chat)|call girl|vapes|\b[a-z]{3,}bet\d{2,}|\b[a-z]{4,}(?:69|77|88|99|138|303)\b|slot ?(?:gacor|online|depo|demo|thai|88)|\bsdtoto|\btoto\b|fake (?:watch|bag|rolex|designer)|modafinil|propecia', re.I)
LINKH = re.compile(r'replica|rolex|casino|togel|gacor|sbobet|poker|1xbet|1x-bet|bet\d|betgiris|betpas|restbet|galabet|betoffice|bc-?game|okwin|gemwin|indogame|\d?win\d|watches?\.(?:to|la|co)|fakey|pharmacy-?online|viagra|cialis|essay|domypaper|domyassign|domyhomework|termpaper|paperwrit|customwrit|ghostwrit|vapes|jordans?-|cheap-', re.I)
DOWN = re.compile(r'you are hacked|hacked by|defaced|account suspended|welcome to nginx|buy this domain|domain (?:is )?for sale|domain has expired|website is for sale', re.I)
OKH = re.compile(r'\.(in|edu|gov|org|gle)$|goo\.gl|bit\.ly|youtu|facebook|google|instagram|linkedin|twitter|x\.com$|whatsapp|wa\.me|microsoft|wordpress|pinterest|blogspot|\.edu\.|\.ac\.|almagrievance|vercel|netlify|nopaperforms|zoom')
B64 = re.compile(r'[A-Za-z0-9+/]{45,}')
STOP = set('the of and for best top college colleges institute institution university in india home welcome to official website group engineering technology management science arts commerce medical law admission admissions ugc naac aicte approved'.split())
words = lambda t: {w for w in re.findall(r'[a-z]{3,}', (t or '').lower()) if w not in STOP}
out = []; opened = 0
for x in R:
    u = x['u']
    if not x.get('open'): continue
    opened += 1; why = []
    b = [c for c in x.get('bad') or [] if not B64.search(c) and STRONG.search(c)]
    if b: why.append('text: ' + ' / '.join(c.strip()[:70] for c in b[:3]))
    L = x.get('links') or []; own = u.split('/')[0].split('.')[0]
    l = [h[:70] + ' "' + a[:30] + '"' for h, a in L if LINKH.search(host(h)) or STRONG.search(a) or re.fullmatch(r'(?:slots?|slot site|casino|judi|togel|replica)', a.strip(), re.I)]
    if l: why.append('links: ' + ' ; '.join(l[:4]))
    raw = [host(h) for h, a in L if not OKH.search(host(h)) and own not in host(h) and a and re.sub(r'^https?://(www\.)?|/$', '', a.strip().lower()).split('/')[0] == host(h)]
    if len(raw) >= 2: why.append('bare links: ' + ', '.join(raw[:4]))
    t = ' '.join([x.get('title') or '', x.get('meta') or '', x.get('text') or '', x.get('end') or ''])
    m = DOWN.search(t)
    if m and (x.get('n') or 0) < 3000: why.append('page says: ' + m.group(0))
    if STRONG.search((x.get('title') or '')): why.append('title: ' + x['title'][:80])
    o = base.get(u)
    if o:
        if o[1] and host(x.get('final')) != o[1]: why.append(f"now opens {host(x.get('final'))} (was {o[1]})")
        a, c = words(o[0]), words(x.get('title'))
        if a and c and not a & c: why.append(f"title changed: \"{o[0][:60]}\" -> \"{x['title'][:60]}\"")
    if why: out.append((u, why + ([f'(harmless on 1 Jan: {known[u]}; look only for anything else)'] if u in known else [])))
print(f'{len(R)} addresses, {opened} opened, {len(out)} to read by hand')
for u, w in out: print('##', u, '|', ' | '.join(w))
if '--save-baseline' in sys.argv:
    for x in R:
        if x.get('open') and not re.search(r'one moment|just a moment', x.get('title') or '', re.I): base[x['u']] = [(x.get('title') or '')[:120], host(x.get('final'))]
    json.dump(base, open(os.path.join(D, 'baseline.json'), 'w'), ensure_ascii=False, indent=0, sort_keys=True)
