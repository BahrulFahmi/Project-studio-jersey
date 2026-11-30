// Vector motifs. Every draw function paints in centimetres inside (0,0)-(w,h).
const TAU = Math.PI * 2;
const poly = (c, pts) => { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fill(); };
const tile = (w, h, sx, sy, fn) => { for (let j = -1; j * sy < h + sy; j++) for (let i = -1; i * sx < w + sx; i++) fn(i * sx, j * sy, i, j); };

export const MOTIFS = {
  kawung: { name: 'Kawung', tile: 7, draw(c, w, h, s, a, b) {
    tile(w, h, s, s, (x, y) => {
      for (let k = 0; k < 4; k++) {
        c.save(); c.translate(x + s / 2, y + s / 2); c.rotate(Math.PI / 4 + k * Math.PI / 2);
        c.fillStyle = a; c.beginPath(); c.ellipse(s * .34, 0, s * .29, s * .17, 0, 0, TAU); c.fill();
        c.fillStyle = b; c.beginPath(); c.ellipse(s * .34, 0, s * .14, s * .03, 0, 0, TAU); c.fill();
        c.restore();
      }
      c.fillStyle = b; poly(c, [[x + s / 2, y + s * .43], [x + s * .57, y + s / 2], [x + s / 2, y + s * .57], [x + s * .43, y + s / 2]]);
      c.fillStyle = b; poly(c, [[x, y - s * .08], [x + s * .08, y], [x, y + s * .08], [x - s * .08, y]]);
    });
  } },
  tumpal: { name: 'Tumpal', tile: 4, draw(c, w, h, s, a, b) {
    const n = Math.max(1, Math.round(w / s)), d = w / n;
    c.fillStyle = a; c.fillRect(0, 0, w, h * .1); c.fillRect(0, h * .9, w, h * .1);
    for (let i = 0; i < n; i++) {
      c.fillStyle = a; poly(c, [[i * d, h * .86], [(i + .5) * d, h * .16], [(i + 1) * d, h * .86]]);
      c.fillStyle = b; poly(c, [[(i + .3) * d, h * .78], [(i + .5) * d, h * .46], [(i + .7) * d, h * .78]]);
    }
  } },
  parang: { name: 'Parang', tile: 6, draw(c, w, h, s, a, b) {
    c.save(); c.translate(w / 2, h / 2); c.rotate(-Math.PI / 4); const r = Math.hypot(w, h) / 2 + s;
    for (let y = -Math.ceil(r / s) * s; y < r; y += s) {
      c.fillStyle = b; c.fillRect(-r, y - s * .05, 2 * r, s * .1);
      for (let x = -Math.ceil(r / s) * s; x < r; x += s * .6) {
        c.fillStyle = a; c.beginPath(); c.moveTo(x, y + s * .12);
        c.bezierCurveTo(x + s * .5, y + s * .1, x + s * .05, y + s * .5, x + s * .5, y + s * .88);
        c.bezierCurveTo(x - s * .05, y + s * .86, x + s * .2, y + s * .45, x, y + s * .12); c.fill();
      }
    }
    c.restore();
  } },
  wajik: { name: 'Wajik', tile: 8, draw(c, w, h, s, a, b) {
    tile(w, h, s, s * 1.2, (x, y) => {
      const m = (k, f) => { c.fillStyle = f; poly(c, [[x + s / 2, y + s * .6 - s * .6 * k], [x + s / 2 + s / 2 * k, y + s * .6], [x + s / 2, y + s * .6 + s * .6 * k], [x + s / 2 - s / 2 * k, y + s * .6]]); };
      m(.96, a); c.globalCompositeOperation = 'destination-out'; m(.74, '#000'); c.globalCompositeOperation = 'source-over'; m(.56, b); m(.26, a);
    });
  } },
  ombak: { name: 'Ombak', tile: 5, draw(c, w, h, s, a, b) {
    for (let j = -1, y = -s; y < h + s; y += s * .6, j++) {
      c.strokeStyle = j % 3 ? a : b; c.lineWidth = s * .2; c.beginPath();
      for (let x = -s; x <= w + s; x += s / 2) { const up = Math.round(x / (s / 2)) % 2; x === -s ? c.moveTo(x, y + (up ? s * .4 : 0)) : c.lineTo(x, y + (up ? s * .4 : 0)); }
      c.stroke();
    }
  } },
  garis: { name: 'Garis', tile: 4, draw(c, w, h, s, a, b) {
    for (let i = 0, x = 0; x < w; x += s, i++) { c.fillStyle = a; c.fillRect(x, 0, s * .5, h); c.fillStyle = b; c.fillRect(x + s * .7, 0, s * .08, h); }
  } },
  catur: { name: 'Catur', tile: 4, draw(c, w, h, s, a) {
    c.fillStyle = a; tile(w, h, s, s, (x, y, i, j) => { if ((i + j) & 1) c.fillRect(x, y, s, s); });
  } },
  titik: { name: 'Titik', tile: 3, draw(c, w, h, s, a, b) {
    tile(w, h, s, s * .866, (x, y, i, j) => { c.fillStyle = (i + j) % 4 ? a : b; c.beginPath(); c.arc(x + (j & 1 ? s / 2 : 0), y, s * .26, 0, TAU); c.fill(); });
  } },
  surya: { name: 'Surya', tile: 4, single: true, draw(c, w, h, s, a, b) {
    const r = Math.min(w, h) / 2; c.save(); c.translate(w / 2, h / 2); c.scale(w / 2 / r, h / 2 / r);
    const n = 24;
    for (let i = 0; i < n; i++) { c.save(); c.rotate(i / n * TAU); c.fillStyle = i % 2 ? a : b; poly(c, [[r * .66, -r * .075], [i % 2 ? r * .86 : r, 0], [r * .66, r * .075]]); c.restore(); }
    const disc = (k, f) => { c.fillStyle = f; c.beginPath(); c.arc(0, 0, r * k, 0, TAU); c.fill(); };
    disc(.62, a); disc(.53, b);
    for (let i = 0; i < 16; i++) { c.save(); c.rotate(i / 16 * TAU); c.fillStyle = a; c.beginPath(); c.ellipse(r * .4, 0, r * .11, r * .045, 0, 0, TAU); c.fill(); c.restore(); }
    disc(.25, a); disc(.17, b);
    for (let i = 0; i < 8; i++) { c.save(); c.rotate(i / 8 * TAU); c.fillStyle = a; poly(c, [[0, -r * .03], [r * .14, 0], [0, r * .03]]); c.restore(); }
    c.restore();
  } },
};

export const SHAPES = {
  kotak: ['Kotak', (c, w, h) => c.rect(0, 0, w, h)],
  lingkaran: ['Lingkaran', (c, w, h) => c.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, TAU)],
  segitiga: ['Segitiga', (c, w, h) => { c.moveTo(w / 2, 0); c.lineTo(w, h); c.lineTo(0, h); c.closePath(); }],
  bintang: ['Bintang', (c, w, h) => { for (let i = 0; i < 10; i++) { const r = i % 2 ? .2 : .5, t = i / 10 * TAU - Math.PI / 2; c[i ? 'lineTo' : 'moveTo'](w * (.5 + Math.cos(t) * r), h * (.5 + Math.sin(t) * r)); } c.closePath(); }],
};
