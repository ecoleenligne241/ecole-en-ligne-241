
(function(){
"use strict";
if(window.wsFx)return;
const TZ="Africa/Libreville";
const RM=!!(window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches);
const PI2=Math.PI*2,rnd=(a,b)=>a+Math.random()*(b-a),pick=a=>a[(Math.random()*a.length)|0],clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const GAB=["#009e60","#fcd116","#3a75c4"],NY=["#f2a900","#ff4d4d","#1fa2ff","#ff7a00","#9b5cff","#19b36b"],ROSE=["#e0457b","#ff6f91","#c2185b","#ff8fab","#f06292"];

/* ---------- Calendrier (fuseau du Gabon) ---------- */
function localParts(){const p=new Intl.DateTimeFormat("en-CA",{timeZone:TZ,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",hourCycle:"h23"}).formatToParts(new Date()),o={};p.forEach(x=>{if(x.type!=="literal")o[x.type]=+x.value});return o}
function easter(y){const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),n=h+l-7*m+114;return [Math.floor(n/31),(n%31)+1]}
function plus(y,m,d,n){const t=new Date(Date.UTC(y,m-1,d+n));return [t.getUTCMonth()+1,t.getUTCDate()]}
/* Jours fériés du Gabon (hors fêtes musulmanes, dont la date lunaire varie) : modifiez cette liste à volonté. */
const GABON_FIXED=[[1,1],[4,17],[5,1],[8,15],[8,16],[8,17],[8,30],[11,1]];
function isGabonDay(d){if(GABON_FIXED.some(x=>x[0]===d.month&&x[1]===d.day))return true;const e=easter(d.year);return [1,39,50].some(n=>{const t=plus(d.year,e[0],e[1],n);return t[0]===d.month&&t[1]===d.day})}
function dateMode(){const d=localParts();
  if(d.month===12&&d.day>=1&&d.day<28)return "christmas";
  if((d.month===12&&d.day>=28)||d.month===1)return "newyear";
  if(d.month===2&&(d.day===13||d.day===14||(d.day===15&&d.hour<12)))return "valentine";
  if(d.month===5&&d.day===1)return "labour";
  if(d.month===11&&d.day===1)return "allsaints";
  const e=easter(d.year),asc=plus(d.year,e[0],e[1],39);if(d.month===asc[0]&&d.day===asc[1])return "ascension";
  if(isGabonDay(d))return "gabon";
  return "none"}
const VALID=["christmas","newyear","valentine","labour","allsaints","ascension","gabon","none"];
function forcedMode(){try{const q=new URLSearchParams(location.search).get("fete");if(q&&VALID.includes(q))return q}catch(_){}return null}
let mode=forcedMode()||dateMode();
const snowy=()=>mode==="christmas"||mode==="newyear";

/* ---------- Styles ---------- */
const css=document.createElement("style");css.id="ws-fx-style";
css.textContent=`
body.ws-season-active{background-color:#eaf1ed!important}
body.ws-season-active .top{background:#f7faf8}
body.ws-season-active .app-drawer{z-index:100020!important}
body.ws-season-active .drawer-backdrop{z-index:100019!important}
body.ws-season-active .panel,body.ws-season-active .app-drawer,body.ws-season-active .blog-card{background-color:#f9fcfa}
body.ws-season-active .field input,body.ws-season-active .field select{background-color:#fff}
#ws-fx-canvas{position:fixed;left:0;top:0;width:100%;height:100%;z-index:35;pointer-events:none;display:block}
#ws-fx-under-drawer{position:fixed;left:0;top:0;width:100%;height:100%;z-index:2147482999;pointer-events:none;display:block}
body.ws-drawer-open #ws-fx-under-drawer{z-index:79!important}
/* CODE 01 — la neige décorative ne passe jamais devant la barre B241. */
body.ws-drawer-open #ws-fx-canvas{z-index:100007!important}
#ws-snow-ground{position:fixed;z-index:100006;left:0;right:0;bottom:0;height:12px;pointer-events:none;background:linear-gradient(to top,rgba(255,255,255,.82),rgba(255,255,255,0));filter:drop-shadow(0 -2px 5px rgba(100,155,190,.18))}
#ws-festive-garland{position:fixed;z-index:100006;top:0;left:0;right:0;height:17px;pointer-events:none;background:radial-gradient(ellipse at 8px 8px,#ffdc72 0 3px,transparent 4px),radial-gradient(ellipse at 28px 8px,#ff6b6b 0 3px,transparent 4px),radial-gradient(ellipse at 48px 8px,#75d6a2 0 3px,transparent 4px);background-size:60px 17px;filter:drop-shadow(0 1px 3px #80602a66)}
#ws-festive-stage{position:fixed;left:0;right:0;bottom:0;height:118px;z-index:100006;display:block;pointer-events:none;overflow:hidden;isolation:isolate;background:linear-gradient(180deg,transparent 0%,rgba(239,248,253,.10) 42%,rgba(248,252,255,.88) 82%,#fff 100%)}
#ws-festive-stage:before{content:"";position:absolute;z-index:0;left:-3%;right:-3%;bottom:0;height:43px;border-radius:48% 52% 0 0/38% 35% 0 0;background:linear-gradient(180deg,#fff 0%,#e8f5fc 38%,#c9e1f1 100%);box-shadow:0 -5px 14px rgba(119,163,190,.22),inset 0 5px 8px rgba(255,255,255,.95)}
#ws-festive-tree{position:absolute;right:3%;bottom:28px;z-index:4;font-size:76px;line-height:1;filter:drop-shadow(0 4px 8px #173d2833);pointer-events:none;opacity:.98}
#ws-festive-stage .ws-reindeer{position:absolute;left:8%;bottom:27px;z-index:3;font-size:36px;line-height:1;letter-spacing:-9px;white-space:nowrap;filter:drop-shadow(0 2px 2px #52616a55)}
#ws-festive-stage .ws-reins{position:absolute;left:21%;bottom:44px;width:10%;height:3px;z-index:3;background:repeating-linear-gradient(90deg,#e8b84f 0 5px,#fff2a8 5px 8px,transparent 8px 11px);filter:drop-shadow(0 0 3px #ffd45c);border-radius:4px}
#ws-festive-stage .ws-reins:after{content:"";position:absolute;inset:-4px 0;background:radial-gradient(circle,#fff8b7 0 2px,transparent 3px);background-size:12px 10px;filter:drop-shadow(0 0 4px #ffd45c)}
#ws-festive-stage .ws-sleigh{position:absolute;left:31%;bottom:22px;z-index:3;font-size:37px;line-height:1;filter:drop-shadow(0 3px 3px #52616a55);animation:ws-sleigh-bob 2.8s ease-in-out infinite}
#ws-festive-stage .ws-sack{position:absolute;left:22px;top:-9px;font-size:22px;filter:drop-shadow(0 2px 2px #72522a55)}
#ws-festive-stage .ws-santa{position:absolute;left:53%;bottom:25px;z-index:5;width:27px;height:54px;transform-origin:bottom center;animation:ws-santa-delivery 7s ease-in-out infinite;filter:drop-shadow(0 3px 3px #52616a44)}
#ws-festive-stage .ws-santa svg{display:block;width:100%;height:100%;overflow:visible}
#ws-festive-stage .ws-carry{position:absolute;right:-7px;top:1px;font-size:12px;opacity:0;animation:ws-carry-gift 7s ease-in-out infinite}
#ws-festive-stage .ws-gifts{position:absolute;right:29px;bottom:10px;z-index:3;font-size:19px;line-height:1.05;max-width:100px;text-align:center;filter:drop-shadow(0 2px 2px #72522a35)}
#ws-festive-stage .ws-earth{display:none}
#ws-festive-stage .ws-copyright{position:absolute;left:50%;bottom:5px;transform:translateX(-50%);z-index:6;color:#536875;font:700 9px/1.2 system-ui,sans-serif;white-space:nowrap;text-shadow:0 1px 2px #fff,0 0 4px #fff}
#ws-festive-stage .ws-scene{position:absolute;left:50%;bottom:18px;font-size:38px;white-space:nowrap;animation:ws-scene-float 3s ease-in-out infinite}
#ws-festive-stage .ws-scene-caption{position:absolute;left:50%;bottom:7px;font-size:11px;font-weight:800;color:#6b5360;white-space:nowrap}\n#ws-festive-stage .ws-celebrants{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);display:flex;align-items:flex-end;gap:7px;z-index:5;white-space:nowrap}\n#ws-festive-stage .ws-celebrant{display:inline-block;font-size:23px;line-height:1;filter:drop-shadow(0 2px 2px #52616a44);transform-origin:50% 100%;animation:ws-celebrate .9s ease-in-out infinite alternate}\n#ws-festive-stage .ws-celebrant:nth-child(2n){animation-delay:-.45s}\n#ws-festive-stage .ws-celebrant:nth-child(3n){animation-delay:-.2s}\n@keyframes ws-celebrate{from{transform:rotate(-8deg) translateY(0)}to{transform:rotate(8deg) translateY(-4px)}}
@keyframes ws-santa-delivery{0%,8%{transform:translateX(0) scaleX(1)}42%,54%{transform:translateX(38vw) scaleX(1)}60%{transform:translateX(34vw) scaleX(1)}90%,100%{transform:translateX(0) scaleX(1)}}
@keyframes ws-carry-gift{0%,10%{opacity:0;transform:translateY(5px)}18%,48%{opacity:1;transform:translateY(0)}56%,100%{opacity:0;transform:translateY(7px)}}
@keyframes ws-sleigh-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
@keyframes ws-scene-float{0%,100%{transform:translate(-50%,0)}50%{transform:translate(-50%,-9px)}}
body.dashboard-fixed main{padding-bottom:148px!important}
body.dashboard-fixed main>section>.panel[data-nav-page]{padding-bottom:148px!important}
body.ws-christmas .foot{display:none!important}
body:not(.dashboard-fixed) .foot{position:fixed;left:0;right:0;bottom:2px;z-index:36;padding:4px 8px;text-align:center;pointer-events:none}
@media(max-width:600px){#ws-festive-stage{bottom:max(env(safe-area-inset-bottom,0px),30px);height:110px}#ws-snow-ground{bottom:max(env(safe-area-inset-bottom,0px),30px)}#ws-festive-tree{font-size:60px;right:5px;bottom:27px}#ws-festive-stage .ws-reindeer{left:3%;bottom:26px;font-size:25px;letter-spacing:-8px}#ws-festive-stage .ws-reins{left:18%;bottom:42px;width:12%}#ws-festive-stage .ws-sleigh{font-size:25px;left:29%;bottom:21px}#ws-festive-stage .ws-sack{font-size:17px;left:17px;top:-7px}#ws-festive-stage .ws-santa{width:23px;height:46px;left:51%;bottom:24px}#ws-festive-stage .ws-carry{font-size:11px;right:-6px}#ws-festive-stage .ws-gifts{font-size:14px;right:15px;max-width:76px}#ws-festive-stage .ws-copyright{left:50%;right:auto;bottom:5px;font-size:8px;transform:translateX(-50%)}body.dashboard-fixed main{padding-bottom:164px!important}body.dashboard-fixed main>section>.panel[data-nav-page]{padding-bottom:164px!important}}
@media(prefers-reduced-motion:reduce){#ws-festive-stage *{animation:none!important}}
.ws-newyear-banner{position:fixed;z-index:88;left:50%;top:16%;transform:translateX(-50%);max-width:90vw;padding:16px 24px;border-radius:18px;background:linear-gradient(120deg,#fff8df,#fff);border:1px solid #e9ce75;box-shadow:0 12px 45px #4b351c30;text-align:center;color:#765500;font:900 clamp(20px,4vw,32px) system-ui;animation:ws-banner 1s ease both;pointer-events:none}
@keyframes ws-banner{from{opacity:0;translate:0 -18px}to{opacity:1;translate:0 0}}
body.ws-valentine #ws-festive-tree{display:none}
/* Boutons givrés (Noël, Nouvel An) */
body.ws-fx-snowy .ws-fxbtn{box-shadow:0 0 0 1px rgba(236,248,255,.98),0 0 0 2.5px rgba(135,196,236,.55),0 0 9px 2px rgba(150,212,250,.55),inset 0 1.5px 2px rgba(255,255,255,.85),inset 0 -4px 7px rgba(170,222,252,.4);transition:box-shadow .9s ease}
body.ws-fx-snowy .ws-fxtex{background-image:radial-gradient(circle at 7px 0,#fff 0 4.2px,transparent 5px),radial-gradient(circle at 3px 0,rgba(255,255,255,.92) 0 3px,transparent 3.8px),conic-gradient(from -32deg at 50% 100%,rgba(238,249,255,.96) 0 64deg,transparent 64deg),radial-gradient(circle at 18% 62%,rgba(255,255,255,.75) 0 1px,transparent 1.6px),radial-gradient(circle at 63% 38%,rgba(255,255,255,.7) 0 1px,transparent 1.6px),radial-gradient(circle at 86% 70%,rgba(255,255,255,.8) 0 1.2px,transparent 1.8px),linear-gradient(165deg,rgba(255,255,255,.34),rgba(255,255,255,0) 45%,rgba(190,232,255,.2));background-size:15px 6px,9px 5px,11px 9px,100% 100%,100% 100%,100% 100%,100% 100%;background-repeat:repeat-x,repeat-x,repeat-x,no-repeat,no-repeat,no-repeat,no-repeat;background-position:0 0,5px 0,0 4px,0 0,0 0,0 0,0 0}
body.ws-fx-snowy .ws-fxbtn.ws-cracked{box-shadow:none!important;background-image:none!important;transition:none}
body.ws-fx-valentine .ws-fxbtn{box-shadow:0 0 0 1.5px rgba(255,205,220,.95),0 0 10px 2px rgba(240,107,145,.35)}
body.ws-fx-gabon .ws-fxbtn{box-shadow:0 0 0 1.5px #fcd116,0 0 0 3px rgba(0,158,96,.45),0 0 9px 1px rgba(58,117,196,.35)}
@media(prefers-reduced-motion:reduce){#ws-festive-garland{opacity:.35}}
`;
document.head.appendChild(css);

const canvas=document.createElement("canvas");canvas.id="ws-fx-canvas";canvas.setAttribute("aria-hidden","true");document.body.appendChild(canvas);
const g=canvas.getContext("2d");
const underDrawerCanvas=document.createElement("canvas");underDrawerCanvas.id="ws-fx-under-drawer";underDrawerCanvas.setAttribute("aria-hidden","true");document.body.appendChild(underDrawerCanvas);
const underDrawerG=underDrawerCanvas.getContext("2d");
const garland=document.createElement("div");garland.id="ws-festive-garland";garland.setAttribute("aria-hidden","true");document.body.appendChild(garland);
const ground=document.createElement("div");ground.id="ws-snow-ground";ground.setAttribute("aria-hidden","true");document.body.appendChild(ground);
const stage=document.createElement("div");stage.id="ws-festive-stage";stage.setAttribute("aria-hidden","true");document.body.appendChild(stage);
const tree=document.createElement("div");tree.id="ws-festive-tree";tree.textContent="🎄";tree.setAttribute("aria-hidden","true");
let giftTimer=null;
function renderFestiveStage(){
  stage.replaceChildren();if(giftTimer){clearInterval(giftTimer);giftTimer=null}
  if(mode==="christmas"){
    const reindeer=document.createElement("div");reindeer.className="ws-reindeer";reindeer.textContent="🦌🦌";reindeer.setAttribute("aria-hidden","true");
    const reins=document.createElement("div");reins.className="ws-reins";reins.setAttribute("aria-hidden","true");
    const sleigh=document.createElement("div");sleigh.className="ws-sleigh";sleigh.textContent="🛷";sleigh.setAttribute("aria-hidden","true");
    const sack=document.createElement("span");sack.className="ws-sack";sack.textContent="🎁";sleigh.appendChild(sack);
    const santa=document.createElement("div");santa.className="ws-santa";
    santa.innerHTML='<svg viewBox="0 0 100 180" role="img" aria-label="Père Noël entier"><ellipse cx="50" cy="174" rx="29" ry="4" fill="#7894a4" opacity=".35"/><path d="M25 83 Q14 91 18 119 L25 139 L42 136 L39 111 L61 111 L58 137 L76 140 L83 116 Q87 91 74 82Z" fill="#b71924" stroke="#86121b" stroke-width="2"/><path d="M25 88 Q8 91 10 119 L18 128 L29 119 L35 101 M75 88 Q92 91 90 119 L82 128 L71 119 L65 101" fill="#c51d2a" stroke="#86121b" stroke-width="3"/><path d="M10 119 Q18 126 27 118 L30 128 Q19 138 10 128Z M90 119 Q82 126 73 118 L70 128 Q81 138 90 128Z" fill="#fff"/><path d="M36 135 L34 159 L48 159 L52 135 M52 135 L56 159 L70 159 L64 135" fill="#242b35" stroke="#171d25" stroke-width="2"/><path d="M31 157 Q40 154 49 159 L49 169 Q39 174 28 169Z M54 159 Q63 154 72 158 L75 169 Q64 174 53 169Z" fill="#171d25"/><path d="M27 80 Q50 67 73 80 L78 111 Q50 124 22 111Z" fill="#d92330" stroke="#941722" stroke-width="2"/><path d="M48 76 L52 115" stroke="#fff" stroke-width="7"/><rect x="27" y="105" width="46" height="7" rx="3" fill="#272b31"/><rect x="46" y="102" width="12" height="13" rx="2" fill="#e9b94f" stroke="#9c742d"/><path d="M25 83 Q50 65 75 83 L70 96 Q50 86 30 96Z" fill="#fff"/><circle cx="50" cy="49" r="27" fill="#efb98e" stroke="#b77b57" stroke-width="2"/><path d="M25 47 Q25 21 51 19 Q77 20 77 48 L70 40 Q53 30 32 42Z" fill="#fff" stroke="#d8dce0" stroke-width="2"/><path d="M23 32 Q39 7 65 17 Q76 22 79 39 Q62 30 48 30 Q34 31 23 42Z" fill="#c91e2b" stroke="#8d1720" stroke-width="2"/><path d="M20 42 Q50 32 80 43 L78 51 Q50 43 22 52Z" fill="#fff" stroke="#d8dce0" stroke-width="2"/><circle cx="51" cy="13" r="8" fill="#fff" stroke="#d8dce0"/><circle cx="41" cy="49" r="2" fill="#292929"/><circle cx="60" cy="49" r="2" fill="#292929"/><path d="M47 59 Q51 63 55 59" fill="none" stroke="#a64b42" stroke-width="2"/><path d="M29 58 Q50 91 72 58 Q71 82 51 88 Q31 82 29 58Z" fill="#fff" stroke="#d8dce0" stroke-width="2"/></svg>';
    const carry=document.createElement("span");carry.className="ws-carry";carry.textContent="🎁";santa.appendChild(carry);
    const earth=document.createElement("div");earth.className="ws-earth";
    const gifts=document.createElement("div");gifts.className="ws-gifts";
    const copyright=document.createElement("div");copyright.className="ws-copyright";copyright.textContent="© École en ligne 241 · Gabon";
    const putGifts=()=>{const n=5+Math.floor(Math.random()*6);gifts.textContent=Array.from({length:n},(_,i)=>["🎁","🧸","🎀","🎁"][i%4]).join(" ");};
    putGifts();giftTimer=setInterval(putGifts,7000);stage.append(reindeer,reins,sleigh,santa,tree,earth,gifts,copyright);
  }else if(mode==="valentine"){
    const scene=document.createElement("div");scene.className="ws-scene";scene.textContent="🧎‍♂️💐  👩";
    const caption=document.createElement("div");caption.className="ws-scene-caption";caption.textContent="Un geste d’amour";
    stage.append(scene,caption);
  }else if(mode==="labour"){
    const scene=document.createElement("div");scene.className="ws-scene";scene.textContent="👷‍♂️ 🤝 👔 💵 🎁";
    const caption=document.createElement("div");caption.className="ws-scene-caption";caption.textContent="Hommage au travail et aux travailleurs";
    stage.append(scene,caption);
  }else if(mode==="allsaints"){
    const scene=document.createElement("div");scene.className="ws-scene";scene.textContent="🙏 🕯️ ✨";
    const caption=document.createElement("div");caption.className="ws-scene-caption";caption.textContent="Mémoire et gratitude";
    stage.append(scene,caption);
  }else if(mode==="ascension"){
    const scene=document.createElement("div");scene.className="ws-scene";scene.textContent="🕊️ ☁️ ✨";
    const caption=document.createElement("div");caption.className="ws-scene-caption";caption.textContent="Ascension";
    stage.append(scene,caption);
  }else if(mode==="newyear"){
    const people=document.createElement("div");people.className="ws-celebrants";people.setAttribute("aria-hidden","true");people.innerHTML="<span class=\"ws-celebrant\">🧍🏽‍♀️</span><span class=\"ws-celebrant\">🕺🏽</span><span class=\"ws-celebrant\">🧍🏾‍♂️</span><span class=\"ws-celebrant\">💃🏽</span><span class=\"ws-celebrant\">🧍🏻</span>";stage.append(people);
  }else if(mode==="gabon"){
    const scene=document.createElement("div");scene.className="ws-scene";scene.textContent="🇬🇦 🎊 ✨";stage.append(scene);
  }else{stage.style.display="none";return}
  stage.style.display="flex";
}

let W=0,H=0,dpr=1;
function resize(){dpr=Math.min(window.devicePixelRatio||1,1.5);W=canvas.clientWidth||innerWidth;H=canvas.clientHeight||innerHeight;canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);g.setTransform(dpr,0,0,dpr,0,0);underDrawerCanvas.width=canvas.width;underDrawerCanvas.height=canvas.height;underDrawerG.setTransform(dpr,0,0,dpr,0,0);fillAmbient()}
addEventListener("resize",resize);

/* ---------- Sprites ---------- */
function sprite(s,fn){const c=document.createElement("canvas");c.width=c.height=s;fn(c.getContext("2d"),s);return c}
const dotS=sprite(32,(c,s)=>{const r=c.createRadialGradient(s/2,s/2,0,s/2,s/2,s/2);r.addColorStop(0,"rgba(255,255,255,1)");r.addColorStop(.5,"rgba(255,255,255,.97)");r.addColorStop(.72,"rgba(255,255,255,.9)");r.addColorStop(.86,"rgba(135,188,224,.55)");r.addColorStop(1,"rgba(135,188,224,0)");c.fillStyle=r;c.fillRect(0,0,s,s)});
const crysS=sprite(48,(c,s)=>{c.translate(s/2,s/2);c.strokeStyle="#fff";c.shadowColor="rgba(70,140,195,.95)";c.shadowBlur=3;c.lineWidth=2.2;c.lineCap="round";for(let i=0;i<6;i++){c.rotate(Math.PI/3);c.beginPath();c.moveTo(0,0);c.lineTo(0,-19);c.moveTo(0,-11);c.lineTo(-5,-16);c.moveTo(0,-11);c.lineTo(5,-16);c.stroke()}});

/* ---------- Particules ---------- */
let amb=[];            /* ambiance continue (neige, pétales, confettis) */
const P=[];            /* particules ponctuelles */
function newAmb(top){
  if(snowy()){const big=Math.random()<.22;return {t:big?"crys":"dot",x:rnd(0,W),y:top?rnd(-H,0):rnd(0,H),r:big?rnd(7,12):rnd(2,5),vy:rnd(28,70),sw:rnd(10,28),f:rnd(.6,1.6),ph:rnd(0,PI2),a:rnd(.7,1),rot:rnd(0,PI2),vr:rnd(-1,1)}}
  if(mode==="valentine"){const h=Math.random()<.3;return {t:h?"heart":"petal",x:rnd(0,W),y:top?rnd(-H,0):rnd(0,H),r:rnd(7,13),vy:rnd(38,80),sw:rnd(14,34),f:rnd(.5,1.2),ph:rnd(0,PI2),a:1,rot:rnd(0,PI2),vr:rnd(-1.4,1.4),col:pick(ROSE),fl:rnd(0,PI2)}}
  if(mode==="gabon"){return {t:"conf",x:rnd(0,W),y:top?rnd(-H,0):rnd(0,H),r:rnd(4,7),vy:rnd(45,95),sw:rnd(12,30),f:rnd(.6,1.4),ph:rnd(0,PI2),a:1,rot:rnd(0,PI2),vr:rnd(-3,3),col:pick(GAB),fl:rnd(0,PI2)}}
  return null}
function fillAmbient(){amb=[];if(RM||mode==="none")return;let n=snowy()?clamp(Math.round(W*H/26000),10,24):mode==="valentine"?24:mode==="gabon"?34:0;if(mode==="newyear")n=Math.max(7,Math.round(n*.72));for(let i=0;i<n;i++)amb.push(newAmb(false))}

/* ---------- Vent (inclinaison du téléphone) ---------- */
let wind=0,windAsked=false;
function setWind(v){wind=clamp(v,-140,140)}
function enableWind(){if(windAsked)return;windAsked=true;const D=window.DeviceOrientationEvent,M=window.DeviceMotionEvent,asks=[];
  const on=()=>{addEventListener("deviceorientation",e=>{if(typeof e.gamma==="number")setWind(e.gamma*1.6)},{passive:true})};
  if(D&&typeof D.requestPermission==="function")asks.push(D.requestPermission().then(v=>v==="granted").catch(()=>false));
  if(M&&typeof M.requestPermission==="function")asks.push(M.requestPermission().then(v=>v==="granted").catch(()=>false));
  if(asks.length)Promise.all(asks).then(r=>{if(r.some(Boolean))on()});else on()}

/* ---------- Effets ponctuels ---------- */
function add(p){if(P.length<750)P.push(p)}
function snowPuff(x,y){
  add({k:"ring",x,y,life:.55,max:.55,r:4,col:"220,240,255"});
  for(let i=0;i<16;i++){const a=rnd(-Math.PI*.95,-Math.PI*.05),s=rnd(70,230);add({k:Math.random()<.3?"crys":"dot",x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,gy:260,drag:.9,life:rnd(1.3,2.2),max:2.2,r:Math.random()<.3?rnd(6,10):rnd(2,4.5),rot:rnd(0,PI2),vr:rnd(-4,4)})}}
function shatter(el){
  const r=el.getBoundingClientRect();if(!r.width)return;const cx=r.left+r.width/2,cy=r.top+r.height/2,n=clamp(Math.round((r.width+r.height)/7),14,46);
  add({k:"ring",x:cx,y:cy,life:.5,max:.5,r:Math.min(r.width,60)/2,col:"230,246,255",grow:Math.max(r.width,r.height)*.8});
  for(let i=0;i<n;i++){
    const px=r.left+Math.random()*r.width,py=r.top+Math.random()*r.height,dx=(px-cx)/Math.max(r.width,1),dy=(py-cy)/Math.max(r.height,1);
    add({k:"shard",x:px,y:py,vx:dx*260+rnd(-50,50),vy:dy*120-rnd(30,170),gy:1150,drag:.985,life:rnd(.9,1.7),max:1.7,r:rnd(2.5,6.5),rot:rnd(0,PI2),vr:rnd(-12,12),col:pick(["255,255,255","214,240,255","170,220,248","235,248,255"])})}
  for(let i=0;i<10;i++)add({k:Math.random()<.4?"crys":"dot",x:r.left+Math.random()*r.width,y:r.top+r.height*rnd(.3,1),vx:rnd(-40,40),vy:rnd(10,60),gy:70,drag:.97,life:rnd(1.6,2.6),max:2.6,r:Math.random()<.4?rnd(6,9):rnd(2,4),rot:rnd(0,PI2),vr:rnd(-2,2)})}
function firework(x,y,pal,count){
  count=count||44;const col=pick(pal),shape=pick(["sphere","star","willow","double-ring"]);
  add({k:"ring",x,y,life:.35,max:.35,r:3,col:"255,190,60",grow:shape==="double-ring"?62:46});
  if(shape==="double-ring")add({k:"ring",x,y,life:.48,max:.48,r:8,col:col,grow:88});
  for(let i=0;i<count;i++){const a=(i/count)*PI2+rnd(-.08,.08),base=rnd(90,250),lobe=shape==="star"?(Math.cos(a*5)>0?.52:1.2):1,s=base*lobe;add({k:"spark",x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,gy:shape==="willow"?260:150,drag:shape==="willow"?.986:.975,life:shape==="willow"?rnd(1.4,2.2):rnd(.9,1.6),max:shape==="willow"?2.2:1.6,r:rnd(2,3.4),col:Math.random()<.25?pick(pal):col})}
  for(let i=0;i<12;i++){const a=rnd(0,PI2),s=rnd(20,110);add({k:"spark",x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,gy:190,drag:.96,life:rnd(1.2,1.9),max:1.9,r:rnd(1.4,2.2),col:pick(pal)})}}
function petalBurst(x,y){
  for(let i=0;i<14;i++){const a=rnd(-Math.PI*.95,-Math.PI*.05),s=rnd(80,230);add({k:"petal",x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,gy:120,drag:.93,life:rnd(1.8,3),max:3,r:rnd(7,12),rot:rnd(0,PI2),vr:rnd(-5,5),col:pick(ROSE),fl:rnd(0,PI2)})}
  for(let i=0;i<6;i++){const a=rnd(-Math.PI*.9,-Math.PI*.1),s=rnd(60,160);add({k:"heart",x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,gy:-20,drag:.95,life:rnd(1.6,2.6),max:2.6,r:rnd(8,14),rot:rnd(-.5,.5),vr:0,col:pick(ROSE)})}
  for(let i=0;i<2;i++){const a=rnd(-Math.PI*.8,-Math.PI*.2),s=rnd(70,150);add({k:"emoji",ch:"🌹",x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,gy:140,drag:.94,life:2.2,max:2.2,r:rnd(18,24),rot:rnd(-.4,.4),vr:rnd(-1,1)})}}
function confettiBurst(x,y,pal){
  for(let i=0;i<30;i++){const a=rnd(-Math.PI*.98,-Math.PI*.02),s=rnd(120,340);add({k:"conf",x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,gy:380,drag:.96,life:rnd(1.7,2.8),max:2.8,r:rnd(4,7),rot:rnd(0,PI2),vr:rnd(-9,9),col:pick(pal),fl:rnd(0,PI2)})}}
function launchRocket(x,targetY,pal){const startY=H-62,endY=clamp(targetY,70,H-150);add({k:"rocket",x,y:startY,targetY:endY,vx:rnd(-18,18),vy:-rnd(520,760),gy:0,life:Math.max(.45,(startY-endY)/620),max:Math.max(.45,(startY-endY)/620),r:rnd(2,3.2),col:pick(pal),pal,count:pick([34,42,50,58]),trail:[]})}
function tapEffect(x,y,btn){
  if(RM||mode==="none")return;
  if(snowy()){if(btn&&btn.classList.contains("ws-fxbtn")){shatter(btn);crack(btn);if(mode==="newyear")launchRocket(x,y,NY)}else if(mode==="newyear"){launchRocket(x,y,NY);snowPuff(x,y)}else snowPuff(x,y)}
  else if(mode==="valentine"){petalBurst(x,y)}
  else if(mode==="gabon"){firework(x,y,GAB,44);confettiBurst(x,y,GAB)}}
function crack(btn){btn.classList.add("ws-cracked");clearTimeout(btn.__wsT);btn.__wsT=setTimeout(()=>btn.classList.remove("ws-cracked"),2800)}

/* ---------- Neige accumulée sous la navbar et les éléments fixes ---------- */
let acc=0,depth=0,maxD=9,ledge=0,ledgeL=0,ledgeR=0,ledgeOK=false,snowHoldUntil=0;
function visible(el){if(!el||el.classList.contains("hidden"))return false;const r=el.getBoundingClientRect();return r.width>40&&r.height>8&&r.bottom>0&&r.top<H&&getComputedStyle(el).visibility!=="hidden"}
function findLedge(){
  const top=document.querySelector(".top");let bottom=0,hmain=0;
  let L=0,Rr=W;if(top&&visible(top)){const cs=getComputedStyle(top);if(cs.position==="sticky"||cs.position==="fixed"){const r=top.getBoundingClientRect();if(r.top<=2){bottom=r.bottom;hmain=r.height}}}
  if(!bottom){ledgeOK=false;return}
  const extra=[...document.querySelectorAll("#activeSectionRibbon:not(.hidden),#parentPublicView:not(.hidden)>.dashhead,#parentPublicChildren,#schoolProfilePanel.is-open>.dashhead,.ws-ledge")].filter(visible).map(e=>({e,r:e.getBoundingClientRect(),p:getComputedStyle(e).position})).filter(o=>o.p==="sticky"||o.p==="fixed").sort((a,b)=>a.r.top-b.r.top);
  for(const o of extra){if(o.r.top<=bottom+24&&o.r.bottom>bottom){bottom=o.r.bottom;L=o.r.left;Rr=o.r.right}}
  ledgeL=L;ledgeR=Rr;ledge=bottom;maxD=Math.max(5,hmain*.16);ledgeOK=true}
const lastTop=new WeakMap();
const SCROLLERS="main,#parentPublicContent,#schoolProfilePanel,#notificationPage,#schoolBlogPanel,#drawerMenu,#parentChildResults,#parentChildDetail";
function onScroll(e){
  if(RM||!snowy())return;let el=e.target;if(el===document)el=document.scrollingElement;if(!(el instanceof Element))return;
  if(el.clientHeight<120)return;const now=el.scrollTop||0,prev=lastTop.has(el)?lastTop.get(el):now,d=now-prev;lastTop.set(el,now);
  if(Math.abs(d)<.3)return;
  if(d>0){acc=Math.min(maxD,acc+d*.13);snowHoldUntil=performance.now()+26000;if(ledgeOK&&Math.random()<.5)add({k:"dot",x:rnd(ledgeL+10,Math.max(ledgeL+11,ledgeR-10)),y:ledge+rnd(2,8),vx:rnd(-14,14),vy:rnd(25,60),gy:60,drag:.98,life:rnd(.7,1.2),max:1.2,r:rnd(1.8,3.2),rot:0,vr:0,behindDrawer:true})}
  else releaseSnow()}
function releaseSnow(){
  if(acc<.5&&depth<.5){snowHoldUntil=0;return}
  const amount=Math.max(acc,depth),count=Math.max(24,Math.min(110,Math.round((ledgeR-ledgeL)/9)));
  if(ledgeOK){for(let i=0;i<count;i++){const x=rnd(ledgeL,Math.max(ledgeL+1,ledgeR)),y=ledge-1+rnd(0,amount+3);add({k:"shard",x,y,vx:rnd(-105,105),vy:rnd(35,145),gy:rnd(260,520),drag:rnd(.975,.992),life:rnd(1.1,2.2),max:2.2,r:rnd(3,9),rot:rnd(0,6.28),vr:rnd(-9,9),col:"225,244,255",behindDrawer:true})}
    for(let i=0;i<Math.round(count*.55);i++){const x=rnd(ledgeL,Math.max(ledgeL+1,ledgeR)),y=ledge+rnd(0,amount+5);add({k:"dot",x,y,vx:rnd(-75,75),vy:rnd(45,125),gy:rnd(180,360),drag:.985,life:rnd(.7,1.5),max:1.5,r:rnd(1.5,3.5),rot:0,vr:0,behindDrawer:true})}}
  acc=0;snowHoldUntil=0}
function topCheck(){if(RM||!snowy())return;let mx=0;const list=[document.scrollingElement,...document.querySelectorAll(SCROLLERS)];for(const el of list){if(el&&el.clientHeight>120)mx=Math.max(mx,el.scrollTop||0)}if(mx<=2&&!snowHoldUntil)acc=0}
document.addEventListener("scroll",onScroll,{capture:true,passive:true});
setInterval(()=>{if(!document.hidden&&mode!=="none"){findLedge();topCheck()}},500);

function bump(x){return .6+.22*Math.sin(x*.045+1.3)+.12*Math.sin(x*.13+.4)+.06*Math.sin(x*.31+2.1)}
function drawDrift(ctx=underDrawerG){
  if(depth<.5||!ledgeOK)return;const y0=ledge-2,D=depth;
  const xa=Math.min(ledgeR,Math.max(ledgeL,drawerSnowCut)),xb=ledgeR;if(xb-xa<3)return;const tp=x=>Math.min(1,Math.min(x-xa,xb-x)/20+.15);ctx.save();ctx.beginPath();ctx.moveTo(xa,y0);for(let x=xa;x<=xb;x+=5)ctx.lineTo(x,y0+2+D*bump(x)*Math.max(.1,tp(x)));ctx.lineTo(xb,y0);ctx.closePath();
  const gr=ctx.createLinearGradient(0,y0,0,y0+D+4);gr.addColorStop(0,"#ffffff");gr.addColorStop(.7,"rgba(240,249,255,.98)");gr.addColorStop(1,"rgba(226,242,255,.95)");
  ctx.fillStyle=gr;ctx.shadowColor="rgba(70,130,180,.38)";ctx.shadowBlur=7;ctx.shadowOffsetY=2;ctx.fill();
  ctx.shadowColor="transparent";ctx.fillStyle="rgba(255,255,255,.9)";for(let x=xa+4;x<xb;x+=19){const yy=y0+3+D*bump(x)*.55*Math.max(.1,tp(x));ctx.beginPath();ctx.arc(x,yy,1.1+((x*7)%3)*.45,0,PI2);ctx.fill()}
  ctx.restore()}

/* ---------- Boucle ---------- */
function update(dt,t){
  const wd=wind;drawerSnowCut+=(drawerSnowTarget-drawerSnowCut)*Math.min(1,dt*5);
  for(const a of amb){
   a.y+=a.vy*dt;a.x+=(Math.sin(t*a.f+a.ph)*a.sw+wd)*dt;a.rot+=a.vr*dt;if(a.fl!==undefined)a.fl+=dt*3;
   if(snowy()&&mode==="christmas"&&(a.k==="dot"||a.k==="crys")){
    for(const el of [tree,stage.querySelector(".ws-santa"),stage.querySelector(".ws-sleigh")]){
     if(!el||!el.isConnected)continue;const r=el.getBoundingClientRect();
     if(r.width>2&&a.x>=r.left+r.width*.08&&a.x<=r.right-r.width*.08&&a.y>=r.top-2&&a.y<=r.top+5){
      let st=el.__wsSnow||(el.__wsSnow={amount:0,melting:false,deadline:0,startAmount:0});
      if(st.amount<11){st.amount=Math.min(11,st.amount+(a.r||2)*.38);st.melting=false;st.deadline=performance.now()+15000;st.startAmount=st.amount}
      a.y=H+30;break;
     }
    }
   }
   if(a.y>H+20){a.y=rnd(-40,-8);a.x=rnd(0,W)}if(a.x>W+30)a.x=-20;else if(a.x<-30)a.x=W+20
  }
  if(snowy()&&mode==="christmas"){
   for(const el of [tree,stage.querySelector(".ws-santa"),stage.querySelector(".ws-sleigh")]){
    const st=el?.__wsSnow;if(!st||st.amount<=0)continue;
    if(!st.melting&&performance.now()>=st.deadline){st.melting=true;st.startAmount=st.amount}
    if(st.melting){const before=st.amount;st.amount=Math.max(0,st.amount-dt*2.3);
     if(before-st.amount>.12&&Math.random()<.5){const r=el.getBoundingClientRect();add({k:"dot",x:r.left+r.width*rnd(.12,.88),y:r.top+rnd(0,Math.max(1,before)),vx:rnd(-35,35),vy:rnd(25,80),gy:260,drag:.98,life:rnd(.8,1.4),max:1.4,r:rnd(1.5,3.2)})}
     if(st.amount<=.05){st.amount=0;st.melting=false}
    }
   }
  }
  for(let i=P.length-1;i>=0;i--){const p=P[i];p.life-=dt;if(p.life<=0){P.splice(i,1);continue}
    if(p.k==="ring"){p.r+=((p.grow||60)/p.max)*dt;continue}
    if(p.k==="rocket"){p.x+=(p.vx||0)*dt;p.y+=p.vy*dt;if(p.y<=p.targetY||p.life<=dt){const rx=p.x,ry=p.targetY;firework(rx,ry,p.pal||NY,p.count||44);P.splice(i,1);continue}continue}
    const dr=Math.pow(p.drag||1,dt*60);p.vx=(p.vx||0)*dr;p.vy=((p.vy||0)+(p.gy||0)*dt)*dr;p.x+=(p.vx+wd*.25)*dt;p.y+=p.vy*dt;p.rot=(p.rot||0)+(p.vr||0)*dt;if(p.fl!==undefined)p.fl+=dt*7}
  /* Le manteau de neige tient 20 secondes, puis tombe en bloc s'il n'est pas libéré avant. */
  if(snowHoldUntil&&performance.now()>=snowHoldUntil)releaseSnow();
  /* Fonte : gouttes sous la neige quand elle diminue */
  const prev=depth;depth+=(acc-depth)*Math.min(1,dt*7);if(Math.abs(acc-depth)<.05)depth=acc;
  if(ledgeOK&&prev-depth>.04&&Math.random()<.5)add({k:"drop",x:rnd(ledgeL,Math.max(ledgeL+1,ledgeR)),y:ledge+depth*.7,vx:0,vy:20,gy:700,drag:1,life:.9,max:.9,r:rnd(1.2,2.2)});
  if(mode==="newyear"||mode==="gabon"){autoT-=dt;if(autoT<=0){autoT=mode==="newyear"?rnd(4.5,8):rnd(2.6,5);if(mode==="newyear")launchRocket(rnd(W*.15,W*.85),rnd(H*.12,H*.42),NY);else firework(rnd(W*.15,W*.85),rnd(H*.12,H*.4),GAB,38)}}}
let autoT=2.5;
function heart(x,y,s){g.beginPath();g.moveTo(x,y+s*.3);g.bezierCurveTo(x,y-s*.1,x-s*.6,y-s*.1,x-s*.6,y+s*.3);g.bezierCurveTo(x-s*.6,y+s*.7,x,y+s*.9,x,y+s*1.1);g.bezierCurveTo(x,y+s*.9,x+s*.6,y+s*.7,x+s*.6,y+s*.3);g.bezierCurveTo(x+s*.6,y-s*.1,x,y-s*.1,x,y+s*.3);g.closePath()}
function drawItem(p,alpha,ctx=g){
  const k=p.t||p.k;ctx.globalAlpha=alpha;
  if(k==="dot"){const s=p.r*2;ctx.drawImage(dotS,p.x-p.r,p.y-p.r,s,s)}
  else if(k==="crys"){ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.rot);const s=p.r*2;ctx.drawImage(crysS,-p.r,-p.r,s,s);ctx.restore()}
  else if(k==="shard"){ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.rot);ctx.fillStyle="rgba("+p.col+",.95)";ctx.strokeStyle="rgba(120,180,225,.7)";ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(-p.r,p.r*.6);ctx.lineTo(p.r*.2,-p.r);ctx.lineTo(p.r,p.r*.7);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore()}
  else if(k==="petal"){ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.rot);ctx.scale(Math.max(.15,Math.abs(Math.cos(p.fl||0))),1);ctx.fillStyle=p.col;ctx.beginPath();ctx.ellipse(0,0,p.r*.6,p.r,0,0,PI2);ctx.fill();ctx.fillStyle="rgba(255,255,255,.22)";ctx.beginPath();ctx.ellipse(-p.r*.15,-p.r*.2,p.r*.18,p.r*.5,0,0,PI2);ctx.fill();ctx.restore()}
  else if(k==="heart"){ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.rot||0);ctx.fillStyle=p.col;heart(0,-p.r*.5,p.r);ctx.fill();ctx.restore()}
  else if(k==="conf"){ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.rot);ctx.scale(1,Math.max(.15,Math.abs(Math.cos(p.fl||0))));ctx.fillStyle=p.col;ctx.fillRect(-p.r,-p.r*.45,p.r*2,p.r*.9);ctx.restore()}
  else if(k==="emoji"){ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.rot);ctx.font=p.r+"px serif";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(p.ch,0,0);ctx.restore()}
  else if(k==="rocket"){ctx.save();ctx.strokeStyle=p.col;ctx.lineWidth=p.r;ctx.lineCap="round";ctx.shadowColor=p.col;ctx.shadowBlur=10;ctx.beginPath();ctx.moveTo(p.x,p.y+17);ctx.lineTo(p.x,p.y-3);ctx.stroke();ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(p.x,p.y-4,p.r*.8,0,PI2);ctx.fill();ctx.restore()}
  else if(k==="drop"){ctx.fillStyle="rgba(150,205,240,.9)";ctx.beginPath();ctx.ellipse(p.x,p.y,p.r*.8,p.r*1.8,0,0,PI2);ctx.fill()}
  ctx.globalAlpha=1}
