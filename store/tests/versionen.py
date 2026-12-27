"""Prüft Regeln und Hooks an einer frischen Datenbank: python3 store/tests/versionen.py (braucht store/pocketbase)."""
import atexit,json,os,shutil,socket,subprocess,sys,tempfile,time,urllib.error,urllib.request as u
from pathlib import Path

STORE=Path(__file__).resolve().parent.parent; DIR=tempfile.mkdtemp(); PB=os.environ.get("POCKETBASE") or str(STORE/"pocketbase")
with socket.socket() as s: s.bind(("127.0.0.1",0)); PORT=s.getsockname()[1]
WEGE=["--dir",DIR,"--migrationsDir",str(STORE/"pb_migrations"),"--hooksDir",str(STORE/"pb_hooks")]
for b in (["migrate","up"],["superuser","upsert","test@example.com","testtest1234"]): subprocess.run([PB,*b,*WEGE],check=True,capture_output=True)
DIENST=subprocess.Popen([PB,"serve","--http",f"127.0.0.1:{PORT}",*WEGE,"--automigrate=false"],stdout=(LOG:=open(DIR+"/dienst.log","w")),stderr=LOG)
atexit.register(lambda:(DIENST.kill(),DIENST.wait(),shutil.rmtree(DIR,ignore_errors=True)))
for _ in range(50):
    try: u.urlopen(f"http://127.0.0.1:{PORT}/api/health"); break
    except OSError: time.sleep(.1)
B=f"http://127.0.0.1:{PORT}/api/collections/"
def a(m,p,d=None,t=None,**h):
    r=u.Request(p if p.startswith("http") else B+p,method=m,data=None if d is None else json.dumps(d).encode(),headers={"Content-Type":"application/json",**({"Authorization":t} if t else {}),**{k.replace("_","-"):v for k,v in h.items()}})
    try:
        with u.urlopen(r) as x: b=x.read(); return x.status,json.loads(b) if b else None
    except urllib.error.HTTPError as e: return e.code,json.loads(e.read() or b"{}")
    except OSError as e: raise SystemExit(f"FEHLER {m} {p}: {e!r}, Dienst beendet mit {DIENST.poll()}\n"+open(DIR+"/dienst.log").read()[-2000:])
def an(n,p,c="users"): return a("POST",c+"/auth-with-password",{"identity":n,"password":p})[1]
SU=an("test@example.com","testtest1234","_superusers")["token"]
for n in ("koch","gast"): a("POST","users/records",{"benutzername":n,"password":n*3,"passwordConfirm":n*3},SU)
k,g=an("koch","koch"*3),an("gast","gast"*3); K,G=k["token"],g["token"]; ok=True
def soll(n,ist,w):
    global ok; ok&=ist==w; print("ok " if ist==w else "FEHLER",n,ist if ist!=w else "")
