(function(){
"use strict";
var dds=[].slice.call(document.querySelectorAll(".dd"));
function closeAll(except){dds.forEach(function(d){if(d!==except){d.classList.remove("open");var b=d.querySelector("button");if(b)b.setAttribute("aria-expanded","false");}});}
dds.forEach(function(d){var b=d.querySelector(":scope > button");if(!b)return;b.addEventListener("click",function(e){e.stopPropagation();var open=d.classList.toggle("open");b.setAttribute("aria-expanded",String(open));closeAll(d);});});
document.addEventListener("click",function(e){if(!e.target.closest||!e.target.closest(".dd"))closeAll(null);});
dds.forEach(function(d){d.querySelectorAll(".dd-menu a").forEach(function(a){a.addEventListener("click",function(){closeAll(null);});});});
document.addEventListener("keydown",function(e){if(e.key!=="Escape")return;var open=document.querySelector(".dd.open");var toggle=open?open.querySelector(":scope > button"):null;var focusInside=open&&document.activeElement&&open.contains(document.activeElement);closeAll(null);if(focusInside&&toggle)toggle.focus();});
[].slice.call(document.querySelectorAll("[data-scan-mode]")).forEach(function(el){
 el.addEventListener("click",function(){
  var mode=el.getAttribute("data-scan-mode");
  var nav=document.getElementById("scanner-nav-button");
  var drawer=document.getElementById("oddity-scanner-drawer");
  if(nav&&drawer&&drawer.hidden)nav.click();
  var sel=document.getElementById("scanner-mode");
  if(sel){sel.value=mode;sel.dispatchEvent(new Event("change",{bubbles:true}));}
  if(drawer)drawer.scrollIntoView({behavior:window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});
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
(function(){"use strict";var hero=document.querySelector(".design-hero");if(!hero)return;function setPaused(p){hero.classList.toggle("hero-paused",p);}if(window.IntersectionObserver)new IntersectionObserver(function(e){setPaused(!e[0].isIntersecting||document.hidden);},{threshold:0.02}).observe(hero);document.addEventListener("visibilitychange",function(){setPaused(document.hidden);});
document.addEventListener("keydown",function(e){var toggle=document.activeElement&&document.activeElement.closest?document.activeElement.closest(".dd > button"):null;if(toggle&&(e.key==="ArrowDown"||e.key==="ArrowUp")){e.preventDefault();var dd=toggle.parentElement;if(!dd.classList.contains("open"))toggle.click();var menuItems=[].slice.call(dd.querySelectorAll(".dd-menu a,.dd-menu button"));var target=e.key==="ArrowDown"?menuItems[0]:menuItems[menuItems.length-1];if(target)target.focus();return;}var open=document.querySelector(".dd.open");if(!open)return;var items=[].slice.call(open.querySelectorAll(".dd-menu a,.dd-menu button"));var i=items.indexOf(document.activeElement);if(e.key==="ArrowDown"||e.key==="ArrowUp"||e.key==="Home"||e.key==="End"){e.preventDefault();var n=e.key==="Home"?0:e.key==="End"?items.length-1:e.key==="ArrowDown"?(i+1)%items.length:(i-1+items.length)%items.length;if(items[n])items[n].focus();}if(e.key==="Tab"){open.classList.remove("open");var tb=open.querySelector(":scope > button");if(tb)tb.setAttribute("aria-expanded","false");}});})();
