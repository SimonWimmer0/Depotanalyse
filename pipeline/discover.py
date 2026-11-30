import re, requests
H={"User-Agent":"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36","Accept-Language":"de-AT,de"}
def get(u, **k):
    try:
        r=requests.get(u,headers=H,timeout=30,**k); print("\n=== GET",u,r.status_code,r.headers.get("content-type"),len(r.content)); return r
    except Exception as e: print("ERR",u,e)
r=get("https://www.rcm.at/at-de/global/kurse-dokumente")
if r:
    t=r.text
    print(sorted(set(re.findall(r'https?://[^"\'\s<>]*api[^"\'\s<>]*',t)))[:60])
    print(sorted(set(re.findall(r'<script[^>]+src="([^"]+)"',t)))[:40])
    print(t[:1500])
    for s in sorted(set(re.findall(r'<script[^>]+src="([^"]+)"',t)))[:25]:
        u=s if s.startswith("http") else "https://www.rcm.at"+s
        j=get(u)
        if j: print(sorted(set(re.findall(r'["\'`]([^"\'`]*(?:api|fund|fonds|isin)[^"\'`]{0,80})["\'`]',j.text,re.I)))[:80])
r=get("https://www.ishares.com/de/privatanleger/de/produkte/etf-investments#/?productView=etf&search=IE00BKTLJC87")
r=get("https://www.ishares.com/de/privatanleger/de/produkt-screener/product-screener-v3.1.jsn?dcrPath=/templatedata/config/product-screener-v3/data/de/de/product-screener/ishares-product-screener-backend-config&siteEntryPassthrough=true")
if r: print(r.text[:2000])
r=requests.post("https://api.openfigi.com/v3/mapping",json=[{"idType":"ID_ISIN","idValue":"US0378331005"}],timeout=30); print("FIGI",r.status_code,r.text[:500])
