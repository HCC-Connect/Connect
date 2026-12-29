/* Field scout geo helpers: parse boundary files, simplify, measure, draw. */
window.Geo=(()=>{
const R=Math.PI/180;
const load=(src,g)=>window[g]?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>no(new Error('Could not load a helper library — check your connection'));document.head.append(s)});
const LIB={zip:['https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js','JSZip'],proj:['https://cdnjs.cloudflare.com/ajax/libs/proj4js/2.9.0/proj4.js','proj4']};

/* ---- measuring ---- */
const kx=lat=>111320*Math.cos(lat*R),KY=110540;
function signed(r){const lat0=r[0][1],k=kx(lat0);let s=0;for(let i=0,j=r.length-1;i<r.length;j=i++)s+=(r[j][0]*k)*(r[i][1]*KY)-(r[i][0]*k)*(r[j][1]*KY);return s/2}
const acres=polys=>polys.reduce((t,p)=>t+p.reduce((a,r,i)=>a+(i?-1:1)*Math.abs(signed(r)),0),0)/4046.856;
function inside(pt,r){let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const[xi,yi]=r[i],[xj,yj]=r[j];if((yi>pt[1])!==(yj>pt[1])&&pt[0]<(xj-xi)*(pt[1]-yi)/(yj-yi)+xi)c=!c}return c}
function centroid(polys){const r=polys[0]?.[0]||[];if(!r.length)return null;let x=0,y=0;r.forEach(c=>{x+=c[0];y+=c[1]});return[x/r.length,y/r.length]}
function simplify(r,tol=1){
  if(r.length<6)return r;const k=kx(r[0][1]),P=r.map(([x,y])=>[x*k,y*KY]),keep=new Uint8Array(r.length);keep[0]=keep[r.length-1]=1;const st=[[0,r.length-1]];
  while(st.length){const[i,j]=st.pop();const[x1,y1]=P[i],[x2,y2]=P[j],dx=x2-x1,dy=y2-y1,L=Math.hypot(dx,dy);let md=0,mi=-1;
    for(let q=i+1;q<j;q++){const d=L<1e-6?Math.hypot(P[q][0]-x1,P[q][1]-y1):Math.abs(dy*P[q][0]-dx*P[q][1]+x2*y1-y2*x1)/L;if(d>md){md=d;mi=q}}
    if(md>tol){keep[mi]=1;st.push([i,mi],[mi,j])}}
  return r.filter((_,q)=>keep[q]);
}
const rnd=c=>[+c[0].toFixed(6),+c[1].toFixed(6)];
function clean(polys){
  let tol=1,out;
  do{out=polys.map(p=>p.map(r=>{let s=simplify(r,tol).map(rnd);if(s.length&&(s[0][0]!==s.at(-1)[0]||s[0][1]!==s.at(-1)[1]))s.push(s[0]);return s}).filter(r=>r.length>=4)).filter(p=>p.length);tol*=2}
  while(out.flat(2).length>4000&&tol<64);
  return out;
}
/* group loose rings (shapefile) into polygons by orientation and containment */
function group(rings){
  const outer=[],holes=[];rings.filter(r=>r.length>=3).forEach(r=>(signed(r)<0?outer:holes).push(r));
  if(!outer.length)return holes.map(r=>[r]);
  const polys=outer.map(r=>[r]);
  holes.forEach(h=>{const p=polys.find(p=>inside(h[0],p[0]));p?p.push(h):polys.push([h])});
  return polys;
}