function drawSurfaceSnow(){
 if(!snowy()||mode!=="christmas")return;
 const now=performance.now();
 for(const el of [tree,stage.querySelector(".ws-santa"),stage.querySelector(".ws-sleigh")]){
  if(!el||!el.isConnected)continue;
  const st=el.__wsSnow;if(!st||st.amount<.35)continue;
  const r=el.getBoundingClientRect();if(r.width<2||r.height<2)continue;
  const fade=st.melting?Math.max(0,st.amount/Math.max(st.startAmount,.1)):1;
  const h=Math.max(1,Math.min(st.amount,12));
  g.save();g.globalAlpha=fade;g.beginPath();g.moveTo(r.left+r.width*.08,r.top+3);
  g.quadraticCurveTo(r.left+r.width*.25,r.top-h*.15,r.left+r.width*.42,r.top+1);
  g.quadraticCurveTo(r.left+r.width*.68,r.top-h*.55,r.left+r.width*.92,r.top+2);
  g.lineTo(r.left+r.width*.9,r.top+h);g.quadraticCurveTo(r.left+r.width*.5,r.top+h*.75,r.left+r.width*.1,r.top+h*.65);g.closePath();
  const grad=g.createLinearGradient(0,r.top-h,0,r.top+h+3);grad.addColorStop(0,"#ffffff");grad.addColorStop(.65,"#f5fbff");grad.addColorStop(1,"rgba(190,222,244,.92)");
  g.fillStyle=grad;g.shadowColor="rgba(80,135,170,.45)";g.shadowBlur=4;g.fill();g.restore();
 }
}
function draw(){
  g.clearRect(0,0,W,H);
  underDrawerG.clearRect(0,0,W,H);
  for(const a of amb)drawItem(a,a.a===undefined?1:a.a);
  drawDrift(underDrawerG);
  drawSurfaceSnow();
  for(const p of P){
    if(p.behindDrawer){const f=clamp(p.life/p.max,0,1);drawItem(p,Math.min(1,f*2),underDrawerG);continue}
    const f=clamp(p.life/p.max,0,1);
    if(p.k==="ring"){g.strokeStyle="rgba("+p.col+","+(f*.9).toFixed(2)+")";g.lineWidth=2.2;g.beginPath();g.arc(p.x,p.y,p.r,0,PI2);g.stroke();continue}
    if(p.k==="spark"){g.globalAlpha=Math.min(1,f*1.6);g.strokeStyle=p.col;g.lineWidth=p.r;g.lineCap="round";g.beginPath();g.moveTo(p.x-p.vx*.035,p.y-p.vy*.035);g.lineTo(p.x,p.y);g.stroke();g.globalAlpha=1;continue}
    drawItem(p,Math.min(1,f*2))}}
