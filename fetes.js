/* Décors de saison : hiver du 1er au 29 décembre, nouvelle année du 30 décembre au 5 janvier. */
(function(){
  var d=new Date(), m=d.getMonth()+1, j=d.getDate();
  var mode=window.__fete||((m===12&&j<=29)?'noel':((m===12&&j>=30)||(m===1&&j<=5))?'an':'');
  if(!mode) return;
  var an=m===12?d.getFullYear()+1:d.getFullYear(), calme=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  var base=window.__feteBase||'';
  var css=document.createElement('style');
  css.textContent='.fete{position:fixed;pointer-events:none;z-index:2147483000}'
    +'.fete-on body{padding-top:62px}.fete-on body[data-page="accueil"] .hero{min-height:calc(100svh - 86px)}'
    +'.fete-g{position:absolute;top:-6px;left:0;width:100%;height:120px;overflow:hidden;z-index:50}'
    +'.fete-t{position:absolute;top:0;width:429px;height:120px}.fete-t>img{position:absolute;inset:0;width:429px;height:120px}'
    +'.fete-t .fond{filter:drop-shadow(0 5px 6px rgba(10,20,48,.22))}'
    +'.fete-l{animation:fete-lueur 1.8s ease-in-out infinite}.fete-l+.fete-l{animation-delay:-.9s}'
    +'.fete-bo{position:absolute;transform-origin:50% 0;animation:fete-balance 3s ease-in-out infinite alternate;will-change:transform}'
    +'.fete-bo i{display:block;margin:0 auto;width:1px;background:#c89a3c}.fete-bo img{display:block;width:100%;filter:drop-shadow(0 4px 4px rgba(10,20,48,.3))}'
    +'.fete-c{inset:0;width:100%;height:100%}'
    +'.fete-k{right:8px;bottom:calc(82px + env(safe-area-inset-bottom));display:flex;align-items:flex-end;gap:1px;transition:opacity .7s,transform .7s}'
    +'.fete-k span{display:block;animation:fete-pose .7s cubic-bezier(.3,1.5,.5,1) both}'
    +'.fete-k img{display:block;transform-origin:50% 100%;animation:fete-saut 2.6s ease-in-out infinite;filter:drop-shadow(0 5px 5px rgba(10,20,48,.3))}'
    +'html.fete-noel .pf-dd::after{content:"";position:absolute;left:-3px;top:-17px;width:42px;height:35px;background:url('+base+'noel-bonnet.webp) center/contain no-repeat;pointer-events:none;z-index:3;transform-origin:40% 90%;animation:fete-bonnet 4s ease-in-out infinite;filter:drop-shadow(0 2px 2px rgba(10,20,48,.3))}'
    +'.fete-b{left:50%;top:0;width:min(94vw,640px);margin-left:calc(min(94vw,640px)/-2);filter:drop-shadow(0 14px 16px rgba(10,20,48,.3));animation:fete-mont 9s cubic-bezier(.2,.6,.4,1) forwards}'
    +'.fete-p{bottom:calc(92px + env(safe-area-inset-bottom));left:14px;background:#1d5058;color:#e4fa8f;font:700 14px/1 "DM Sans",system-ui,sans-serif;padding:11px 16px;border-radius:12px;white-space:nowrap;box-shadow:0 8px 24px rgba(10,20,48,.25);transition:opacity .6s}'
    +'@keyframes fete-lueur{0%,100%{opacity:.15}50%{opacity:1}}'
    +'@keyframes fete-balance{from{transform:rotate(-7deg)}to{transform:rotate(7deg)}}'
    +'@keyframes fete-pose{from{transform:translateY(-60px);opacity:0}}'
    +'@keyframes fete-saut{0%,62%,100%{transform:none}68%{transform:scale(1.08,.9)}76%{transform:translateY(-11px) rotate(-5deg)}84%{transform:translateY(0) rotate(3deg)}90%{transform:scale(1.04,.96)}}'
    +'@keyframes fete-bonnet{0%,80%,100%{transform:rotate(-10deg)}86%{transform:rotate(-19deg)}92%{transform:rotate(-5deg)}}'
    +'@keyframes fete-mont{0%{transform:translateY(105vh)}25%{transform:translateY(20vh) rotate(-1.5deg)}65%{transform:translateY(16vh) rotate(1.5deg)}100%{transform:translateY(-70vh)}}'
    +'@media(min-width:901px){.fete-p,.fete-k{bottom:16px}}'
    +(calme?'.fete-l,.fete-bo,.fete-k span,.fete-k img,html.fete-noel .pf-dd::after{animation:none!important}':'');
  document.head.appendChild(css);
  function el(tag,cls,parent){ var e=document.createElement(tag); if(cls) e.className=cls; (parent||document.body).appendChild(e); return e; }
  function add(tag,cls){ var e=el(tag,'fete '+cls); e.setAttribute('aria-hidden','true'); return e; }
  function img(src,cls,parent){ var e=el('img',cls,parent); e.alt=''; e.src=base+src; return e; }
  function sortir(e,apres){ setTimeout(function(){ e.style.opacity=0; setTimeout(function(){ e.remove(); },900); },apres); }
  document.documentElement.classList.add('fete-on','fete-'+mode);
  /* guirlande : feuillage, deux séries de lumières qui alternent, boules qui se balancent */
  var g=add('div','fete-g'), boules=[[.04,'red',18,8],[.13,'gold',13,5],[.24,'silver',16,2],[.34,'lime',13,5],[.43,'red',14,9],[.57,'gold',19,9],[.66,'teal',13,5],[.74,'red',17,2],[.875,'silver',12,2],[.95,'gold',14,8]];
  function guirlande(){ g.textContent=''; var W=document.documentElement.clientWidth, n=Math.ceil(W/429), debut=(W-n*429)/2;
    for(var i=0;i<n;i++){ var t=el('div','fete-t',g); t.style.left=(debut+i*429)+'px';
      img('noel-guirlande.webp','fond',t); img('noel-lueur0.webp','fete-l',t); img('noel-lueur1.webp','fete-l',t);
      boules.forEach(function(b,k){ var z=.75-1.05*Math.pow(Math.abs(Math.sin(b[0]*Math.PI*2)),.85), d=el('div','fete-bo',t);
        d.style.cssText='left:'+(b[0]*429-b[2]/2)+'px;top:'+((1.46-z)*125/3.5-2)+'px;width:'+b[2]+'px;animation-duration:'+(2.2+(k%4)*.45)+'s;animation-delay:-'+(k*.7)+'s';
        el('i','',d).style.height=b[3]+'px'; img('noel-'+b[1]+'.webp','',d); }); } }
  guirlande(); var large=innerWidth; addEventListener('resize',function(){ if(innerWidth!==large){ large=innerWidth; guirlande(); } });
  var p=add('div','fete-p'); p.textContent=mode==='noel'?'Joyeuses fêtes':'Bonne année '+an+' !'; sortir(p,8000);
  if(mode==='noel'){ var k=add('div','fete-k');
    [[0,40],[2,34],[1,42]].forEach(function(c,i){ var sp=el('span','',k); sp.style.animationDelay=(.3+i*.18)+'s'; var im=img('noel-cadeau'+c[0]+'.webp','',sp); im.style.width=c[1]+'px'; im.style.animationDelay=(1.4+i*.3)+'s'; });
    sortir(k,12000); }
  else if(an===2027&&!calme){ var bb=add('img','fete-b'); bb.alt=''; bb.src=base+'an-ballons.webp'; setTimeout(function(){ bb.remove(); },9200); }
  if(calme) return;
  var cols=['#f4c95d','#e4fa8f','#fff3c4','#c8303a'];
  /* neige en profondeur ou feux d'artifice */
  var c=add('canvas','fete-c'), x2=c.getContext('2d'), w, h, P=[], next=0;
  function size(){ var r=Math.min(devicePixelRatio||1,1.5); w=innerWidth; h=innerHeight; c.width=w*r; c.height=h*r; x2.setTransform(r,0,0,r,0,0); }
  size(); addEventListener('resize',size);
  /* un flocon net et un flocon flou, dessinés une fois */
  function flocon(flou){ var o=document.createElement('canvas'); o.width=o.height=64; var g=o.getContext('2d');
    var d=g.createRadialGradient(32,32,0,32,32,30); d.addColorStop(0,'rgba(255,255,255,1)'); d.addColorStop(flou?.25:.6,flou?'rgba(244,249,255,.8)':'rgba(240,247,255,.95)'); d.addColorStop(.75,'rgba(150,180,220,'+(flou?.14:.4)+')'); d.addColorStop(1,'rgba(150,180,220,0)'); g.fillStyle=d; g.fillRect(0,0,64,64); return o; }
  function cristal(){ var o=document.createElement('canvas'); o.width=o.height=64; var g=o.getContext('2d'); g.translate(32,32); g.lineCap='round';
    [['rgba(90,130,190,.55)',5],['#fff',2.6]].forEach(function(s){ g.strokeStyle=s[0]; g.lineWidth=s[1]; for(var i=0;i<6;i++){ g.save(); g.rotate(i*Math.PI/3); g.beginPath(); g.moveTo(0,0); g.lineTo(0,-27); g.moveTo(0,-12); g.lineTo(-8,-20); g.moveTo(0,-12); g.lineTo(8,-20); g.moveTo(0,-20); g.lineTo(-5,-25); g.moveTo(0,-20); g.lineTo(5,-25); g.stroke(); g.restore(); } }); return o; }
  if(mode==='noel'){ var net=flocon(), doux=flocon(1), cr=cristal(), N=w<700?48:110;
    for(var f=0;f<N;f++){ var z=Math.pow(Math.random(),2.2), k=f%11===0; P.push({x:Math.random()*w,y:Math.random()*h,s:k?11+z*10:4+z*16,v:.3+z*1.15,a:Math.random()*6,i:k?cr:(z>.6?doux:net),o:k?.95:.95-z*.35,rot:Math.random()*6,k:k}); } }
  function burst(){ var cx=w*(.15+Math.random()*.7), cy=h*(.12+Math.random()*.35), col=cols[Math.random()*cols.length|0]; for(var q=0;q<56;q++){ var a=q/56*6.283+Math.random()*.1, sp=(q%2?1.2:2.4)+Math.random(); P.push({x:cx,y:cy,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,l:1,c:col}); } }
  (function tick(ts){ x2.clearRect(0,0,w,h);
    if(mode==='noel'){ P.forEach(function(o){ o.y+=o.v; o.a+=.012; o.x+=Math.sin(o.a)*.4; if(o.y>h+20){ o.y=-20; o.x=Math.random()*w; }
      x2.globalAlpha=o.o; if(o.k){ o.rot+=.006; x2.save(); x2.translate(o.x,o.y); x2.rotate(o.rot); x2.drawImage(o.i,-o.s/2,-o.s/2,o.s,o.s); x2.restore(); } else x2.drawImage(o.i,o.x-o.s/2,o.y-o.s/2,o.s,o.s); }); }
    else { if((ts||0)>next){ burst(); next=(ts||0)+1000; } P=P.filter(function(o){ return o.l>0; }); x2.lineCap='round'; P.forEach(function(o){ o.x+=o.vx; o.y+=o.vy; o.vy+=.022; o.vx*=.985; o.vy*=.99; o.l-=.012; x2.globalAlpha=Math.max(o.l,0); x2.beginPath(); x2.moveTo(o.x-o.vx*5,o.y-o.vy*5); x2.lineTo(o.x,o.y); x2.lineWidth=3; x2.strokeStyle=o.c; x2.shadowColor=o.c; x2.shadowBlur=8; x2.stroke(); }); }
    x2.globalAlpha=1; requestAnimationFrame(tick); })(0);
})();
