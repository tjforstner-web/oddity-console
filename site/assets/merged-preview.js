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
