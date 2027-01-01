# Opens each college address once, like a browser would, and notes whether it answers and what the page calls itself.
# Reads home pages only. A site whose security certificate is not valid counts as not opened.
import json, sys, re, html, time, urllib.request, urllib.error, urllib.parse
shard, n = int(sys.argv[1]), int(sys.argv[2])
urls = json.load(open('urls.json'))[shard::n]
UA = 'Mozilla/5.0 (compatible; CollegeSiteCheck/1.0)'
BAD = re.compile(r'\b(slot\w*|casino\w*|gacor|judi|togel|betting|sbobet|poker|jackpot\w*|porn\w*|xxx|viagra|escorts?|satta|situs|1win|cialis|sildenafil|tadalafil|levitra|kamagra|zenegra|vardenafil|tramadol|xanax|ivermectin|online pharmacy|buy \w+ online|payday loans?|pin-?up|mostbet|jojobet|\w*bahis\w*|\w*bet giri[sş]\w*|hacklink|toto|rummy|aviator|replicas?|\w*replica\w*|rolex\w*|fake (?:watch|bag|rolex|designer)\w*|superclone\w*|knockoff\w*|breitling|hublot|patek|louis vuitton|birkin|air jordan\w*|yeezy\w*|cheap (?:jerseys?|nfl)\w*|jerseys? (?:wholesale|from china)|\w*pharmacy\w*|\w*modafinil\w*|adderall|ambien|valium|diazepam|alprazolam|oxycodone|hydrocodone|phentermine|ozempic|semaglutide|steroids? (?:online|for sale)|anabolic\w*|prednisone|amoxicillin|azithromycin|doxycycline|clomid|lasix|propecia|accutane|essay writing service|write my essay|buy essays?|crypto casino|onlyfans|sex\s?(?:cam|dolls?|chat)|call girls?|dating sites?|vape shop|vapes?|replique|montres?|porno|\w*[a-z]bet\d+\w*|bet\d{2,}\w*|[a-z]{3,}88|slotgacor)\b', re.I)
clean = lambda x: re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', x))).strip()

def read(f, cap=600000, secs=25):
    t0 = time.time(); parts = []; n = 0
    while n < cap and time.time() - t0 < secs:
        b = f.read1(65536)
        if not b: break
        parts.append(b); n += len(b)
    return b''.join(parts)

def get(u):
    r = urllib.request.Request(u, headers={'User-Agent': UA, 'Accept': 'text/html,*/*;q=0.8', 'Accept-Language': 'en-IN,en;q=0.9'})
    with urllib.request.urlopen(r, timeout=20) as f:
        return f.status, f.geturl(), f.headers.get('Content-Type', ''), read(f)

def words(b, ct):
    m = re.search(r'charset=["\']?([\w-]+)', ct)
    try: s = b.decode(m.group(1) if m else 'utf-8', 'replace')
    except LookupError: s = b.decode('utf-8', 'replace')
    t = re.search(r'<title[^>]*>(.*?)</title>', s, re.S | re.I)
    metas = re.findall(r'<meta[^>]+(?:name|property)=["\'](?:description|og:site_name|og:title)["\'][^>]*>', s, re.I)
    meta = ' | '.join(x for y in metas for x in re.findall(r'content=["\'](.*?)["\']', y, re.S))
    alt = ' | '.join(re.findall(r'<img[^>]+alt=["\']([^"\']{6,120})["\']', s, re.I)[:12])
    go = re.search(r'http-equiv=["\']?refresh["\']?[^>]*url=([^"\'>\s]+)', s, re.I)
    if not go and len(s) < 3000: go = re.search(r'location(?:\.href)?\s*=\s*["\']([^"\']+)["\']', s)
    body = clean(re.sub(r'<title.*?</title>', ' ', re.sub(r'<(script|style|noscript)\b.*?</\1>', ' ', s, flags=re.S | re.I), flags=re.S | re.I))
    plain = clean(re.sub(r'<(script|style)\b.*?</\1>', ' ', s, flags=re.S | re.I)) + ' ' + ' '.join(re.findall(r'href=["\']([^"\']+)', s, re.I))
    bad = [plain[max(0, m.start() - 30):m.end() + 30] for m in BAD.finditer(plain)]
    links = [[h[:140], clean(a)[:60]] for h, a in re.findall(r'<a\b[^>]*?href=["\']\s*(https?://[^"\'\s]+)[^>]*>(.*?)</a>', s, re.S | re.I)]
    seen = set(); hh = lambda h: re.sub(r'^https?://(www\.)?', '', h).split('/')[0].lower(); links = [x for x in links if not (hh(x[0]) in seen or seen.add(hh(x[0])))][:400]
    return dict(links=links, title=clean(t.group(1))[:200] if t else '', meta=clean(meta)[:500], alt=clean(alt)[:400], text=body[:900], end=body[-300:] if len(body) > 900 else '', n=len(body), nbad=len(bad), bad=bad[:14], go=go.group(1)[:300] if go else '')

def one(u):
    host = u.split('/')[0]; forms = [u] if host.count('.') > 3 else [u, 'www.' + u]; errs = []; out = dict(u=u)
    for scheme in ('https', 'http'):
        for x in forms:
            try:
                st, fin, ct, b = get(f'{scheme}://{x}')
                out.update(open=f'{scheme}://{x}', status=st, final=fin, type=ct[:50])
                if 'html' in ct or b'<' in b[:300]:
                    w = words(b, ct)
                    if w['go'] and w['n'] < 400:
                        nxt = urllib.parse.urljoin(fin, w['go'])
                        if nxt.startswith(('http://', 'https://')):
                            try:
                                st, fin, ct, b = get(nxt); w = words(b, ct); out['final'] = fin
                            except Exception as e: out['go_err'] = str(e)[:80]
                    out.update(w)
                return out
            except urllib.error.HTTPError as e: errs.append(f'{scheme} {e.code}')
            except Exception as e: errs.append(f'{scheme} {type(e).__name__} {str(e)[:70]}')
    out['err'] = errs[-4:]
    return out

if __name__ == '__main__':
    import multiprocessing as mp, os
    t = time.time()
    with open(f'out-{shard}.jsonl', 'w') as f:
        p = mp.Pool(48)
        jobs = [(u, p.apply_async(one, (u,))) for u in urls]
        for k, (u, j) in enumerate(jobs):
            try: r = j.get(timeout=max(5, 680 - (time.time() - t)))
            except Exception as e: r = dict(u=u, err=['too slow ' + type(e).__name__])
            f.write(json.dumps(r, ensure_ascii=False) + '\n')
            if k % 100 == 0: print(k, int(time.time() - t), flush=True)
    os._exit(0)