let last=performance.now(),lastPaint=0;
function frame(now){
 if(document.hidden){last=now;requestAnimationFrame(frame);return}
 if(now-lastPaint<33){requestAnimationFrame(frame);return}
 const dt=Math.min(.05,(now-last)/1000);last=now;lastPaint=now;
 if(mode!=="none"){update(dt,now/1000);draw()}else{g.clearRect(0,0,W,H);underDrawerG.clearRect(0,0,W,H)}
 requestAnimationFrame(frame)
}


// Les flocons se déposent aussi sur la scène de Noël et les éléments de la navbar.
function dressWinterSurfaces(){
 if(!snowy())return;
 [tree,stage.querySelector(".ws-santa"),stage.querySelector(".ws-sleigh")].filter(Boolean).forEach(el=>el.classList.add("ws-fx-surface"));
}
let drawerSnowCut=0,drawerSnowTarget=0;

/* ---------- Boutons givrés ---------- */
const BTN="button,.btn,[role=button],input[type=button],input[type=submit],input[type=reset],a[role=button],summary[role=button]";
function dress(root){
  if(mode==="none")return;const list=root.matches&&root.matches(BTN)?[root]:[];root.querySelectorAll&&root.querySelectorAll(BTN).forEach(b=>list.push(b));
  for(const b of list){if(b.__wsFx||b.closest("#platformOpeningSplash"))continue;b.__wsFx=1;b.classList.add("ws-fxbtn");let bi="none";try{bi=getComputedStyle(b).backgroundImage}catch(_){}if(bi==="none")b.classList.add("ws-fxtex")}dressWinterSurfaces()}