/* ---- parsers: every feature becomes {name,props,polys?,line?,pt?} with [lon,lat] coords ---- */
function parseShp(buf){
  const dv=new DataView(buf),out=[];let p=100;
  while(p+8<=buf.byteLength){
    const len=dv.getInt32(p+4)*2,s=p+8;if(s+4>buf.byteLength)break;const t=dv.getInt32(s,true);
    if(t===1||t===11||t===21)out.push({pt:[dv.getFloat64(s+4,true),dv.getFloat64(s+12,true)]});
    else if([3,5,13,15,23,25].includes(t)){
      const np=dv.getInt32(s+36,true),n=dv.getInt32(s+40,true),parts=[];for(let i=0;i<np;i++)parts.push(dv.getInt32(s+44+i*4,true));
      const pb=s+44+np*4,rings=parts.map((a,i)=>{const b=i<np-1?parts[i+1]:n,r=[];for(let j=a;j<b;j++)r.push([dv.getFloat64(pb+j*16,true),dv.getFloat64(pb+j*16+8,true)]);return r});
      out.push(t%10===5?{rings}:{line:rings.flat()});
    }else if(t===8||t===18||t===28){const n=dv.getInt32(s+36,true);for(let j=0;j<n;j++)out.push({pt:[dv.getFloat64(s+40+j*16,true),dv.getFloat64(s+48+j*16,true)]})}
    else out.push({});
    p=s+len;
  }
  return out;
}
function parseDbf(buf){
  const dv=new DataView(buf),n=dv.getUint32(4,true),hl=dv.getUint16(8,true),rl=dv.getUint16(10,true),flds=[];
  let td;try{td=new TextDecoder('utf-8',{fatal:true})}catch{td=null}const lat=new TextDecoder('latin1');
  const dec=b=>{try{return td?td.decode(b):lat.decode(b)}catch{return lat.decode(b)}};
  for(let o=32;o<hl-1&&dv.getUint8(o)!==13;o+=32){const nm=new Uint8Array(buf,o,11);flds.push({name:lat.decode(nm).replace(/\0.*$/s,'').trim(),len:dv.getUint8(o+16)})}
  const rows=[];
  for(let i=0;i<n;i++){let o=hl+i*rl+1;const r={};for(const f of flds){r[f.name]=dec(new Uint8Array(buf,o,f.len)).replace(/\0/g,'').trim();o+=f.len}rows.push(r)}
  return rows;
}
async function shapefile(shp,dbf,prj,base){
  const geo=parseShp(shp),rows=dbf?parseDbf(dbf):[];
  let tf=null;
  if(prj&&/PROJCS/i.test(prj)){await load(...LIB.proj);const c=window.proj4(prj,'EPSG:4326');tf=xy=>c.forward([xy[0],xy[1]])}
  const T=a=>tf?a.map(tf):a;
  return geo.map((g,i)=>{const props=rows[i]||{},name=guess(props).field||(geo.length>1?`${base} ${i+1}`:base);
    if(g.rings)return{name,props,polys:group(g.rings.map(T))};if(g.line)return{name,props,line:T(g.line)};if(g.pt)return{name,props,pt:T([g.pt])[0]};return null}).filter(Boolean);
}
const xml=t=>new DOMParser().parseFromString(t,'application/xml');
const cc=t=>(t||'').trim().split(/\s+/).map(s=>s.split(',').map(Number)).filter(c=>c.length>=2&&isFinite(c[0])&&isFinite(c[1])).map(c=>[c[0],c[1]]);
const tag=(el,n)=>[...el.getElementsByTagName(n)];
const kids=(el,n)=>[...el.children].filter(c=>c.localName===n);
function kml(text){
  const d=xml(text),out=[];
  tag(d,'Placemark').forEach((pm,i)=>{
    const name=kids(pm,'name')[0]?.textContent.trim()||`Shape ${i+1}`,props={};tag(pm,'Data').forEach(x=>props[x.getAttribute('name')]=x.textContent.trim());tag(pm,'SimpleData').forEach(x=>props[x.getAttribute('name')]=x.textContent.trim());
    const polys=tag(pm,'Polygon').map(pg=>[...tag(pg,'outerBoundaryIs'),...tag(pg,'innerBoundaryIs')].map(b=>cc(tag(b,'coordinates')[0]?.textContent)).filter(r=>r.length>2)).filter(p=>p.length);
    if(polys.length){out.push({name,props,polys});return}
    const line=[...tag(pm,'LineString').flatMap(l=>cc(tag(l,'coordinates')[0]?.textContent)),...tag(pm,'coord').map(c=>c.textContent.trim().split(/\s+/).map(Number)).filter(c=>c.length>=2).map(c=>[c[0],c[1]])];
    if(line.length>2){out.push({name,props,line});return}
    const pt=cc(tag(pm,'Point')[0]?.getElementsByTagName('coordinates')[0]?.textContent)[0];if(pt)out.push({name,props,pt});
  });
  return out;
}
function gpx(text){
  const d=xml(text),out=[],ll=p=>[+p.getAttribute('lon'),+p.getAttribute('lat')];
  tag(d,'trk').forEach((t,i)=>{const line=tag(t,'trkpt').map(ll);if(line.length>2)out.push({name:kids(t,'name')[0]?.textContent.trim()||`Track ${i+1}`,props:{},line})});
  tag(d,'rte').forEach((t,i)=>{const line=tag(t,'rtept').map(ll);if(line.length>2)out.push({name:kids(t,'name')[0]?.textContent.trim()||`Route ${i+1}`,props:{},line})});
  tag(d,'wpt').forEach((w,i)=>out.push({name:kids(w,'name')[0]?.textContent.trim()||`Point ${i+1}`,props:{},pt:ll(w)}));
  return out;
}
function geojson(o){
  const fs=o.type==='FeatureCollection'?o.features:o.type==='Feature'?[o]:[{type:'Feature',geometry:o,properties:{}}],out=[];
  fs.forEach((f,i)=>{const g=f.geometry||{},props=f.properties||{},name=guess(props).field||`Shape ${i+1}`,c=g.coordinates;
    if(g.type==='Polygon')out.push({name,props,polys:[c.map(r=>r.map(p=>[p[0],p[1]]))]});
    else if(g.type==='MultiPolygon')out.push({name,props,polys:c.map(p=>p.map(r=>r.map(q=>[q[0],q[1]])))});
    else if(g.type==='LineString')out.push({name,props,line:c.map(p=>[p[0],p[1]])});
    else if(g.type==='MultiLineString')out.push({name,props,line:c.flat().map(p=>[p[0],p[1]])});
    else if(g.type==='Point')out.push({name,props,pt:[c[0],c[1]]});
    else if(g.type==='MultiPoint')c.forEach((p,j)=>out.push({name:`${name} ${j+1}`,props,pt:[p[0],p[1]]}));
  });
  return out;
}
const ext=n=>(n.match(/\.([^.]+)$/)?.[1]||'').toLowerCase();
const stem=n=>n.split('/').pop().replace(/\.[^.]+$/,'');
async function read(files){
  files=[...files];const out=[],byExt=e=>files.filter(f=>ext(f.name)===e);
  for(const f of files){
    const e=ext(f.name);
    if(e==='kml')out.push(...kml(await f.text()));
    else if(e==='gpx')out.push(...gpx(await f.text()));
    else if(e==='geojson'||e==='json')out.push(...geojson(JSON.parse(await f.text())));
    else if(e==='zip'||e==='kmz'){
      await load(...LIB.zip);const z=await window.JSZip.loadAsync(await f.arrayBuffer()),names=Object.keys(z.files).filter(n=>!z.files[n].dir&&!n.includes('__MACOSX'));
      for(const n of names.filter(n=>ext(n)==='kml'))out.push(...kml(await z.file(n).async('string')));
      for(const n of names.filter(n=>ext(n)==='gpx'))out.push(...gpx(await z.file(n).async('string')));
      for(const n of names.filter(n=>ext(n)==='geojson'))out.push(...geojson(JSON.parse(await z.file(n).async('string'))));
      for(const n of names.filter(n=>ext(n)==='shp')){const b=n.slice(0,-4),find=x=>names.find(m=>m.toLowerCase()===(b+'.'+x).toLowerCase());
        const dbf=find('dbf'),prj=find('prj');
        out.push(...await shapefile(await z.file(n).async('arraybuffer'),dbf?await z.file(dbf).async('arraybuffer'):null,prj?await z.file(prj).async('string'):null,stem(n)))}
    }
  }
  for(const s of byExt('shp')){const b=stem(s.name).toLowerCase(),m=e=>files.find(f=>ext(f.name)===e&&stem(f.name).toLowerCase()===b);
    out.push(...await shapefile(await s.arrayBuffer(),m('dbf')?await m('dbf').arrayBuffer():null,m('prj')?await m('prj').text():null,stem(s.name)))}
  if(!files.some(f=>['kml','gpx','geojson','json','zip','kmz','shp'].includes(ext(f.name))))throw new Error(byExt('dbf').length||byExt('prj').length?'Select the .shp file too (along with its .dbf and .prj), or pick the zipped shapefile.':'Use a shapefile (.zip, or .shp with its .dbf and .prj), KML/KMZ, GPX or GeoJSON file.');
  const all=out.flatMap(f=>[...(f.polys||[]).flat(2),...(f.line||[]),...(f.pt?[f.pt]:[])]);
  if(all.some(c=>!(Math.abs(c[0])<=180&&Math.abs(c[1])<=90)))throw new Error('These coordinates are not latitude/longitude and the file has no projection (.prj). Re-export it in WGS 84 (lat/long), or include the .prj file.');
  return out;
}
/* area shapes: polygons as-is; a driven track is closed into a polygon */
const areaOf=f=>f.polys?clean(f.polys):f.line&&f.line.length>3?clean([[[...f.line,f.line[0]]]]):null;
function guess(p){
  const k=Object.keys(p||{}),v=re=>{const key=k.find(x=>re.test(x)&&String(p[x]).trim());return key?String(p[key]).trim():''};
  return{field:v(/^(field|field_?na?me?|fld_?name|fieldname|name)$/i)||v(/field(?!.*id)/i),farm:v(/^farm(_?na?me?)?$/i)||v(/farm(?!.*id)/i),grower:v(/^(client|grower|owner|customer)(_?na?me?)?$/i)||v(/(client|grower)(?!.*id)/i)};
}

