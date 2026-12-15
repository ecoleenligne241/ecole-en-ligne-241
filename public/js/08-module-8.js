(function(){
 if(window.__wsButtonFeedbackInstalled)return;window.__wsButtonFeedbackInstalled=true;
 document.addEventListener("pointerdown",function(e){
  var b=e.target.closest("button,.btn,[role=button]");if(!b||b.disabled||b.getAttribute("aria-disabled")==="true")return;
  b.classList.add("ws-button-pressed");
  clearTimeout(b.__wsPressedTimer);
  b.__wsPressedTimer=setTimeout(function(){b.classList.remove("ws-button-pressed")},220);
 },true);
 document.addEventListener("click",function(e){
  var b=e.target.closest("button,.btn,[role=button]");if(!b||b.disabled||b.getAttribute("aria-disabled")==="true")return;
  b.classList.add("ws-button-pressed");
  clearTimeout(b.__wsPressedTimer);
  b.__wsPressedTimer=setTimeout(function(){b.classList.remove("ws-button-pressed")},180);
 },true);
})();