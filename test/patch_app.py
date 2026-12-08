# Applies the web (Netlify) changes to the v1.8 app. Each replacement must match exactly once.
import sys
p = sys.argv[1]
s = open(p, encoding='utf-8').read()

def rep(old, new):
    global s
    n = s.count(old)
    if n != 1:
        sys.exit(f'expected 1 match, got {n}: {old[:80]!r}')
    s = s.replace(old, new)

# head: title, PWA bits, the bridge script
rep('<title>Itta! App v1.8</title>', '<title>Itta!</title>')
rep('<link rel="preconnect" href="https://fonts.googleapis.com">',
    '<meta name="theme-color" content="#D85A4B">\n<link rel="manifest" href="/manifest.webmanifest">\n<link rel="icon" href="/icon.svg" type="image/svg+xml">\n<link rel="apple-touch-icon" href="/icon-192.png">\n<meta name="apple-mobile-web-app-capable" content="yes">\n<link rel="preconnect" href="https://fonts.googleapis.com">')
rep('</style>\n</head>', '</style>\n<script src="/cloud.js"></script>\n</head>')

# login screen: move an account from another device
rep('<button class="btn lite" id="lgRetry" hidden>Try again</button>',
    '<button class="btn lite" id="lgRetry" hidden>Try again</button>\n'
    '        <form id="lgMoveF" hidden><label class="f" for="lgCode">Device code from your other phone or laptop</label><input class="f" id="lgCode" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Profile › Use Itta! on another device"><div class="msg" id="lgCodeMsg" role="status"></div><button class="btn" type="submit">Use this account</button></form>\n'
    '        <button class="link" id="lgMove">I already have an account on another device</button>')

# saving also backs your book up to the cloud
rep("if(typeof schedulePub==='function')schedulePub()}",
    "if(typeof schedulePub==='function')schedulePub();if(typeof scheduleVault==='function')scheduleVault()}")

# removed stamps stay removed when books are merged across devices
rep("()=>{S.ghosts=S.ghosts.filter(x=>x!==cur);",
    "()=>{(S.removed=S.removed||{})[cur.id]=Date.now();S.ghosts=S.ghosts.filter(x=>x!==cur);")

# typed place names: local list first, then Geoapify
rep("const findArea=n=>{const q=n.toLowerCase();return cityPlaces().find(p=>q.includes(p.n.toLowerCase())||p.n.toLowerCase().includes(q))||null};",
    "const findArea=n=>{const q=n.toLowerCase();return cityPlaces().find(p=>q.includes(p.n.toLowerCase())||p.n.toLowerCase().includes(q))||null};\n"
    "async function findPlace(n){const k=findArea(n);if(k)return k;if(!window.ittaGeo)return null;const g=await window.ittaGeo(`${n}, ${CITY.name}, ${CITY.country}`,C0.lat,C0.lng);if(!g||dist(g.lat,g.lng,C0.lat,C0.lng)>60000)return null;return{n:g.name,lat:g.lat,lng:g.lng,area:g.area||g.name}}")
rep("$('kPinBtn').onclick=()=>{if(!cur)return;const n=$('kPlace').value.trim(),k=n&&findArea(n);if(!n)",
    "$('kPinBtn').onclick=async()=>{if(!cur)return;const n=$('kPlace').value.trim();if(n)$('kMsg').textContent='Looking it up…';const k=n&&await findPlace(n);if(!n)")
rep("Object.assign(cur,{lat:k.lat,lng:k.lng,known:true,area:k.n});",
    "Object.assign(cur,{lat:k.lat,lng:k.lng,known:true,area:k.area||k.n});")
rep("$('useTyped').onclick=lock(()=>{if(!pending)return;const n=$('typeName').value.trim();if(!n){$('typeMsg').textContent='Type a place name or area first.';return}\n  const k=findArea(n);",
    "$('useTyped').onclick=lock(async()=>{if(!pending)return;const n=$('typeName').value.trim();if(!n){$('typeMsg').textContent='Type a place name or area first.';return}\n  $('typeMsg').textContent='Looking it up…';const k=await findPlace(n);$('typeMsg').textContent='';")

# AI finder: send the fields, the server builds the prompt
rep("const o={modelTier:shot?'default':'quick',signal:ac.signal};",
    "const o={modelTier:shot?'default':'quick',signal:ac.signal,fields:{link,cap:cap.slice(0,800),city:CITY.name,country:CITY.country}};")
rep("'Couldn’t reach the AI. Try an example reel.'", "'Couldn’t reach the place finder. Type the place, or try an example reel.'")

# account wording: device accounts instead of Claude login
rep("L.textContent=!window.claude?'Accounts aren’t available here':!UC||!ME?'Sign in to Claude to create an account':'Accounts couldn’t connect';Sb.textContent=!window.claude?'Open Itta! from its Claude link, signed in, to make an account and add friends. You can still collect stamps on this device.':!UC||!ME?'Accounts use your Claude login. Sign in, then tap Try again.':'The account service didn’t answer. Check your connection and tap Try again.';",
    "L.textContent='Accounts couldn’t connect';Sb.textContent='The Itta! server didn’t answer. Check your connection and tap Try again. You can still collect stamps on this device.';")
rep("L.textContent=me?.name?`Signed in with Claude as ${me.name}`:'Signed in with Claude';",
    "L.textContent='Your Itta! account';")
rep("Sb.textContent='Welcome back. Your stamps and friends are waiting.';",
    "Sb.textContent='Welcome back. Your stamps, books and friends are waiting.';")