/* ---- drawing ---- */
function frame(pts,P=50){
  let a=Infinity,b=-Infinity,c=Infinity,d=-Infinity;for(const[x,y]of pts){a=Math.min(a,x);b=Math.max(b,x);c=Math.min(c,y);d=Math.max(d,y)}
  const lat0=(c+d)/2,k=kx(lat0);let w=(b-a)*k,h=(d-c)*KY;const min=250;
  if(w<min){const e=(min-w)/2/k;a-=e;b+=e;w=min}if(h<min){const e=(min-h)/2/KY;c-=e;d+=e;h=min}
  const W=1000,H=Math.round(Math.min(900,Math.max(420,W*h/w))),s=Math.min((W-2*P)/w,(H-2*P)/h),ox=(W-w*s)/2,oy=(H-h*s)/2;
  return{W,H,m:1/s,xy:([x,y])=>[ox+(x-a)*k*s,H-oy-(y-c)*KY*s],ll:(X,Y)=>[a+(X-ox)/s/k,c+(H-oy-Y)/s/KY]};
}
const E=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// opt.imagery: draw over aerial imagery, zoomed out so the land around the field shows too.
function svg(polys,pins=[],extra=[],labels=[],opt={}){
  let pts=[...polys.flat(2),...pins.map(p=>[+p.lng,+p.lat]),...extra,...labels.map(l=>[+l.lng,+l.lat])];if(!pts.length)return null;
  if(window.HCC_DEMO)opt={...opt,imagery:false};
  if(opt.imagery){let a=Infinity,b=-Infinity,c=Infinity,d=-Infinity;for(const[x,y]of pts){a=Math.min(a,x);b=Math.max(b,x);c=Math.min(c,y);d=Math.max(d,y)}const k=kx((c+d)/2),mx=Math.max(400/k,(b-a)*.45),my=Math.max(400/KY,(d-c)*.45);pts=[...pts,[a-mx,c-my],[b+mx,d+my]];}

  const F=frame(pts,opt.imagery?10:labels.length?95:50),f=n=>n.toFixed(1),img=!!opt.imagery;
  const path=polys.map(p=>p.map(r=>'M'+r.map(c=>F.xy(c).map(f).join(' ')).join('L')+'Z').join('')).join('');
  const ft=[100,250,500,1000,1320,2640,5280].find(x=>x*0.3048/F.m>F.W/6)||5280,bar=ft*0.3048/F.m,lab=ft>=1320?(ft/5280)+' mi':ft+' ft';
  const step=bar;let grid='';for(let x=step;x<F.W;x+=step)grid+=`M${f(x)} 0V${F.H}`;for(let y=F.H-step;y>0;y-=step)grid+=`M0 ${f(y)}H${F.W}`;
  const pin=p=>{const[x,y]=F.xy([+p.lng,+p.lat]);return`<g${p.vid?` data-act="report" data-id="${E(p.vid)}" style="cursor:pointer"`:''}><title>${E(p.title||p.label||'Spot '+p.n)}</title><circle cx="${f(x)}" cy="${f(y)}" r="19" fill="${p.color||'#e6bf45'}" stroke="#1b1a0c" stroke-width="3"/><text x="${f(x)}" y="${f(y+7)}" text-anchor="middle" font-family="Barlow,Arial,sans-serif" font-weight="700" font-size="20" fill="${p.color&&p.color!=='#e6bf45'?'#fff':'#1b1a0c'}">${E(p.n)}</text></g>`};
  const nlab=l=>{let[x,y]=F.xy([+l.lng,+l.lat]);const t=String(l.text||''),w=Math.min(380,t.length*14+28);x=Math.max(w/2+4,Math.min(F.W-w/2-4,x));y=Math.max(24,Math.min(F.H-24,y));return`<g><rect x="${f(x-w/2)}" y="${f(y-21)}" width="${f(w)}" height="42" rx="9" fill="#ffffff" fill-opacity=".94" stroke="${l.color||'#55704a'}" stroke-width="${l.color?7:2}"/><text x="${f(x)}" y="${f(y+9)}" text-anchor="middle" font-family="Barlow,Arial,sans-serif" font-weight="700" font-size="26" fill="#1b2116">${E(t.length>26?t.slice(0,25)+'…':t)}</text></g>`};
  // The aerial picture behind the drawing: USGS imagery for exactly this area (NAIP if that fails), in web-mercator meters.
  const merc=([x,y])=>[x*20037508.34/180,Math.log(Math.tan((90+y)*Math.PI/360))*6378137],[x1,y2]=merc(F.ll(0,0)),[x2,y1]=merc(F.ll(F.W,F.H)),iw=1600,ih=Math.min(2048,Math.round(iw*(y2-y1)/(x2-x1))),bb=[x1,y1,x2,y2].map(n=>n.toFixed(1)).join(',');
  const u1=`https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/export?bbox=${bb}&bboxSR=3857&imageSR=3857&size=${iw},${ih}&format=jpg&f=image`,u2=`https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage?bbox=${bb}&bboxSR=3857&imageSR=3857&size=${iw},${ih}&format=jpgpng&f=image`;
  const body=`<svg viewBox="0 0 ${F.W} ${F.H}" xmlns="http://www.w3.org/2000/svg" class="map" role="img" aria-label="Field map">${img?'':`<rect width="${F.W}" height="${F.H}" fill="#eef2e6"/><path d="${grid}" stroke="#c9d3bd" stroke-width="1" fill="none"/>`}
  ${path?(img?`<path d="${path}" fill="none" stroke="#000" stroke-opacity=".55" stroke-width="9" stroke-linejoin="round"/><path d="${path}" fill="#ffd400" fill-opacity=".1" fill-rule="evenodd" stroke="#ffd400" stroke-width="5" stroke-linejoin="round"/>`:`<path d="${path}" fill="#3c7a4a" fill-opacity=".22" fill-rule="evenodd" stroke="#2f6b3c" stroke-width="4" stroke-linejoin="round"/>`):''}
  ${(opt.lines||[]).map(L=>`<path d="M${L.pts.map(c=>F.xy(c).map(f).join(' ')).join('L')}" stroke="${L.color}" stroke-width="${img?13:9}" stroke-linecap="round" fill="none"/>`).join('')}
  ${opt.legend&&(opt.lines||[]).length?(()=>{const L=[['#e0262b','Sensitive to drift'],['#f2c200','Caution: may be sensitive'],['#2fb34a','Not sensitive']],w=430,h=40+L.length*40,x=F.W-w-20,y=F.H-h-20;return`<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="#ffffff" fill-opacity=".93" stroke="#1b2116" stroke-opacity=".3"/><text x="${x+16}" y="${y+30}" font-family="Barlow,Arial,sans-serif" font-weight="700" font-size="22" fill="#1b2116">Field edge colors: drift risk</text>${L.map(([c,t],k)=>`<path d="M${x+16} ${y+58+k*40}h44" stroke="${c}" stroke-width="12" stroke-linecap="round"/><text x="${x+76}" y="${y+66+k*40}" font-family="Barlow,Arial,sans-serif" font-size="22" fill="#1b2116">${t}</text>`).join('')}</g>`})():''}
  ${labels.map(nlab).join('')}
  ${pins.map(pin).join('')}
  <g transform="translate(${F.W-50} 60)">${img?'<circle r="40" cy="-2" fill="#ffffff" fill-opacity=".85"/>':''}<path d="M0-30L12 6 0 0-12 6Z" fill="#1f4d2b"/><text y="28" text-anchor="middle" font-family="Barlow,Arial,sans-serif" font-weight="700" font-size="20" fill="#1f4d2b">N</text></g>
  <g transform="translate(30 ${F.H-30})"><rect x="-8" y="-30" width="${f(bar+16)}" height="40" fill="#eef2e6" fill-opacity=".85"/><path d="M0 0H${f(bar)}M0-8V0M${f(bar)}-8V0" stroke="#1b1a0c" stroke-width="3" fill="none"/><text x="${f(bar/2)}" y="-12" text-anchor="middle" font-family="Barlow,Arial,sans-serif" font-size="18" fill="#1b1a0c">${lab}</text></g></svg>`;
  return{F,html:img?`<div class="mapimg" style="position:relative;overflow:hidden;border-radius:10px;background:#55603f;aspect-ratio:${F.W}/${F.H}"><img src="${u1}" data-alt="${u2}" alt="" loading="eager" style="position:absolute;inset:0;width:100%;height:100%" onerror="if(!this.dataset.f){this.dataset.f=1;this.src=this.dataset.alt}else{this.remove()}">${body.replace('class="map"','class="map" style="position:relative;border:0"')}</div><div style="font-size:11px;color:#566358;margin-top:3px">Aerial imagery: USGS The National Map / USDA NAIP</div>`:body};
}
function toGeoJSON(polys,props){return{type:'FeatureCollection',features:[{type:'Feature',properties:props,geometry:polys.length===1?{type:'Polygon',coordinates:polys[0]}:{type:'MultiPolygon',coordinates:polys}}]}}
return{read,areaOf,acres,centroid,guess,svg,toGeoJSON,parseShp,parseDbf,group,clean,signed};
})();
