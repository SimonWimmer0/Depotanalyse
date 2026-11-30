# Lädt öffentliche Beispieldateien (Bericht-PDF, iShares-Bestandsliste) als Testmaterial
import os, re, html, requests
H={"User-Agent":"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36","Accept-Language":"de-AT,de;q=0.9,en;q=0.8"}
os.makedirs("out",exist_ok=True)
def save(name,u):
    try:
        r=requests.get(u,headers=H,timeout=90); print("GET",u,r.status_code,r.headers.get("content-type"),len(r.content))
        open("out/"+name,"wb").write(r.content); return r
    except Exception as e: print("ERR",u,e)
save("rs_rna_2024.pdf","https://www.dad.at/fonds/dokumente/RSDE20240331-0002225286.pdf")
save("rna_rcm.pdf","https://apis.web.rcm.at/webservice/cms-api/v2/download/9e7a59dcbbae41e834eb1a825639c27308061e72b79bfe5a1638d77bc414f79b")
save("hb_mom_2026.pdf","https://doc.morningstar.com/document/bde27a4ae8dd03e4fc8e9fd80c939ba6.msdoc/?clientid=hdigerman&key=4f9a1236ae8a4064")
r=save("ish_uk.html","https://www.ishares.com/uk/individual/en/products/310714/ishares-smart-city-infrastructure-ucits-etf")
if r is not None:
    links=sorted(set(html.unescape(m) for m in re.findall(r'href="([^"]*\.ajax\?[^"]*fileType=csv[^"]*)"',r.text)))
    print("CSV-Links",links)
    for i,l in enumerate(links[:3]):
        save(f"ish_uk_{i}.csv","https://www.ishares.com"+l if l.startswith("/") else l)