rep("'Create a profile with your Claude account to add friends, see their stamps and send them places.':'Open Itta! in Claude, signed in, to add friends. Everything else works on this device.'",
    "'Create a free profile to add friends, see their stamps, send them places and keep your books in the cloud.':'Can’t reach the Itta! server right now. Everything else works on this device.'")
rep("'Your stamps stay on this device. Sign back in any time with your Claude account.'",
    "'Your stamps stay on this device. Sign back in here any time, or on another device with your device code.'")

# cloud backup of your books + restore on another device
rep("  await resolvePeople();loginRender();\n  if(S.acct&&DB&&ME)startSocial();\n}",
    "  await resolvePeople();loginRender();\n  if(S.acct&&DB&&ME){await pullVault();startSocial()}\n}\n"
    "let vaultT=0,lastVault='';\n"
    "const vaultBody=()=>({ghosts:S.ghosts,collections:S.collections,favs:S.favs||{},ach:S.ach||{},removed:S.removed||{},gotSends:S.gotSends||{},ignored:S.ignored||{},sentCount:S.sentCount||0,city:S.city,tripStart:S.tripStart,walked:S.walked||0,onboarded:S.onboarded,showIdeas:S.showIdeas});\n"
    "function scheduleVault(now){if(!(DB&&ME&&S.acct))return;clearTimeout(vaultT);vaultT=setTimeout(async()=>{const s=vaultBody(),js=JSON.stringify(s);if(js===lastVault)return;try{await DB.doc('vault/'+ME).set({s,at:Date.now()});lastVault=js}catch(_){}},now?50:3000)}\n"
    "async function pullVault(){if(!(DB&&ME&&S.acct))return;let v=null;try{const d=await DB.doc('vault/'+ME).get();v=d.exists?d.data().s:null}catch(_){return}if(!v||!Array.isArray(v.ghosts)){scheduleVault(true);return}\n"
    "  const rm={...(v.removed||{}),...(S.removed||{})},m=new Map();S.removed=rm;\n"
    "  for(const g of [...v.ghosts,...S.ghosts]){if(!g||!g.id||rm[g.id])continue;const o=m.get(g.id);if(!o||(g.visited&&!o.visited))m.set(g.id,g)}\n"
    "  S.ghosts=[...m.values()].sort((a,b)=>(a.savedAt||0)-(b.savedAt||0));if(S.ghosts.length&&(S.coach||0)<2)S.coach=2;\n"
    "  const cs=new Map();for(const c of [...(v.collections||[]),...S.collections])if(c&&c.id)cs.set(c.id,c);S.collections=[...cs.values()];\n"
    "  for(const k of ['favs','ach','gotSends','ignored'])S[k]={...(v[k]||{}),...(S[k]||{})};S.sentCount=Math.max(S.sentCount||0,v.sentCount||0);\n"
    "  if(!S.city&&v.city&&CITIES[v.city]){S.city=v.city;S.tripStart=v.tripStart||S.tripStart;S.walked=v.walked||0}\n"
    "  if(!S.onboarded&&v.onboarded&&S.city)S.onboarded=true;\n"
    "  if(S.city){setCity();if($('home').classList.contains('on'))renderAll()}save();scheduleVault(true)}")
rep("$('lgBack').onclick=lock(()=>{if(!REMOTE)return;S.acct={uid:ME,...REMOTE};S.localOnly=false;save();startSocial();schedulePub(true);proceedAfterLogin()},800);",
    "$('lgBack').onclick=lock(async()=>{if(!REMOTE)return;S.acct={uid:ME,...REMOTE};S.localOnly=false;save();$('lgBack').textContent='Loading your books…';await pullVault();startSocial();schedulePub(true);proceedAfterLogin()},800);\n"
    "$('lgMove').onclick=()=>{const f=$('lgMoveF');f.hidden=!f.hidden;if(!f.hidden)setTimeout(()=>{try{$('lgCode').focus({preventScroll:true})}catch(_){}},60)};\n"
    "$('lgMoveF').addEventListener('submit',e=>{e.preventDefault();const v=$('lgCode').value.trim();if(!window.ittaDevice||!window.ittaDevice.adopt(v)){$('lgCodeMsg').textContent='That code doesn’t look right. Copy it again from your other device.';return}$('lgCodeMsg').className='msg ok';$('lgCodeMsg').textContent='Got it. Opening your account…';flush();setTimeout(()=>location.reload(),400)});")
rep("$('lgForm').addEventListener('submit',lock(async e=>{",
    "$('lgForm').addEventListener('submit',lock(async e=>{lastVault='';")

# settings: device code
rep("  if(S.acct){const so=setRow('Sign out on this device',",
    "  if(S.acct&&window.ittaDevice){const dc=setRow('Use Itta! on another device','Copy your private device code, then paste it on the other device’s welcome screen','button');dc.onclick=async()=>{try{await navigator.clipboard.writeText(window.ittaDevice.code());toast('Device code copied. Keep it private.')}catch(_){ask('Your device code','Keep it private: anyone with it can use your account.','Done',()=>{},{note:true,value:window.ittaDevice.code(),no:'Close'})}};set.appendChild(dc)}\n"
    "  if(S.acct){const so=setRow('Sign out on this device',")

# delete also removes the cloud backup
rep("['profiles','pub','links','sends','reactions'].map(c=>DB.doc(c+'/'+ME).delete())",
    "['profiles','pub','links','sends','reactions','vault'].map(c=>DB.doc(c+'/'+ME).delete())")

# side panel note
rep('Location works wherever the browser allows it; otherwise check in with "I\'m here".</p>',
    'Location works wherever the browser allows it; otherwise check in with "I\'m here". Add it to your home screen to use it like an app.</p>')

open(p, 'w', encoding='utf-8').write(s)
print('patched')