V=lambda i:a("GET",f"versionen/records?filter=(rezept='{i}')&sort=-created",t=K)[1]["items"]
_,r=a("POST","recipes/records",{"titel":"Probe","zutaten":[{"zutat":"Salz"}],"schritte":["Salzen."],"quell_typ":"manual"},K); i=r["id"]
soll("Anlegen schreibt Fassung",[ (v["von"],v["daten"]["titel"]) for v in V(i)],[(k["record"]["id"],"Probe")])
_,r2=a("PATCH",f"recipes/records/{i}",{"titel":"Probe 2"},G,X_Stand=r["updated"])
soll("Gast ändert",[v["von"] for v in V(i)],[g["record"]["id"],k["record"]["id"]])
soll("Veralteter Stand",a("PATCH",f"recipes/records/{i}",{"titel":"Drüber"},K,X_Stand=r["updated"])[0],409)
soll("Titel unberührt",a("GET",f"recipes/records/{i}")[1]["titel"],"Probe 2")
for t in (["vegan"],["vegan","herd"]): a("PATCH",f"recipes/records/{i}",{"tags":t},G)
soll("Tags zusammengefasst",(len(V(i)),V(i)[0]["daten"]["tags"]),(2,["vegan","herd"]))
a("PATCH",f"recipes/records/{i}",{"kapitel":"teige"},K); soll("Kapitel steht in der Fassung",(len(V(i)),V(i)[0]["daten"]["kapitel"]),(3,"teige"))
soll("Endgültig löschen ohne Papierkorb",a("DELETE",f"recipes/records/{i}",t=K)[0],404)
soll("In den Papierkorb",a("PATCH",f"recipes/records/{i}",{"geloescht":"2026-12-24 08:00:00.000Z"},K)[0],200)
soll("keine Fassung dafür",len(V(i)),3)
soll("Fremde sehen es nicht",a("GET",f"recipes/records/{i}")[0],404)
soll("Fremde sehen keine Fassungen",a("GET",f"versionen/records?filter=(rezept='{i}')")[1]["totalItems"],0)
soll("Fassung fälschen",a("POST","versionen/records",{"rezept":i,"daten":{}},K)[0],403)
soll("Endgültig löschen",a("DELETE",f"recipes/records/{i}",t=K)[0],204); soll("Fassungen weg",len(V(i)),0)
R={"art":"gericht","thema":"pho","stand":"fertig"}; AUSSEN={"X_Forwarded_For":"203.0.113.9"}
soll("Recherche von außen schreiben",a("POST","recherchen/records",R,K,**AUSSEN)[0],403)
c,x=a("POST","recherchen/records",R,K); soll("Recherche über den Dienst",c,200)
soll("Recherche von außen ändern",a("PATCH",f"recherchen/records/{x['id']}",{"stand":"fehler"},K,**AUSSEN)[0],403)
soll("Recherche lesen",(a("GET","recherchen/records",t=G,**AUSSEN)[1]["totalItems"],a("GET","recherchen/records")[1]["totalItems"]),(1,0))
Z={"art":"technik","thema":"falten","stand":"fertig","ergebnis":{"aussagen":[{"text":"Von unten heben.","zitat":"Fold gently.","quelle":1}],"von":"katalog"}}
a("POST","recherchen/records",Z,K); a("POST","recherchen/records",{**Z,"thema":"halb","stand":"laeuft"},K)
W=lambda t=None:[(y["thema"],y["ergebnis"]["aussagen"][0].get("zitat")) for y in a("GET","recherchen/records?filter=(art='technik')&sort=thema",t=t,**AUSSEN)[1]["items"]]
soll("Technik ohne Konto, ohne Zitat und nur fertige",W(),[("falten",None)]); soll("Technik mit Konto samt Zitat",W(G),[("falten","Fold gently."),("halb","Fold gently.")])
soll("Technik ohne Konto schreiben",a("POST","recherchen/records",{**Z,"thema":"neu"})[0],400)
soll("Recherche doppelt",a("POST","recherchen/records",R,K)[0],400); soll("Recherche löschen",a("DELETE",f"recherchen/records/{x['id']}",t=K)[0],403)
E=lambda x,t:a("POST","einladungen/records",{"von":x["record"]["id"],"ablauf":"2027-01-01 00:00:00.000Z"},t)
soll("Einladen ohne Recht",E(g,G)[0],400)
soll("Recht selbst geben",a("PATCH",f"users/records/{g['record']['id']}",{"darf_einladen":True},G)[0],404)
soll("Verwaltung gibt Recht",a("PATCH",f"users/records/{k['record']['id']}",{"darf_einladen":True},SU)[0],200)
c,x=E(k,K); soll("Einladen mit Recht",c,200); a("DELETE",f"einladungen/records/{x.get('id')}",t=K)
# Rezept von früher, mit Bild und noch ohne Fassung
PNG=bytes.fromhex("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360f8cfc000000301010018dd8db00000000049454e44ae426082")
def mit_bild(i,name):
    g="grenze"; r=u.Request(B+f"recipes/records/{i}",method="PATCH",headers={"Authorization":K,"Content-Type":f"multipart/form-data; boundary={g}"},
        data=f'--{g}\r\nContent-Disposition: form-data; name="bild"; filename="{name}"\r\nContent-Type: image/png\r\n\r\n'.encode()+PNG+f"\r\n--{g}--\r\n".encode())
    with u.urlopen(r) as x: return json.loads(x.read())
