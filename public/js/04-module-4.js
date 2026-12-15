
(function(){
  const $ = id => document.getElementById(id);
  const editable = el => !!(el && el.closest && el.closest('input,textarea,select,[contenteditable="true"],[contenteditable=""],[role="textbox"]'));
  // Ne jamais intercepter wheel/touchmove : le navigateur garde le défilement natif
  // vertical sur toutes les pages, y compris les panneaux et les appareils tactiles.
  // Tout clic dans la zone principale referme le tiroir latéral.
  document.addEventListener('click', e => {
    const drawer = $('appDrawer');
    if (drawer && drawer.classList.contains('open') && !drawer.contains(e.target) && e.target !== $('menuToggle')) {
      drawer.classList.remove('open');
      $('drawerBackdrop')?.classList.add('hidden');
      window.wsFx?.drawerClose?.();
    }
  }, true);
  // Aucun bouton « Réduire » n'est ajouté aux panneaux, y compris à la connexion.
})();
