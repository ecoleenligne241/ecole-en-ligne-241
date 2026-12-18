/* CODE 01 — garde-fou indépendant contre un écran d'ouverture bloqué.
   Le démarrage normal reste prioritaire. Si Supabase ou une initialisation attend
   indéfiniment, cette sécurité rend l'interface à nouveau accessible. */
(function () {
  "use strict";
  var completed = false;
  var timer = window.setTimeout(function () {
    if (completed) return;
    var splash = document.getElementById("platformOpeningSplash");
    if (!document.body.classList.contains("ws241-opening-active") && (!splash || splash.classList.contains("hidden"))) {
      completed = true;
      return;
    }
    var splashUnused = document.getElementById("platformOpeningSplash");
    var body = document.body;
    if (splash && !splash.classList.contains("hidden")) {
      splash.classList.add("leaving");
      window.setTimeout(function () {
        splash.classList.add("hidden");
      }, 250);
    }
    if (body && body.classList.contains("ws241-opening-active")) {
      body.classList.remove("ws241-opening-active");
      body.style.removeProperty("overflow");
    }
    document.documentElement.style.removeProperty("overflow");
    window.dispatchEvent(new CustomEvent("webschool:startup-watchdog", {
      detail: { recovered: true }
    }));
    console.warn("[Web School 241] Garde-fou de démarrage activé : écran d'ouverture libéré.");
  }, 9000);

  window.addEventListener("webschool:startup-complete", function () {
    completed = true;
    window.clearTimeout(timer);
  }, { once: true });
})();