i=a("POST","recipes/records",{"titel":"Alt","zutaten":[1],"schritte":["x"]},K)[1]["id"]; mit_bild(i,"eins.png")
for v in V(i): a("DELETE",f"versionen/records/{v['id']}",t=SU)
mit_bild(i,"zwei.png"); vs=V(i)
soll("Urfassung ohne Namen, dann Köchin",[v["von"] for v in vs],[k["record"]["id"],""])
def laedt(v):
    try:
        with u.urlopen(f"http://127.0.0.1:{PORT}/api/files/versionen/{v['id']}/{v['bild']}") as x: return x.read()==PNG
    except urllib.error.HTTPError: return False
soll("Altes Bild bleibt an seiner Fassung",[laedt(v) for v in vs],[True,True])
soll("Interner Vermerk bleibt intern","_wer" in a("GET",f"recipes/records/{i}",t=SU)[1],False)
# Rezept und Fassung nur zusammen
fassung=a("GET","versionen",t=SU)[1]; eng=[{**f,"maxSize":10} if f["name"]=="daten" else f for f in fassung["fields"]]
a("PATCH","versionen",{"fields":eng},SU)
soll("Ohne Fassung keine Änderung",(a("PATCH",f"recipes/records/{i}",{"titel":"Heimlich"},K)[0]>=400,a("GET",f"recipes/records/{i}")[1]["titel"]),(True,"Alt"))
n=a("GET","recipes/records")[1]["totalItems"]
soll("Ohne Fassung kein neues Rezept",(a("POST","recipes/records",{"titel":"Heimlich","zutaten":[1],"schritte":["x"]},K)[0]>=400,a("GET","recipes/records")[1]["totalItems"]),(True,n))
a("PATCH","versionen",{"fields":fassung["fields"]},SU)
# Gleichzeitig mit demselben Stand: genau eine Änderung gewinnt
from concurrent.futures import ThreadPoolExecutor
st=a("GET",f"recipes/records/{i}")[1]["updated"]
with ThreadPoolExecutor(8) as t: codes=sorted(t.map(lambda x:a("PATCH",f"recipes/records/{i}",{"titel":f"T{x}"},K,X_Stand=st)[0],range(8)))
soll("Acht gleichzeitig",codes,[200]+[409]*7)
# Einladungen: Recht wird auch beim Einlösen geprüft
KID=k["record"]["id"]; _,x=E(k,K); neu=lambda n:a("POST","users/records",{"benutzername":n,"password":"geheim1234","passwordConfirm":"geheim1234","einladung":x["id"]})[0]
a("PATCH",f"users/records/{KID}",{"darf_einladen":False},SU); soll("Link ohne Recht einlösen",neu("frieda"),400)
a("PATCH",f"users/records/{KID}",{"darf_einladen":True},SU); soll("Link mit Recht einlösen",neu("frieda"),200); soll("Link zweimal einlösen",neu("otto"),400)
# Briefkasten: eigene Meldungen sehen, abholen und beantworten nur mit Recht
M=lambda t,**x:a("POST","meldungen/records",{"von":g["record"]["id"],"art":"fehler","text":"Uhr klingelt nicht",**x},t)
soll("Melden ohne Konto",M(None)[0],400); soll("Melden unter fremdem Namen",M(K)[0],400); soll("Antwort selbst schreiben",M(G,antwort="ja")[0],400)
c,x=M(G); soll("Melden",c,200); sieht=lambda t:a("GET","meldungen/records",t=t)[1]["totalItems"]
soll("Meldung sieht nur, wer sie schrieb",(sieht(G),sieht(K),sieht(None)),(1,0,0))
AW=lambda t:a("PATCH",f"meldungen/records/{x['id']}",{"stand":"erledigt","geholt":True},t)[0]
soll("Beantworten ohne Recht",(AW(K),AW(G)),(404,404)); soll("Postfach selbst nehmen",a("PATCH",f"users/records/{KID}",{"postfach":True},K)[0],404)
soll("Postfach beim Anlegen nehmen",a("POST","users/records",{"benutzername":"eve","password":"geheim1234","passwordConfirm":"geheim1234","einladung":E(k,K)[1]["id"],"postfach":True})[0],400)
a("PATCH",f"users/records/{KID}",{"postfach":True},SU); soll("Postfach holt und beantwortet",(sieht(K),AW(K)),(1,200))
# Eigene KI: Code einmal, Zugang als dieses Konto, Erneuern dreht, Trennen und neues Passwort beenden
import base64,hashlib,sqlite3
KI=f"http://127.0.0.1:{PORT}/api/ki/"; v0="p"*50; ch=base64.urlsafe_b64encode(hashlib.sha256(v0.encode()).digest()).decode().rstrip("=")
Z={"client":"c1","name":"Claude","ziel":"https://claude.ai/api/mcp/auth_callback","challenge":ch}
zu=lambda t=G,**x:a("POST",KI+"zusage",{**Z,**x},t); tok=lambda **x:a("POST",KI+"token",{"client":"c1","ziel":Z["ziel"],"challenge":ch,**x}); wer=lambda z:a("POST",KI+"ausweis",{"zugang":z})
soll("KI-Zusage ohne Konto",zu(None)[0],401); soll("KI-Wege von außen",[a("POST",KI+w,{},G,**AUSSEN)[0] for w in ("zusage","token","ausweis")],[404]*3)
for n,x in (("falscher Prüfwert",{"challenge":"q"*43}),("fremdes Ziel",{"ziel":"https://boese.example/"}),("fremder Client",{"client":"c2"})):
    c=zu()[1]["code"]; soll(f"KI-Code, {n}",(tok(code=c,**x)[0],tok(code=c)[0]),(400,400))
