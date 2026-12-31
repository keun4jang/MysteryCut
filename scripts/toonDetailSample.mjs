import fs from "node:fs";
const I=JSON.parse(fs.readFileSync("out/lib/package/icons.json","utf8")).icons;let uid=0;
const lib=(k,x,y,w,extra="")=>{if(!I[k]){console.log("없음",k);return""}const id="i"+uid+++"_";const b=I[k].body.replace(/id="([^"]+)"/g,(m,a)=>`id="${id}${a}"`).replace(/url\(#([^)]+)\)/g,(m,a)=>`url(#${id}${a})`).replace(/href="#([^"]+)"/g,(m,a)=>`href="#${id}${a}"`);return `<g ${extra}><svg x="${x}" y="${y}" width="${w}" height="${w}" viewBox="0 0 32 32">${b}</svg></g>`};
const K="#17121a";const ln=(w=6)=>`stroke="${K}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
const R=(s=>()=>(s=(s*16807)%2147483647)/2147483647)(7);
const defs=`<defs>
<linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1a14"/><stop offset=".55" stop-color="#6b4426"/><stop offset="1" stop-color="#4a2d1b"/></linearGradient>
<linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5e3b22"/><stop offset="1" stop-color="#1c100b"/></linearGradient>
<linearGradient id="post" x1="0" x2="1"><stop offset="0" stop-color="#b9814a"/><stop offset=".35" stop-color="#8f5b30"/><stop offset="1" stop-color="#4a2b17"/></linearGradient>
<linearGradient id="skin" x1="0" x2="1" y2=".4"><stop offset="0" stop-color="#c98f68"/><stop offset=".6" stop-color="#f0bd92"/><stop offset="1" stop-color="#ffdcae"/></linearGradient>
<linearGradient id="shirt" x1="0" x2="1"><stop offset="0" stop-color="#8d8c86"/><stop offset=".6" stop-color="#d9d3c2"/><stop offset="1" stop-color="#fff1cf"/></linearGradient>
<linearGradient id="vest" x1="0" x2="1"><stop offset="0" stop-color="#2b2a2c"/><stop offset=".7" stop-color="#584a3e"/><stop offset="1" stop-color="#8a6b4a"/></linearGradient>
<linearGradient id="pant" x1="0" x2="1"><stop offset="0" stop-color="#23242c"/><stop offset=".7" stop-color="#454552"/><stop offset="1" stop-color="#77695e"/></linearGradient>
<linearGradient id="cap" x1="0" x2="1"><stop offset="0" stop-color="#33302e"/><stop offset=".7" stop-color="#6a5b49"/><stop offset="1" stop-color="#a58358"/></linearGradient>
<radialGradient id="glow"><stop offset="0" stop-color="#ffd27a" stop-opacity=".85"/><stop offset=".4" stop-color="#ffab45" stop-opacity=".32"/><stop offset="1" stop-color="#ff9a30" stop-opacity="0"/></radialGradient>
<radialGradient id="vig" cx=".55" cy=".48" r=".75"><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#050308" stop-opacity=".85"/></radialGradient>
<linearGradient id="moon" x1="0" x2="1" y2="1"><stop offset="0" stop-color="#9fc0ff" stop-opacity=".35"/><stop offset="1" stop-color="#9fc0ff" stop-opacity="0"/></linearGradient>
<linearGradient id="hole" x1="0" x2="1"><stop offset="0" stop-color="#0c0706"/><stop offset="1" stop-color="#2e1a0f"/></linearGradient>
<linearGradient id="brass" x1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0b0"/><stop offset=".5" stop-color="#d59f3c"/><stop offset="1" stop-color="#7a4c17"/></linearGradient>
<filter id="b6"><feGaussianBlur stdDeviation="6"/></filter><filter id="b14"><feGaussianBlur stdDeviation="14"/></filter><filter id="b3"><feGaussianBlur stdDeviation="2.4"/></filter></defs>`;
const grain=(x,y,w,h,n,c="#2b170c")=>{let s="";for(let i=0;i<n;i++){const gx=x+R()*w,gy=y+R()*h,l=60+R()*200;s+=`<path d="M${gx},${gy} q${R()*8-4},${l/2} 0,${Math.min(l,y+h-gy)}" stroke="${c}" stroke-width="${1.5+R()*2.5}" opacity="${.2+R()*.35}" fill="none"/>`}return s};
const caption=(a,b,c,d)=>`<g font-family="Malgun Gothic,sans-serif"><rect x="146" y="1206" width="788" height="346" rx="14" fill="#0c0b10" opacity=".96"/><rect x="146" y="1206" width="5" height="346" fill="#e0a54a"/><text x="195" y="1290" font-size="64" font-weight="800" fill="#ffd48a">${a}</text><text x="195" y="1376" font-size="64" font-weight="800" fill="#ffd48a">${b}</text><rect x="195" y="1410" width="700" height="1.5" fill="#444"/><text x="195" y="1464" font-size="38" fill="#eee">${c}</text><text x="195" y="1516" font-size="38" fill="#eee">${d}</text></g><text x="52" y="258" font-size="30" font-weight="700" fill="#fff" opacity=".6" font-family="Arial">@mystery.cut</text>`;
// ── 장면 1: 맥주홀
let hall=`<rect width="1080" height="1920" fill="url(#wall)"/>`;
for(let i=0;i<7;i++){const x=i*180-40;hall+=`<rect x="${x}" y="560" width="172" height="390" fill="#53331d" stroke="#2c1a10" stroke-width="5"/><rect x="${x+20}" y="590" width="132" height="330" fill="#613d23" stroke="#301c10" stroke-width="4"/><path d="M${x+24},916 V594 H${x+148}" stroke="#946239" stroke-width="3" fill="none" opacity=".6"/>`}
hall+=`<rect y="545" width="1080" height="22" fill="#8a5a31" stroke="#2c1a10" stroke-width="4"/>`;
for(const x of [150,470]){hall+=`<path d="M${x-95},530 V290 Q${x-95},170 ${x},170 Q${x+95},170 ${x+95},290 V530 Z" fill="#22314f" stroke="#2a180e" stroke-width="16"/><path d="M${x-80},520 V292 Q${x-80},186 ${x},186 V520 Z" fill="#35507f" opacity=".7"/><path d="M${x},176 V528 M${x-92},300 H${x+92} M${x-92},410 H${x+92}" stroke="#2a180e" stroke-width="8"/><circle cx="${x+38}" cy="250" r="${x==470?26:0}" fill="#f4efd0"/>`}
hall+=`<polygon points="380,530 565,530 760,1500 330,1500" fill="url(#moon)" filter="url(#b14)"/>`;
for(let i=0;i<4;i++)hall+=`<polygon points="0,${40+i*42} 1080,${10+i*42} 1080,${28+i*42} 0,${62+i*42}" fill="${i%2?"#3a2416":"#24150d"}"/>`;
for(const x of [60,330,600,900])hall+=`<path d="M${x},0 h62 l-10,190 h-42 Z" fill="#4c2f1b" ${ln(5)}/>`;
hall+=`<rect y="950" width="1080" height="970" fill="url(#floor)"/>`;
for(let i=-12;i<=12;i++)hall+=`<path d="M${600+i*62},950 L${600+i*300},1920" stroke="#1d110a" stroke-width="4" opacity=".75"/>`;
for(const y of [985,1040,1120,1240,1400,1620])hall+=`<path d="M0,${y} H1080" stroke="#1d110a" stroke-width="3" opacity=".45"/>`;
// 긴 탁자·의자·맥주잔
const table=(x,y,s)=>`<g transform="translate(${x},${y}) scale(${s})"><ellipse cx="0" cy="8" rx="290" ry="22" fill="#000" opacity=".5" filter="url(#b6)"/><path d="M-225,-120 l-22,122 h30 l22,-122Z M225,-120 l22,122 h-30 l-22,-122Z" fill="#4b2c18" ${ln(5)}/><path d="M-205,-50 H205" stroke="#3a2212" stroke-width="16"/><path d="M-280,-150 H250 L280,-120 H-300 Z" fill="#a06b3c" ${ln(5)}/><rect x="-300" y="-120" width="580" height="22" fill="#6f4524" ${ln(5)}/><path d="M-250,-140 H200" stroke="#d29a5f" stroke-width="4" opacity=".7"/>${lib("beer-mug",-190,-262,125)}${lib("beer-mug",70,-250,112)}</g>`;
hall+=table(190,1030,.72)+table(205,1165,1);
// 벽 등
hall+=`<circle cx="310" cy="470" r="150" fill="url(#glow)" opacity=".5"/><path d="M310,560 v-60" stroke="${K}" stroke-width="9"/><path d="M282,500 q28,-72 56,0 Z" fill="#ffd98a" ${ln(5)}/>`;
// 기둥
hall+=`<ellipse cx="850" cy="1165" rx="210" ry="30" fill="#000" opacity=".6" filter="url(#b14)"/><rect x="725" y="0" width="235" height="1150" fill="url(#post)" ${ln(8)}/>${grain(735,0,215,1140,60)}<rect x="700" y="1080" width="285" height="85" fill="url(#post)" ${ln(8)}/><path d="M705,1090 H980" stroke="#e1ab6d" stroke-width="5" opacity=".6"/><path d="M700,150 H985 L960,230 H725 Z" fill="url(#post)" ${ln(8)}/><path d="M738,235 V1075" stroke="#eab778" stroke-width="7" opacity=".5"/><circle cx="845" cy="420" r="20" fill="#4a2b17" opacity=".7"/><circle cx="845" cy="420" r="10" fill="#2b170c"/>`;
// 파낸 구멍
hall+=`<path d="M738,745 L842,738 L848,930 L736,938 Z" fill="url(#hole)" ${ln(8)}/><path d="M748,760 l26,-8 M752,800 l18,60 M838,760 l-14,50 M760,926 l60,-10" stroke="#8a5a31" stroke-width="5" opacity=".8"/><path d="M738,938 L848,930 L858,946 L728,956Z" fill="#d49a5c" ${ln(4)}/>`;
// 떼어 낸 판자
hall+=`<g transform="translate(985,1170) rotate(9)"><rect x="-55" y="-215" width="110" height="215" fill="url(#post)" ${ln(7)}/>${grain(-50,-210,100,200,14)}</g>`;
// 인물(무릎 꿇고 끌질)
const man=`<g transform="translate(500,1165)"><ellipse cx="20" cy="10" rx="230" ry="26" fill="#000" opacity=".6" filter="url(#b14)"/>
<path d="M-150,-10 Q-165,-45 -120,-50 L-60,-52 L-50,4 L-140,6 Z" fill="#2c1d16" ${ln()}/><path d="M-140,-2 H-55" stroke="#6b4a35" stroke-width="5"/>
<path d="M-70,-200 Q-120,-120 -100,-20 L-20,0 Q30,0 70,-4 L82,-48 Q20,-60 0,-80 L40,-190 Z" fill="url(#pant)" ${ln()}/><path d="M-58,-60 Q-30,-40 20,-48 M-70,-110 Q-50,-90 -20,-92" stroke="#15161c" stroke-width="5" fill="none"/>
<path d="M-20,-215 Q70,-235 120,-175 Q150,-150 142,-100 L150,-30 L88,-26 L78,-110 Q40,-120 -10,-120 Z" fill="url(#pant)" ${ln()}/><path d="M92,-160 Q110,-140 112,-112" stroke="#a08f7d" stroke-width="6" fill="none" opacity=".8"/>
<path d="M82,-38 L152,-40 Q200,-30 208,2 L84,6 Z" fill="#5a3a26" ${ln()}/><path d="M84,-4 H206" stroke="#23140d" stroke-width="8"/><path d="M118,-32 l22,10 M112,-20 l24,8" stroke="#d2a679" stroke-width="4"/>
<path d="M-86,-205 Q-110,-330 -40,-420 Q20,-450 78,-415 Q104,-320 74,-196 Q0,-170 -86,-205Z" fill="url(#shirt)" ${ln()}/>
<path d="M-80,-200 Q-104,-330 -44,-414 L-8,-428 Q22,-350 60,-330 L84,-330 Q92,-260 72,-196 Q0,-172 -80,-200Z" fill="url(#vest)" ${ln()}/><path d="M-60,-240 Q-30,-226 10,-232 M-72,-300 Q-50,-290 -30,-300" stroke="#1a1719" stroke-width="5" fill="none" opacity=".8"/><circle cx="62" cy="-292" r="6" fill="#d9b36c"/><circle cx="64" cy="-252" r="6" fill="#d9b36c"/><circle cx="58" cy="-214" r="6" fill="#d9b36c"/>
<path d="M-4,-438 L52,-446 L48,-398 Q20,-380 -8,-404Z" fill="#d39a70" ${ln()}/><path d="M-22,-424 Q14,-388 66,-420 L74,-394 Q20,-360 -34,-398Z" fill="url(#shirt)" ${ln(5)}/>
<path d="M-54,-560 Q-60,-660 40,-664 Q122,-660 124,-582 L128,-560 Q150,-532 146,-522 Q140,-512 124,-514 L122,-482 Q116,-446 66,-440 Q0,-436 -30,-474 Q-54,-510 -54,-560Z" fill="url(#skin)" ${ln()}/>
<path d="M66,-440 Q0,-436 -30,-474 Q-10,-470 0,-490 Q30,-462 122,-476 Q112,-446 66,-440Z" fill="#8a6048" opacity=".45"/>
<path d="M-56,-590 Q-66,-540 -40,-500 L-22,-512 Q-26,-560 -8,-590Z" fill="#3b2619" ${ln(5)}/>
<path d="M-28,-548 Q-52,-560 -48,-528 Q-42,-500 -20,-508Z" fill="#dda57b" ${ln(5)}/><path d="M-38,-536 Q-28,-534 -30,-520" stroke="#8a5a3e" stroke-width="4" fill="none"/>
<path d="M66,-568 Q84,-580 104,-570" stroke="#3b2619" stroke-width="10" fill="none" stroke-linecap="round"/><ellipse cx="88" cy="-546" rx="15" ry="13" fill="#fff" ${ln(4)}/><circle cx="94" cy="-544" r="8" fill="#4a3020"/><circle cx="97" cy="-547" r="3" fill="#fff"/><path d="M72,-552 Q88,-564 104,-552" stroke="${K}" stroke-width="6" fill="none"/>
<path d="M92,-486 Q106,-490 118,-486" stroke="#7a3f33" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M70,-512 Q62,-498 68,-488" stroke="#a86f50" stroke-width="4" fill="none"/>
<path d="M30,-474 Q70,-456 116,-474" stroke="#6d4a38" stroke-width="16" opacity=".18" fill="none"/>
<path d="M-72,-592 Q-84,-690 20,-704 Q120,-706 134,-616 Q176,-606 186,-584 Q140,-590 110,-592 Q20,-606 -72,-592Z" fill="url(#cap)" ${ln()}/><path d="M-60,-612 Q30,-634 132,-612" stroke="#241f1d" stroke-width="6" fill="none"/><path d="M30,-702 Q20,-660 34,-622 M-20,-694 Q-44,-660 -40,-618" stroke="#241f1d" stroke-width="4" fill="none" opacity=".7"/><circle cx="30" cy="-703" r="8" fill="#241f1d"/>
<path d="M-50,-396 Q-88,-370 -70,-310 Q-40,-240 60,-236 Q80,-262 66,-290 Q0,-300 -4,-360 Q-12,-410 -50,-396Z" fill="url(#shirt)" ${ln()}/><path d="M-50,-340 Q-30,-300 10,-284 M-60,-366 q18,16 34,14" stroke="#77746c" stroke-width="5" fill="none"/>
<path d="M44,-296 L82,-292 L76,-230 L38,-236Z" fill="#f6ecd2" ${ln(5)}/>
<path d="M76,-288 Q130,-296 172,-318 L186,-276 Q130,-246 74,-236Z" fill="url(#skin)" ${ln()}/>
<g transform="translate(196,-300)"><path d="M-20,-22 Q10,-40 34,-22 Q46,0 32,24 Q4,38 -18,22Z" fill="url(#skin)" ${ln(5)}/><path d="M4,-30 Q30,-34 40,-20 M8,-12 Q34,-14 42,-2 M8,6 Q30,6 40,14" stroke="#8f5a3c" stroke-width="5" fill="none"/></g>
<g transform="translate(212,-318) rotate(8)"><rect x="-26" y="-13" width="70" height="26" rx="10" fill="#b9743a" ${ln(5)}/><rect x="44" y="-8" width="80" height="16" fill="#cfd6de" ${ln(4)}/><path d="M46,-5 H118" stroke="#fff" stroke-width="4"/></g>
<path d="M50,-404 Q92,-400 104,-352 L70,-300 L30,-330Z" fill="url(#shirt)" ${ln()}/>
<path d="M84,-352 Q134,-366 158,-404 L128,-440 Q104,-396 62,-372Z" fill="url(#skin)" ${ln()}/>
<g transform="translate(150,-440) rotate(58)"><rect x="-9" y="-80" width="18" height="150" rx="7" fill="#b9743a" ${ln(5)}/><rect x="-44" y="-112" width="88" height="44" rx="8" fill="#7e8794" ${ln(6)}/><path d="M-36,-102 H34" stroke="#dfe6ee" stroke-width="6"/><path d="M-26,-14 Q0,-30 26,-12 Q34,8 24,26 Q0,36 -24,24Z" fill="url(#skin)" ${ln(5)}/><path d="M-20,-2 H26 M-20,12 H26" stroke="#8f5a3c" stroke-width="4"/></g></g>`;
let chips="";for(let i=0;i<26;i++){const x=640+R()*230,y=1120+R()*75;chips+=`<path d="M${x},${y} q10,-14 24,-4 q-8,12 -24,4Z" fill="${["#d9a566","#b9793f","#efc78c"][i%3]}" stroke="#4a2b17" stroke-width="2.5"/>`}
for(let i=0;i<9;i++)chips+=`<path d="M${735-R()*60},${800+R()*200} l${8+R()*10},${-6} l4,10Z" fill="#f0c98d" stroke="#5a371d" stroke-width="2"/>`;
const lantern=`<circle cx="668" cy="1075" r="430" fill="url(#glow)" style="mix-blend-mode:screen"/><g transform="translate(668,1168)"><path d="M-34,-128 Q0,-196 34,-128" fill="none" stroke="${K}" stroke-width="8"/><path d="M-26,-128 H26 L34,-104 H-34Z" fill="#5d6672" ${ln(5)}/><path d="M-34,-104 Q-48,-60 -34,-26 H34 Q48,-60 34,-104Z" fill="#ffe7a6" ${ln(5)}/><path d="M0,-88 Q20,-58 0,-34 Q-20,-58 0,-88Z" fill="#ff9d2e"/><path d="M0,-66 Q9,-50 0,-36 Q-9,-50 0,-66Z" fill="#fff6d0"/><path d="M-20,-104 V-26 M20,-104 V-26" stroke="${K}" stroke-width="4"/><rect x="-42" y="-26" width="84" height="26" rx="5" fill="#5d6672" ${ln(5)}/></g>`;
let dust="";for(let i=0;i<40;i++)dust+=`<circle cx="${420+R()*420}" cy="${450+R()*650}" r="${1.5+R()*3.5}" fill="#ffe0a0" opacity="${.25+R()*.5}"/>`;
const wrap=(b)=>`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1080 1920" width="1080" height="1920">${defs}${b}</svg>`;
fs.writeFileSync("out/art/n1.svg",wrap(`<g>${hall}</g>`+man+chips+lantern+dust+`<rect width="1080" height="1920" fill="url(#vig)"/>`+caption("밤마다 몰래 숨어들어","연설대 뒤편 나무","Every night he sneaked in","and began hollowing out")));
const pick=["skull","crocodile","airplane","ship","locomotive","motorcycle","mantelpiece-clock","old-key","scroll","compass","oil-lamp","microscope","military-helmet","military-medal","camera-with-flash","telephone","violin","crown","coin","gem-stone","horse","wolf","dog-face","hammer-and-wrench"];
let s="";pick.forEach((k,i)=>s+=lib(k,(i%6)*230+25,(i/6|0)*230+25,180));
fs.writeFileSync("out/art/lib.svg",`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1380" height="920"><rect width="100%" height="100%" fill="#8a96a8"/>${s}</svg>`);
