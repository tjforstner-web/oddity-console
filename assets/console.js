(function(){
"use strict";
var dds=[].slice.call(document.querySelectorAll(".dd"));
function closeAll(except){dds.forEach(function(d){if(d!==except){d.classList.remove("open");var b=d.querySelector("button");if(b)b.setAttribute("aria-expanded","false");}});}
dds.forEach(function(d){var b=d.querySelector(":scope > button");if(!b)return;b.addEventListener("click",function(e){e.stopPropagation();var open=d.classList.toggle("open");b.setAttribute("aria-expanded",String(open));closeAll(d);});});
document.addEventListener("click",function(){closeAll(null);});
document.addEventListener("keydown",function(e){if(e.key==="Escape")closeAll(null);});
[].slice.call(document.querySelectorAll("[data-scan-mode]")).forEach(function(el){
 el.addEventListener("click",function(){
  var mode=el.getAttribute("data-scan-mode");
  var nav=document.getElementById("scanner-nav-button");
  var drawer=document.getElementById("oddity-scanner-drawer");
  if(nav&&drawer&&drawer.hidden)nav.click();
  var sel=document.getElementById("scanner-mode");
  if(sel){sel.value=mode;sel.dispatchEvent(new Event("change",{bubbles:true}));}
  if(drawer)drawer.scrollIntoView({behavior:"smooth"});
  closeAll(null);
 });
});
})();
(function(){
"use strict";
var stage=document.querySelector(".design-cover-stage");
var cover=document.querySelector(".design-cover");
if(!stage||!cover)return;
var eyes=[
 {el:document.querySelector(".design-eyelid-left"),x:.612,y:.298,w:.036,h:.040},
 {el:document.querySelector(".design-eyelid-right"),x:.760,y:.260,w:.050,h:.042}
];
function alignEyelids(){
 var w=stage.clientWidth,h=stage.clientHeight;
 var nw=cover.naturalWidth||1808,nh=cover.naturalHeight||946;
 if(!w||!h)return;
 var pos=getComputedStyle(cover).objectPosition.split(/\s+/);
 var px=parseFloat(pos[0])/100,py=parseFloat(pos[1]||"0")/100;
 if(!isFinite(px))px=.69;
 if(!isFinite(py))py=0;
 var scale=Math.max(w/nw,h/nh),rw=nw*scale,rh=nh*scale;
 var ox=(w-rw)*px,oy=(h-rh)*py;
 eyes.forEach(function(eye){
  if(!eye.el)return;
  eye.el.style.left=(ox+eye.x*rw)+"px";
  eye.el.style.top=(oy+eye.y*rh)+"px";
  eye.el.style.width=(eye.w*rw)+"px";
  eye.el.style.height=(eye.h*rh)+"px";
 });
 [].slice.call(stage.querySelectorAll(".design-orb")).forEach(function(orb){
  var cx=parseFloat(orb.getAttribute("data-x")),cy=parseFloat(orb.getAttribute("data-y")),d=parseFloat(orb.getAttribute("data-w"))*rw;
  if(!isFinite(cx)||!isFinite(cy)||!isFinite(d))return;
  orb.style.left=(ox+cx*rw-d/2)+"px";
  orb.style.top=(oy+cy*rh-d/2)+"px";
  orb.style.width=d+"px";
  orb.style.height=d+"px";
 });
}
if(cover.complete)alignEyelids();else cover.addEventListener("load",alignEyelids,{once:true});
if(window.ResizeObserver)new ResizeObserver(alignEyelids).observe(stage);
window.addEventListener("resize",alignEyelids,{passive:true});
})();
(function(){
"use strict";
var hero=document.querySelector(".design-hero");
var stage=document.querySelector(".design-cover-stage");
if(!hero||!stage)return;
var reduce=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
if(reduce)return;
var targetX=0,targetY=0,curX=0,curY=0,raf=0;
function onMove(e){
  var r=hero.getBoundingClientRect();
  var nx=((e.clientX-r.left)/r.width)*2-1;
  var ny=((e.clientY-r.top)/r.height)*2-1;
  targetX=Math.max(-1,Math.min(1,nx));
  targetY=Math.max(-1,Math.min(1,ny));
  if(!raf)raf=requestAnimationFrame(tick);
}
function tick(){
  curX+=(targetX-curX)*0.07;
  curY+=(targetY-curY)*0.07;
  var ry=curX*-11;
  var rx=curY*5;
  stage.style.transform="rotateY("+ry+"deg) rotateX("+rx+"deg) scale(1.045)";
  if(Math.abs(targetX-curX)>0.001||Math.abs(targetY-curY)>0.001){
    raf=requestAnimationFrame(tick);
  }else{
    raf=0;
  }
}
hero.addEventListener("mousemove",onMove,{passive:true});
hero.addEventListener("mouseleave",function(){
  targetX=0;targetY=0;
  if(!raf)raf=requestAnimationFrame(tick);
},{passive:true});
})();