c=zu()[1]["code"]; s,p1=tok(code=c); soll("KI-Code einlösen, nur einmal",(s,tok(code=c)[0]),(200,400))
s,w=wer(p1["zugang"]); soll("KI-Zugang gilt als dieses Konto",(s,w["id"]),(200,g["record"]["id"])); soll("KI-Zugang erfunden",[wer(x)[0] for x in ("rbz_x","",None,p1["erneuern"])],[401]*4)
soll("KI schreibt nur für dieses Konto",[a("POST","einkauf/records",{"nutzer":x["record"]["id"],"zutat":"Milch"},w["token"])[0] for x in (g,k)],[200,400])
L=lambda t:a("GET","ki_zugaenge/records",t=t)[1]["items"]
soll("KI-Verbindung sieht nur, wem sie gehört",(len(L(G)),len(L(K)),len(L(None))),(1,0,0)); soll("KI-Geheimnisse bleiben verborgen",sorted(set(L(G)[0])-{"id","collectionId","collectionName"}),["created","name","nutzer","zuletzt"])
soll("KI-Geheimnisse nicht erratbar",a("GET","ki_zugaenge/records?filter=(zugang~'a')",t=G)[0],400)
soll("KI-Verbindung fälschen",(a("POST","ki_zugaenge/records",{**Z,"nutzer":g["record"]["id"]},G)[0],a("PATCH",f"ki_zugaenge/records/{L(G)[0]['id']}",{"name":"x"},G)[0]),(403,403))
soll("KI erneuern, fremder Client",tok(erneuern=p1["erneuern"],client="c2")[0],400)
s,p2=tok(erneuern=p1["erneuern"]); soll("KI erneuern, laufende Anfragen gehen durch",(s,wer(p2["zugang"])[0],wer(p1["zugang"])[0]),(200,200,200))
def db(q):
    with sqlite3.connect(DIR+"/data.db",timeout=5) as d: d.execute(q)
    d.close()
