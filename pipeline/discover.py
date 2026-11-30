import os, re, requests
H={"User-Agent":"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36","Accept-Language":"de-AT,de","Referer":"https://www.rcm.at/at-de/global/kurse-dokumente","Origin":"https://www.rcm.at"}
os.makedirs("out",exist_ok=True)
def save(name,u):
    try:
        r=requests.get(u,headers=H,timeout=60); print("GET",u,r.status_code,r.headers.get("content-type"),len(r.content))
        open("out/"+name,"wb").write(r.content)
        print("  pdf-links:",sorted(set(re.findall(r'[^"\'\s<>]+\.pdf|[^"\'\s<>]*download/[0-9a-f]{20,}',r.text)))[:15])
    except Exception as e: print("ERR",u,e)
save("rcm_lib.js","https://components-library.web.rcm.at/production/3.17.0/rcm-component-library/rcm-component-library.esm.js")
save("rcm_fp.html","https://www.rcm.at/at-de/global/fondspreise")
save("rcm_fp.json","https://www.rcm.at/page-data/at-de/global/fondspreise/page-data.json")
save("eb_doc.html","https://www.easybank.at/markets/fonds/FU_67791/Raiffeisen-Nachhaltigkeit-Aktien-R-T/dokumente")
save("bawag_doc.html","https://markets.bawag.at/fonds/FU_67791/Raiffeisen-Nachhaltigkeit-Aktien-R-T/dokumente")
save("bawag_fs.html","https://markets.bawag.at/fonds/FU_67791/Raiffeisen-Nachhaltigkeit-Aktien-R-T/factsheet")
save("eb_search.html","https://www.easybank.at/markets/suche?query=AT0000677919")
save("fw.html","https://www.fondsweb.com/at/AT0000677919")
save("ish_de.html","https://www.ishares.com/de/privatanleger/de/produkte/251882/")
