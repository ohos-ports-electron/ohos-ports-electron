'use strict';
// Minimal DOM/canvas shim for headless terminal image integration tests.
class ImageDataShim {
  constructor(a, b, c) {
    if (typeof a === 'number') {
      this.width = a | 0;
      this.height = b | 0;
      this.data = new Uint8ClampedArray(this.width * this.height * 4);
    } else {
      const src = a instanceof Uint8ClampedArray ? a : new Uint8ClampedArray(a.buffer || a, a.byteOffset || 0, a.byteLength || a.length);
      this.data = new Uint8ClampedArray(src);
      this.width = b | 0;
      this.height = c | 0;
    }
  }
}
class CanvasContext2D {
  constructor(canvas) { this.canvas = canvas; }
  _data() {
    const w = this.canvas.width | 0, h = this.canvas.height | 0;
    if (!this.canvas._pixels || this.canvas._pixels.length !== w * h * 4) {
      this.canvas._pixels = new Uint8ClampedArray(w * h * 4);
    }
    return this.canvas._pixels;
  }
  createImageData(w, h) { return new ImageDataShim(w, h); }
  putImageData(img, dx, dy) {
    const d = this._data(), w = this.canvas.width;
    for (let y = 0; y < img.height; y++) {
      const s = (y * img.width) * 4;
      const t = ((dy + y) * w + dx) * 4;
      d.set(img.data.subarray(s, s + img.width * 4), t);
    }
  }
  getImageData(x, y, w, h) {
    const d = this._data(), out = new Uint8ClampedArray(w * h * 4), cw = this.canvas.width;
    for (let r = 0; r < h; r++) {
      const s = ((y + r) * cw + x) * 4;
      out.set(d.subarray(s, s + w * 4), r * w * 4);
    }
    return new ImageDataShim(out, w, h);
  }
  drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh) {
    if (arguments.length === 3) { dx = sx; dy = sy; sx = 0; sy = 0; sw = src.width; sh = src.height; dw = src.width; dh = src.height; }
    else if (arguments.length === 5) { dx = sx; dy = sy; dw = sw; dh = sh; sx = 0; sy = 0; sw = src.width; sh = src.height; }
    const sd = src._pixels;
    if (!sd) return;
    const dd = this._data(), cw = this.canvas.width;
    for (let y = 0; y < dh; y++) {
      const syy = Math.min(src.height - 1, Math.floor(sy + (y + 0.5) * sh / dh));
      for (let x = 0; x < dw; x++) {
        const sxx = Math.min(src.width - 1, Math.floor(sx + (x + 0.5) * sw / dw));
        const si = (syy * src.width + sxx) * 4;
        const di = ((dy + y) * cw + dx + x) * 4;
        dd[di] = sd[si]; dd[di + 1] = sd[si + 1]; dd[di + 2] = sd[si + 2]; dd[di + 3] = sd[si + 3];
      }
    }
  }
  clearRect(x, y, w, h) {
    const d = this._data(), cw = this.canvas.width;
    for (let yy = y; yy < y + h; yy++) {
      if (yy < 0 || yy >= this.canvas.height) continue;
      for (let xx = Math.max(0, x); xx < Math.min(cw, x + w); xx++) d[(yy * cw + xx) * 4 + 3] = 0;
    }
  }
  fillRect() {}
  save() {}
  restore() {}
  scale() {}
  translate() {}
}
class CanvasShim {
  constructor() { this.width = 0; this.height = 0; this.style = {}; this.classList = { add() {}, remove() {} }; this._pixels = null; this._ctx = null; }
  getContext(type) { if (type !== '2d') return null; if (!this._ctx) this._ctx = new CanvasContext2D(this); return this._ctx; }
  remove() {}
  appendChild() {}
  insertBefore() {}
  addEventListener() {}
  removeEventListener() {}
}
function install() {
  const doc = {
    createElement(tag) {
      if (tag === 'canvas') return new CanvasShim();
      return { style: {}, classList: { add() {}, remove() {} }, appendChild() {}, insertBefore() {}, remove() {}, addEventListener() {} };
    }
  };
  globalThis.ImageData = ImageDataShim;
  globalThis.document = doc;
  globalThis.window = globalThis;
  globalThis.screen = { width: 1024, height: 768 };
}
module.exports = { install, CanvasShim, ImageDataShim };