let dressQ=false;
new MutationObserver(records=>{
 if(dressQ)return;dressQ=true;
 requestAnimationFrame(()=>{dressQ=false;for(const record of records){for(const node of record.addedNodes){if(node&&node.nodeType===1&&node!==canvas&&node!==underDrawerCanvas&&node!==stage)dress(node)}}});
}).observe(document.body,{childList:true,subtree:true});

/* ---------- Touche n'importe où ---------- */
let lastTap=0;
document.addEventListener("pointerdown",e=>{
  enableWind();if(RM||mode==="none")return;const n=performance.now();if(n-lastTap<45)return;lastTap=n;
  if(snowy()&&mode==="christmas"){
   const x=e.clientX,y=e.clientY;
   for(const el of [tree,stage.querySelector(".ws-santa"),stage.querySelector(".ws-sleigh")]){
    if(!el||!el.isConnected)continue;const r=el.getBoundingClientRect(),st=el.__wsSnow;
    if(st&&st.amount>.25&&x>=r.left-5&&x<=r.right+5&&y>=r.top-10&&y<=r.bottom){
     const amount=st.amount,nPieces=Math.max(10,Math.round(r.width/3));
     for(let i=0;i<nPieces;i++)add({k:"shard",x:r.left+r.width*rnd(.08,.92),y:r.top+rnd(0,amount),vx:rnd(-120,120),vy:rnd(-150,-25),gy:560,drag:.98,life:rnd(.8,1.6),max:1.6,r:rnd(2,5),rot:rnd(0,PI2),vr:rnd(-8,8),col:"225,244,255"});
     st.amount=0;st.melting=false;st.deadline=0;return;
    }
   }
  }
  const btn=e.target&&e.target.closest?e.target.closest(BTN):null;tapEffect(e.clientX,e.clientY,btn)},{capture:true,passive:true});

