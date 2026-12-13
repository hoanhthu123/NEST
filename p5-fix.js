// Fix for p5 1.x on iPhone Safari (loaded right after p5, before the sketches).
//
// While setup() runs, p5 hides every canvas it creates (data-hidden="true", visibility: hidden) and,
// once setup() is done, shows them again with `delete canvas.dataset.hidden`. On iPhone Safari that
// delete throws "Unable to delete property.", so p5 stops halfway: every canvas stays invisible and
// nothing is ever drawn (only the page background shows).
//
// Here each new canvas is shown straight away instead (the attribute is removed the normal way),
// so p5 never needs that delete. Nothing else about p5 changes.
(() => {
  if (typeof p5 === "undefined") return;
  const createCanvas = p5.prototype.createCanvas;
  p5.prototype.createCanvas = function () {
    const result = createCanvas.apply(this, arguments);
    const c = (result && result.elt) || this.canvas;
    if (c && c.hasAttribute && c.hasAttribute("data-hidden")) {
      c.removeAttribute("data-hidden");
      c.style.visibility = "";
    }
    return result;
  };
})();

