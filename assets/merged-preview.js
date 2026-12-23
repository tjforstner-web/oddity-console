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
 {el:document.querySelector(".design-eyelid-left"),x:.608,y:.292,w:.044,h:.052},
 {el:document.querySelector(".design-eyelid-right"),x:.754,y:.252,w:.066,h:.056}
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
}
if(cover.complete)alignEyelids();else cover.addEventListener("load",alignEyelids,{once:true});
if(window.ResizeObserver)new ResizeObserver(alignEyelids).observe(stage);
window.addEventListener("resize",alignEyelids,{passive:true});
})();