/* ---------- Saison ---------- */
function applyMode(){
  document.body.classList.toggle("ws-season-active",mode!=="none");
  document.body.classList.toggle("ws-christmas",mode==="christmas");
  ["snowy","valentine","gabon"].forEach(c=>document.body.classList.remove("ws-fx-"+c));
  if(snowy())document.body.classList.add("ws-fx-snowy");else if(mode==="valentine"||mode==="gabon")document.body.classList.add("ws-fx-"+mode);
  document.body.classList.toggle("ws-valentine",mode==="valentine");
  garland.style.display=mode!=="none"&&(snowy())?"block":"none";tree.style.display="block";ground.style.display=snowy()?"block":"none";renderFestiveStage();tree.__wsSnow={amount:0,melting:false,deadline:0,startAmount:0};[stage.querySelector(".ws-santa"),stage.querySelector(".ws-sleigh")].filter(Boolean).forEach(el=>el.__wsSnow={amount:0,melting:false,deadline:0,startAmount:0});
  document.querySelectorAll(".ws-fxbtn").forEach(b=>{b.classList.remove("ws-fxbtn","ws-fxtex","ws-cracked");b.__wsFx=0});
  acc=0;depth=0;snowHoldUntil=0;P.length=0;fillAmbient();dress(document.body)}
