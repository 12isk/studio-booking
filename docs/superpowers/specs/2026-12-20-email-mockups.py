import sys,math,io,base64,random
from PIL import Image,ImageDraw
def wave():
    # 64 bars, a playhead crosses once in about 5 s. First and last frames: the whole wave, bright.
    W,H,N=640,72,48; rnd=random.Random(7); n=64
    amp=[max(.1,min(1,(.35+.65*abs(math.sin(i*.21))*abs(math.cos(i*.083+.4)))*(.55+.6*rnd.random()))) for i in range(n)]
    fr=[]
    for f in range(N):
        im=Image.new("P",(W,H),0); im.putpalette([20,20,20,237,237,237,92,92,92]); d=ImageDraw.Draw(im)
        full=f in(0,N-1); pos=(f-1)/(N-3)*(n+6)-3
        for i,a in enumerate(amp):
            near=0 if full else math.exp(-((i-pos)/3)**2)
            h=max(2,round((a*(1+.55*near*math.sin(f*1.3+i))+.18*near)*H/2*.8)); h=min(h,H//2)
            d.rectangle([i*10+3,H//2-h,i*10+6,H//2+h-1],fill=1 if full or i<=pos else 2)
        fr.append(im)
    b=io.BytesIO(); fr[0].save(b,"GIF",save_all=True,append_images=fr[1:],duration=100,transparency=0,disposal=2,optimize=True)
    print("wave",len(b.getvalue()),"bytes"); return "data:image/gif;base64,"+base64.b64encode(b.getvalue()).decode()
WAVE=wave()
S="font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;"; M="font-family:Menlo,Consolas,'Courier New',monospace;"
BG="#eaeae7"; INK="#171717"; I2="#525252"; I3="#6b6b6b"; LINE="#dcdcd7"
REELS='<svg width="24" height="24" viewBox="0 0 20 20" style="vertical-align:-6px;margin-right:8px"><g fill="none" stroke="#171717" stroke-width="1.5"><circle cx="5.5" cy="10" r="4"/><circle cx="14.5" cy="10" r="4"/></g><circle cx="5.5" cy="10" r="1.25"/><circle cx="14.5" cy="10" r="1.25"/></svg>'
def head(platform=False):
    if platform: return f'<tr><td style="padding:0 4px 20px;{S}font-size:19px;line-height:28px;letter-spacing:-.3px;font-weight:500;color:{INK}">{REELS}Studio Booking</td></tr>'
    return f'<tr><td style="padding:0 4px 20px;{S}font-size:19px;line-height:28px;letter-spacing:-.3px;font-weight:500;color:{INK}"><span style="display:inline-block;width:28px;height:28px;line-height:28px;border-radius:8px;background:#8a4b2a;color:#fff;text-align:center;font-size:12px;margin-right:10px;vertical-align:top">AM</span>Akan Music</td></tr>'
def ticket(label,ref,date,time,room,l1,v1,l2,v2,void=False):
    bg="#f7f7f5" if void else "#141414"; fg="#6b6b6b" if void else "#ededed"; mu="#6b6b6b" if void else "#a1a1a6"; dash="#c9c9c3" if void else "#3a3a3a"
    bd=f"border:1px solid {LINE};" if void else ""
    grad="" if void else "background-image:linear-gradient(160deg,#222222 0%,#141414 45%,#0d0d0d 100%);"
    tm=f'<span style="text-decoration:line-through">{time}</span>' if void else time
    n=lambda side: f'<td width="11" style="padding:0;width:11px"><div style="width:11px;height:22px;background:{BG};border-radius:{"0 11px 11px 0" if side=="l" else "11px 0 0 11px"};{(("border:1px solid "+LINE+";border-"+("left" if side=="l" else "right")+":0;margin-"+("left" if side=="l" else "right")+":-1px;box-sizing:border-box;") if void else "")}"></div></td>'
    mid=f'<td style="padding:0 8px"><div style="border-top:1px dashed {dash};height:0"></div></td>' if void else f'<td style="padding:0 9px"><img class="wave" src="{WAVE}" alt="" width="100%" style="display:block;width:100%;height:36px"></td>'
    return f'''<tr><td><table class="tk" width="100%" cellspacing="0" cellpadding="0" style="background-color:{bg};{grad}{bd}border-radius:20px;border-collapse:separate;color:{fg}">
<tr><td colspan="3" style="padding:20px 20px 16px"><table width="100%" cellspacing="0" cellpadding="0"><tr><td style="{S}font-size:13px;color:{mu}">{label}</td><td align="right" style="{M}font-size:13px;color:{mu}">{ref}</td></tr></table>
<div style="{S}font-size:19px;line-height:24px;letter-spacing:-.3px;margin-top:16px">{date}</div><div style="{M}font-size:39px;line-height:42px;letter-spacing:-3px;white-space:nowrap;margin-top:4px">{tm}</div><div style="{S}font-size:15px;color:{mu};margin-top:4px">{room}</div></td></tr>
<tr>{n("l")}{mid}{n("r")}</tr>
<tr><td colspan="3" style="padding:12px 20px 20px"><table width="100%" cellspacing="0" cellpadding="0"><tr><td style="{S}font-size:13px;color:{mu}">{l1}<div style="{M}font-size:19px;letter-spacing:-1.2px;word-spacing:-3px;white-space:nowrap;color:{fg};margin-top:4px">{v1}</div></td><td align="right" style="{S}font-size:13px;color:{mu}">{l2}<div style="{M}font-size:19px;letter-spacing:-1.2px;word-spacing:-3px;white-space:nowrap;color:{fg};margin-top:4px">{v2}</div></td></tr></table></td></tr></table></td></tr>'''
h=lambda t: f'<tr><td class="up" style="padding:24px 4px 0;{S}font-size:24px;line-height:28px;letter-spacing:-.6px;color:{INK}">{t}</td></tr>'
p=lambda t: f'<tr><td class="up" style="padding:8px 4px 0;{S}font-size:15px;line-height:21px;color:{I2}">{t}</td></tr>'
btn=lambda t: f'<tr><td style="padding:20px 4px 0"><a style="display:block;text-align:center;padding:15px 20px;background:{INK};color:#fff;border-radius:999px;{S}font-size:15px">{t}</a></td></tr>'
foot=lambda t: f'<tr><td style="padding:28px 4px 0"><div style="border-top:1px solid {LINE};padding-top:16px;{S}font-size:13px;line-height:20px;color:{I3}">{t}</div></td></tr>'
F=foot("Akan Music · Cocody, Abidjan<br>Répondez à cet e-mail pour écrire au studio")
P=foot("Studio Booking · studio.12isk.xyz")
def card(rows): return f'<tr><td style="padding-top:16px"><table width="100%" cellspacing="0" cellpadding="0" style="background:#fff;border-radius:16px;border-collapse:separate;padding:4px 20px">{rows}</table></td></tr>'
def row(a,b,last=False,mono=True): 
    bb="" if last else "border-bottom:1px solid #eeeeeb;"
    return f'<tr><td style="{bb}padding:14px 0;{S}font-size:15px;color:{I2}">{a}</td><td align="right" style="{bb}padding:14px 0;{M if mono else S}font-size:{"19px;word-spacing:-1px;letter-spacing:-.8" if mono else 15}px;color:{INK};white-space:nowrap">{b}</td></tr>'
def sess(t,who,what,last=False,flag=""):
    bb="" if last else "border-bottom:1px solid #eeeeeb;"
    return f'<tr><td valign="top" style="{bb}padding:14px 16px 14px 0;{M}font-size:19px;letter-spacing:-1.4px;white-space:nowrap">{t}</td><td style="{bb}padding:14px 0;{S}font-size:15px;color:{INK}">{who}<div style="font-size:13px;color:{I3};margin-top:4px">{what}{flag}</div></td></tr>'
D="Samedi 9 janvier"; T="14:00–18:00"; R="K7P2M9QX"
mails=[
("Client · acompte à verser","Akan Music · Acompte à verser pour "+R, head()+ticket("Créneau bloqué",R,D,T,"Studio A","Acompte à verser","15 000 F CFA","Avant","15:40")+h("Envoyez l'acompte pour confirmer")+p(f"Indiquez la référence <span style='{M}color:{INK}'>{R}</span> en motif. Le studio confirme dès réception.")+card(row("Wave","07 00 00 00 00")+row("Orange Money","07 00 00 00 00",True))+p("Sans paiement avant 15:40, le créneau est libéré.")+F),
("Client · session confirmée","Akan Music · Session confirmée ("+R+")", head()+ticket("Confirmée",R,D,T,"Studio A","Acompte payé","15 000 F CFA","À régler au studio","35 000 F CFA")+h("Votre session est confirmée")+p("Nous avons bien reçu votre acompte. Le reste est à régler au studio.")+btn("Voir ma réservation")+F),
("Client · rappel 2 h avant","Votre session commence dans 2 h", head()+ticket("Aujourd'hui",R,D,T,"Studio A","Acompte payé","15 000 F CFA","À régler au studio","35 000 F CFA")+h("Votre session commence dans 2 h")+p("Le studio vous attend à Cocody, Abidjan.")+btn("Voir ma réservation")+F),
("Client · annulée par le studio","Akan Music · Votre session est annulée ("+R+")", head()+ticket("Annulée",R,D,T,"Studio A","Acompte","15 000 F CFA","À rembourser","15 000 F CFA",True)+h("Le studio a annulé votre session")+p("Motif : panne de climatisation en cabine.")+p("Votre acompte de 15 000 F CFA vous sera remboursé par le studio.")+F),
("Studio · demande à valider","Demande à valider "+R, head(True)+ticket("À valider",R,D,T,"Studio A","Acompte payé","15 000 F CFA","Total","50 000 F CFA")+h("Awa Koné demande ce créneau")+p("Son acompte est payé par carte. Sans réponse à temps, la demande est annulée et l'acompte remboursé.")+card(row("Téléphone","07 00 00 00 00",True))+btn("Répondre à la demande")+P),
("Studio · sessions de demain","Demain, 3 sessions · Akan Music", head(True)+h("3 sessions demain")+p("Samedi 9 janvier, Akan Music")+card(sess("10:00–12:00","Yao Kouassi","Studio B")+sess("14:00–18:00","Awa Koné","Studio A")+sess("20:00–23:00","Marc Aka","Studio A",True,f"<span style='color:#b93d14'> · À valider</span>"))+btn("Ouvrir le calendrier")+P),
("Client · code de connexion","Akan Music · Votre code : 482913", head()+h("Votre code")+card(f'<tr><td align="center" style="padding:24px 0;{M}font-size:39px;letter-spacing:2px;color:{INK}">482913</td></tr>')+p("Saisissez-le pour retrouver vos réservations. Il est valable 10 minutes.")+p("Vous n'avez rien demandé ? Ignorez cet e-mail.")+F),
("Supabase · mot de passe","Choisissez un nouveau mot de passe", head(True)+h("Choisissez un nouveau mot de passe")+p("Ouvrez ce lien dans le navigateur où vous l'avez demandé. Il ne fonctionne qu'une fois.")+btn("Choisir mon mot de passe")+p("Vous n'avez rien demandé ? Ignorez cet e-mail, votre mot de passe ne change pas.")+P),
]
mails=[(a,s_,b.replace("e-mail","e\u2011mail")) for a,s_,b in mails]
out="".join(f'<figure><figcaption><b>{a}</b><br>{s}</figcaption><div class="m"><table width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto">{b}</table></div></figure>' for a,s,b in mails)
open(sys.argv[1],"w",encoding="utf8").write(f'''<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Maquettes des e-mails</title><style>body{{margin:0;padding:32px;background:#fff;{S}color:{INK}}}main{{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,375px),1fr));gap:40px 24px;max-width:1640px;margin:auto}}figure{{margin:0}}figcaption{{font-size:13px;line-height:20px;color:{I3};margin-bottom:12px}}b{{font-weight:500;color:{INK}}}.m{{background:{BG};border-radius:12px;padding:28px 20px 32px}}#r{{position:sticky;top:12px;z-index:1;display:block;margin:0 0 24px auto;padding:12px 20px;border:0;border-radius:999px;background:{INK};color:#fff;{S}font-size:14px;cursor:pointer}}
@media (prefers-reduced-motion:no-preference){{.tk{{animation:tk .9s cubic-bezier(.16,1,.3,1) both}}.up{{animation:up .7s cubic-bezier(.16,1,.3,1) .25s both}}}}@keyframes tk{{from{{opacity:0;transform:translateY(28px) rotate(-1.2deg)}}}}@keyframes up{{from{{opacity:0;transform:translateY(14px)}}}}</style><button id="r">Rejouer le mouvement</button><main>{out}</main><script>
r.onclick=async()=>{{const w=[...document.querySelectorAll('.wave')],b=await(await fetch(w[0].dataset.o??=w[0].src)).blob();w.forEach(i=>i.src=URL.createObjectURL(b));document.querySelectorAll('.tk,.up').forEach(e=>{{e.style.animation='none';e.offsetWidth;e.style.animation=''}})}}</script></html>''')
