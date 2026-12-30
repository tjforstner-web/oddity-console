(function(){
"use strict";
var dds=[].slice.call(document.querySelectorAll(".dd"));
function setOpen(d,open){
 var b=d.querySelector(":scope > button"),m=d.querySelector(":scope > .dd-menu");
 d.classList.toggle("open",open);
 if(b)b.setAttribute("aria-expanded",String(open));
 if(m)m.hidden=!open;
}
function closeAll(except,restoreFocus){
 dds.forEach(function(d){
  if(d===except)return;
  var wasOpen=d.classList.contains("open");
  setOpen(d,false);
  if(restoreFocus&&wasOpen&&d.contains(document.activeElement)){
   var b=d.querySelector(":scope > button");if(b)b.focus();
  }
 });
}
dds.forEach(function(d){
 var b=d.querySelector(":scope > button"),m=d.querySelector(":scope > .dd-menu");
 if(!b||!m)return;
 m.hidden=true;
 b.addEventListener("click",function(e){
  e.stopPropagation();
  var open=!d.classList.contains("open");
  closeAll(d,false);
  setOpen(d,open);
 });
 d.addEventListener("focusout",function(){
  window.setTimeout(function(){
   if(!d.contains(document.activeElement))setOpen(d,false);
  },0);
 });
});
document.addEventListener("click",function(e){
 if(!e.target.closest||!e.target.closest(".dd"))closeAll(null,false);
});
dds.forEach(function(d){
 d.querySelectorAll(".dd-menu a").forEach(function(a){
  a.addEventListener("click",function(){closeAll(null,false);});
 });
});
[].slice.call(document.querySelectorAll("[data-scan-mode]")).forEach(function(el){
 el.addEventListener("click",function(){
  var mode=el.getAttribute("data-scan-mode");
  var nav=document.getElementById("scanner-nav-button");
  var drawer=document.getElementById("oddity-scanner-drawer");
  if(nav&&drawer&&drawer.hidden){
   var disclosure=el.closest(".dd");
   var disclosureTrigger=disclosure&&disclosure.querySelector(":scope > button");
   if(disclosureTrigger)disclosureTrigger.focus();
   nav.click();
  }
  var sel=document.getElementById("scanner-mode");
  if(sel){sel.value=mode;sel.dispatchEvent(new Event("change",{bubbles:true}));}
  if(drawer)drawer.scrollIntoView({
   behavior:window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",
   block:"start"
  });
  closeAll(null,false);
 });
});
window.ApexNavDisclosures={closeAll:closeAll,setOpen:setOpen};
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
var ornamentsRevealed=false,revealScheduled=false;
function revealWhenStable(width,height){
 if(ornamentsRevealed||revealScheduled)return;
 revealScheduled=true;
 var frames=0;
 function check(){
  var currentWidth=stage.clientWidth,currentHeight=stage.clientHeight;
  if(currentWidth!==width||currentHeight!==height){
   revealScheduled=false;
   alignEyelids();
   return;
  }
  if(++frames<2){window.requestAnimationFrame(check);return;}
  revealScheduled=false;
  ornamentsRevealed=true;
  eyes.forEach(function(eye){if(eye.el)eye.el.style.visibility="visible";});
  [].slice.call(stage.querySelectorAll(".design-orb")).forEach(function(orb){
   orb.style.visibility="visible";
  });
 }
 window.requestAnimationFrame(check);
}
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
 revealWhenStable(w,h);
}
if(cover.complete)alignEyelids();else cover.addEventListener("load",alignEyelids,{once:true});
if(window.ResizeObserver)new ResizeObserver(alignEyelids).observe(stage);
window.addEventListener("resize",alignEyelids,{passive:true});
})();
(function(){
"use strict";
var hero=document.querySelector(".design-hero");
if(!hero)return;
function setPaused(paused){hero.classList.toggle("hero-paused",paused);}
if(window.IntersectionObserver){
 new IntersectionObserver(function(entries){
  if(entries[0])setPaused(!entries[0].isIntersecting||document.hidden);
 },{threshold:0.02}).observe(hero);
}
document.addEventListener("visibilitychange",function(){setPaused(document.hidden);});
})();
(function(){
"use strict";
document.addEventListener("keydown",function(e){
 var trigger=e.target&&e.target.closest?e.target.closest(".dd > button"):null;
 if(trigger&&(e.key==="ArrowDown"||e.key==="ArrowUp")){
  e.preventDefault();
  var dd=trigger.parentElement;
  if(!dd.classList.contains("open")){
   var api=window.ApexNavDisclosures;
   if(api)api.setOpen(dd,true);
  }
  var menuItems=[].slice.call(dd.querySelectorAll(".dd-menu a,.dd-menu button"));
  var target=e.key==="ArrowDown"?menuItems[0]:menuItems[menuItems.length-1];
  if(target)target.focus();
  return;
 }
 var open=document.querySelector(".dd.open");
 if(!open)return;
 if(e.key==="Escape"){
  e.preventDefault();
  var closeApi=window.ApexNavDisclosures;
  if(closeApi)closeApi.closeAll(null,true);
  return;
 }
 var items=[].slice.call(open.querySelectorAll(".dd-menu a,.dd-menu button"));
 var i=items.indexOf(document.activeElement);
 if(i<0)return;
 if(e.key==="ArrowDown"||e.key==="ArrowUp"||e.key==="Home"||e.key==="End"){
  e.preventDefault();
  var n=e.key==="Home"?0:e.key==="End"?items.length-1:
   e.key==="ArrowDown"?(i+1)%items.length:(i-1+items.length)%items.length;
  if(items[n])items[n].focus();
 }
});
})();
