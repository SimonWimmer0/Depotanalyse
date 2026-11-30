import os, re, requests, subprocess
H={"User-Agent":"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36","Accept-Language":"de-AT,de"}
os.makedirs("out",exist_ok=True)
def save(name,u,**k):
    try:
        r=requests.get(u,headers=H,timeout=60,**k); print("GET",u,r.status_code,r.headers.get("content-type"),len(r.content))
        open("out/"+name,"wb").write(r.content); return r
    except Exception as e: print("ERR",u,e)
save("rcm_kd.html","https://www.rcm.at/at-de/global/kurse-dokumente")
save("rcm_app.js","https://www.rcm.at/app-dfcb8b931aaeb17d4a42.js")
save("rcm_ff.html","https://www.rcm.at/at-de/privat-anleger/fonds/fondsfinder")
save("rcm_pd.json","https://www.rcm.at/page-data/at-de/global/kurse-dokumente/page-data.json")
save("ish_de.html","https://www.ishares.com/de/privatanleger/de/produkte/etf-investments")
save("ish_ch_287342.html","https://www.ishares.com/ch/individual/en/products/287342/")
