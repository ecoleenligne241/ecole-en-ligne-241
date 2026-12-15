
(function () {
  const editable = (node) => {
    if (!node || !node.closest) return false;
    return !!node.closest('input:not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]), textarea, [contenteditable="true"], [contenteditable=""], [role="textbox"]');
  };
  document.addEventListener('selectstart', function (event) {
    if (!editable(event.target)) event.preventDefault();
  }, true);
  document.addEventListener('contextmenu', function (event) {
    if (!editable(event.target)) event.preventDefault();
  }, true);
  document.addEventListener('dragstart', function (event) {
    if (!editable(event.target)) event.preventDefault();
  }, true);
  document.addEventListener('selectionchange', function () {
    const active = document.activeElement;
    if (editable(active)) return;
    const selection = window.getSelection && window.getSelection();
    if (selection && selection.rangeCount) selection.removeAllRanges();
  }, true);
  document.addEventListener('copy', function (event) {
    if (!editable(event.target)) event.preventDefault();
  }, true);
  document.addEventListener('cut', function (event) {
    if (!editable(event.target)) event.preventDefault();
  }, true);
})();
