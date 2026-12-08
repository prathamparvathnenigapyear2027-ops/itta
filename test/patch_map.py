# Adds the real Geoapify street map under the stamps. Each replacement must match exactly once.
import sys
p = sys.argv[1]
s = open(p, encoding='utf-8').read()

def rep(old, new):
    global s
    n = s.count(old)
    if n != 1:
        sys.exit(f'expected 1 match, got {n}: {old[:80]!r}')
    s = s.replace(old, new)

# map credit (required by OpenStreetMap and Geoapify)
rep('.mctl{position:absolute;right:12px;top:12px;display:grid;gap:8px}',
    '.mctl{position:absolute;right:12px;top:12px;display:grid;gap:8px}\n'
    '.mattr{position:absolute;left:8px;top:8px;font-size:10.5px;font-weight:700;color:#6B6158;background:rgba(250,247,241,.82);border-radius:8px;padding:2px 7px;pointer-events:auto}\n'
    '.mattr a{color:inherit}\n'
    '#map .tiles{mix-blend-mode:multiply}\n'
    '#map .tiles image{opacity:0;transition:opacity .25s}#map .tiles image.ok{opacity:1}')
rep('<div class="coach" id="coach" hidden></div>',
    '<div class="coach" id="coach" hidden></div>\n'
    '        <div class="mattr" id="mAttr" hidden>© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · <a href="https://www.geoapify.com/" target="_blank" rel="noopener">Geoapify</a></div>')

# three layers: paper base, real tiles, stamps
rep("if(!mBase){svg.innerHTML='<g></g><g></g>';mBase=svg.firstChild;mDyn=svg.lastChild}\n"
    "  if(baseKey!==S.city){mBase.innerHTML=BASE;baseKey=S.city;dynDirty=true}",
    "if(!mBase){svg.innerHTML='<g></g><g class=\"tiles\"></g><g></g>';mBase=svg.firstChild;mTiles=mBase.nextSibling;mDyn=svg.lastChild}\n"
    "  if(baseKey!==S.city){mBase.innerHTML=tilesOK?TILE_BG:BASE;baseKey=S.city;dynDirty=true;mTiles.innerHTML='';tileKey=''}")
rep("svg.setAttribute('viewBox',`${vb.x} ${vb.y} ${vb.w} ${vb.h}`);\n",
    "svg.setAttribute('viewBox',`${vb.x} ${vb.y} ${vb.w} ${vb.h}`);if(tilesOn)drawTiles();\n")

# real map tiles, placed in the app's own coordinates (each tile's corners land exactly)
rep("const pulses=[];",
    "/* ---------- real street map (Geoapify tiles through /api/tile) ---------- */\n"
    "const TILE_BG='<rect x=\"-30000\" y=\"-30000\" width=\"60000\" height=\"60000\" fill=\"#F3E7D6\"/>';\n"
    "let mTiles=null,tileKey='',tilesOK=false,tilesOn=location.protocol.startsWith('http'),tileFails=0;\n"
    "const t2lon=(x,z)=>x/2**z*360-180,t2lat=(y,z)=>{const n=Math.PI-2*Math.PI*y/2**z;return 180/Math.PI*Math.atan(Math.sinh(n))};\n"
    "const lon2t=(lng,z)=>(lng+180)/360*2**z,lat2t=(lat,z)=>{const r=Math.max(-85,Math.min(85,lat))*Math.PI/180;return(1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*2**z};\n"
    "function tileReady(im){im.classList.add('ok');if(tilesOK)return;tilesOK=true;mBase.innerHTML=TILE_BG;$('mAttr').hidden=false;dynDirty=true;schedule()}\n"
    "function drawTiles(){const r=svg.getBoundingClientRect();if(!r.width||!mTiles)return;\n"
    "  const mpp=vb.w*UPM/r.width;const z=Math.max(3,Math.min(18,Math.round(Math.log2(156543.03*Math.cos(C0.lat*Math.PI/180)/mpp))));\n"
    "  const [la0,lo0]=U(vb.x,vb.y),[la1,lo1]=U(vb.x+vb.w,vb.y+vb.h),x0=Math.floor(lon2t(lo0,z)),x1=Math.floor(lon2t(lo1,z)),y0=Math.floor(lat2t(la0,z)),y1=Math.floor(lat2t(la1,z));\n"
    "  if((x1-x0+1)*(y1-y0+1)>90)return;const key=[S.city,z,x0,x1,y0,y1].join('|');if(key===tileKey)return;tileKey=key;\n"
    "  const n=2**z,want=new Map();for(let x=x0;x<=x1;x++)for(let y=Math.max(0,y0);y<=Math.min(n-1,y1);y++)want.set(z+'/'+(((x%n)+n)%n)+'/'+y,[x,y]);\n"
    "  for(const el of [...mTiles.children]){const k=el.dataset.k;if(want.has(k)){want.delete(k);continue}\n"
    "    if(el.dataset.z==z)el.remove();else if(!el.dataset.old){el.dataset.old=1;setTimeout(()=>el.remove(),1500)}}\n"
    "  for(const [k,[x,y]] of want){const [ax,ay]=P(t2lat(y,z),t2lon(x,z)),[bx,by]=P(t2lat(y+1,z),t2lon(x+1,z)),im=document.createElementNS('http://www.w3.org/2000/svg','image');\n"
    "    im.dataset.k=k;im.dataset.z=z;im.setAttribute('x',ax);im.setAttribute('y',ay);im.setAttribute('width',bx-ax+.6);im.setAttribute('height',by-ay+.6);im.setAttribute('preserveAspectRatio','none');\n"
    "    im.onload=()=>{tileFails=0;tileReady(im)};im.onerror=()=>{im.remove();if(++tileFails>12&&!tilesOK)tilesOn=false};im.setAttribute('href','/api/tile/'+k);mTiles.appendChild(im)}}\n"
    "const pulses=[];")

# the real map has its own place names
rep("const labels=LABELS.map(", "const labels=tilesOK?'':LABELS.map(")

# show the map credit only on the map tab
rep("['map','rbar'].forEach(i=>$(i).style.visibility=v==='map'?'visible':'hidden');",
    "['map','rbar','mAttr'].forEach(i=>$(i).style.visibility=v==='map'?'visible':'hidden');")

open(p, 'w', encoding='utf-8').write(s)
print('map patched')