function banner(){if(document.querySelector(".ws-newyear-banner"))return;const b=document.createElement("div");b.className="ws-newyear-banner";b.textContent="🎆 BONNE ANNÉE 2027 🎉";document.body.appendChild(b);setTimeout(()=>b.remove(),6500);for(let i=0;i<5;i++)setTimeout(()=>firework(W*(.15+Math.random()*.7),H*(.2+Math.random()*.3),NY,44),i*450)}
setInterval(()=>{if(document.hidden)return;const d=localParts();if(!forcedMode()&&!window.__wsFxManual){const m=dateMode();if(m!==mode){mode=m;applyMode()}}
  if(mode==="newyear"&&d.month===12&&d.day===28&&d.hour===0){let seen=false;try{seen=localStorage.getItem("webschool-newyear-"+d.year)==="shown"}catch(_){}if(!seen){banner();try{localStorage.setItem("webschool-newyear-"+d.year,"shown")}catch(_){}}}},60000);

window.wsFx={mode:()=>mode,setMode(m){if(!VALID.includes(m))return;window.__wsFxManual=true;mode=m;applyMode()},tap(x,y,el){tapEffect(x,y,el)},drawerOpen(rect){if(!snowy()||RM)return;document.body.classList.add("ws-drawer-open");drawerSnowTarget=Math.max(0,Math.min(W,rect.right));const x=drawerSnowTarget;for(let y=Math.max(8,rect.top+12);y<Math.min(H,rect.bottom);y+=Math.max(24,H/18))snowPuff(x,y)},drawerClose(){drawerSnowTarget=0;document.body.classList.remove("ws-drawer-open")},banner};
resize();applyMode();
/* Quand le clavier mobile apparaît, le manteau de neige du bas est balayé vers le haut puis retombe. */
let wsKeyboardOpen=false,wsLastViewport=window.innerHeight;
function wsKeyboardSnowSweep(){if(RM||!snowy())return;const n=Math.max(28,Math.min(90,Math.round(W/8)));for(let i=0;i<n;i++){const x=rnd(0,W),y=H-rnd(0,34);add({k:i%3===0?"shard":"dot",x,y,vx:rnd(-95,95),vy:-rnd(100,260),gy:rnd(300,520),drag:rnd(.978,.993),life:rnd(1.2,2.3),max:2.3,r:i%3===0?rnd(3,8):rnd(1.8,3.8),rot:rnd(0,6.28),vr:rnd(-8,8),col:"225,244,255"})}}
function wsCheckKeyboard(){const h=window.visualViewport?window.visualViewport.height:window.innerHeight;const open=window.innerHeight-h>120||wsLastViewport-h>120;if(open&&!wsKeyboardOpen)wsKeyboardSnowSweep();wsKeyboardOpen=open;wsLastViewport=h}
if(window.visualViewport)window.visualViewport.addEventListener("resize",wsCheckKeyboard);window.addEventListener("resize",wsCheckKeyboard);
if(!RM)requestAnimationFrame(frame);
})();