db("update ki_zugaenge set vorher_bis=1"); soll("KI: alter Zugang nach dem Übergang",(wer(p1["zugang"])[0],wer(p2["zugang"])[0]),(401,200))
soll("KI: alte Erneuerung beendet die Verbindung",(tok(erneuern=p1["erneuern"])[0],wer(p2["zugang"])[0],tok(erneuern=p2["erneuern"])[0]),(400,401,400))
p3=tok(code=zu()[1]["code"])[1]; db("update ki_zugaenge set zugang_bis=1"); soll("KI: abgelaufen, dann erneuert",(wer(p3["zugang"])[0],wer(tok(erneuern=p3["erneuern"])[1]["zugang"])[0]),(401,200))
GZ="https://oauth-redirect.googleusercontent.com/r/user_bound_custom-mcp-1-buch"; g1=tok(code=zu(ziel=GZ)[1]["code"],ziel=GZ)[1]; g2=tok(erneuern=g1["erneuern"])[1]; db("update ki_zugaenge set vorher_bis=1")
g3=tok(erneuern=g1["erneuern"]); soll("Gemini: Erneuerung bleibt gleich, Zugang wechselt",(g2["erneuern"]==g1["erneuern"],g3[0],len({g1["zugang"],g2["zugang"],g3[1]["zugang"]}),wer(g1["zugang"])[0],wer(g3[1]["zugang"])[0]),(True,200,3,401,200))
ende=int(time.time()*1000)+60000; db(f"update ki_zugaenge set erneuern_bis={ende} where ziel='{GZ}'"); s=tok(erneuern=g1["erneuern"])[0]
with sqlite3.connect(DIR+"/data.db",timeout=5) as d: bis=d.execute("select erneuern_bis from ki_zugaenge where ziel=?",(GZ,)).fetchall()
d.close(); soll("Gemini: Frist verlängert sich nicht",(s,bis),(200,[(ende,)])); db(f"update ki_zugaenge set erneuern_bis=1 where ziel='{GZ}'"); soll("Gemini: nach der Frist neu zustimmen",(tok(erneuern=g1["erneuern"])[0],len(L(G))),(400,1))
soll("KI trennen, fremd und selbst",[a("DELETE",f"ki_zugaenge/records/{L(G)[0]['id']}",t=t)[0] for t in (K,G)],[404,204]); soll("KI getrennt",len(L(G)),0)
c=zu()[1]["code"]; db("update ki_zugaenge set code_bis=1"); soll("KI-Code abgelaufen",tok(code=c)[0],400)
p4=tok(code=zu()[1]["code"])[1]; a("PATCH",f"users/records/{g['record']['id']}",{"password":"neuesneues","passwordConfirm":"neuesneues"},SU)
soll("KI nach neuem Passwort",(wer(p4["zugang"])[0],tok(erneuern=p4["erneuern"])[0]),(401,400))
aussen={"X_Forwarded_For":"203.0.113.7"}; kennung=a("GET","_superusers",t=SU)[1]["id"]
soll("Von außen keine Verwaltung",[a("GET",w,t=t,**aussen)[0] for w,t in (("_superusers/auth-methods",None),(kennung+"/auth-methods",None),("recipes/records",SU))],[404,404,404])
soll("Von außen bleibt der Alltag",[a("GET",w,t=t,**aussen)[0] for w,t in (("users/auth-methods",None),("recipes/records",K))],[200,200])
sys.exit(not ok)
