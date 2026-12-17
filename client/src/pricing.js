// Price rules shared by the landing page calculator and the Pesanan step. The numbers live in server/catalog.json.
let pending = null;
// Forgets the loaded catalog, so the next loadCatalog() asks the server again (after the admin saves).
export const forgetCatalog = () => { pending = null; };
export const loadCatalog = () => pending ||= fetch('/api/catalog').then(r => { if (!r.ok) throw new Error('http ' + r.status); return r.json(); }).catch(e => { pending = null; throw e; });

export const rupiah = n => (n < 0 ? '-Rp' : 'Rp') + Math.abs(Math.round(n)).toLocaleString('id-ID');
export const fabricsOf = c => (c?.fabricGroups || []).flatMap(g => g.fabrics.map(([name, add]) => ({ name, add, group: g })));
export const fabricBy = (c, name) => fabricsOf(c).find(f => f.name === name) || fabricsOf(c)[0] || null;

// Extra for a collar; a product whose only collar comes with it (jacket, hoodie) pays nothing.
export const collarAdd = (c, model, collar) => c?.products?.[model]?.collarIncluded ? 0 : c?.collars?.[collar] || 0;
// Price of one piece of a product with a collar, fabric and size; null when the product has no price yet.
export function unitPrice(c, { model, collar, fabric, size }) {
  const base = c?.products?.[model]?.price; if (base == null) return null;
  return base + collarAdd(c, model, collar) + (fabricBy(c, fabric)?.add || 0) + (c.sizes?.[size] || 0);
}

// lines: [{ model, collar, fabric, qty: { S: 2, M: 5, ... } }]. Returns every part of the bill and the total.
export function estimate(c, lines, { express = false } = {}) {
  const rows = lines.map(l => {
    const sizes = Object.entries(l.qty || {}).filter(([, n]) => n > 0).map(([size, n]) => ({ size, n, each: unitPrice(c, { ...l, size }) }));
    const n = sizes.reduce((a, s) => a + s.n, 0), priced = sizes.every(s => s.each != null);
    return { ...l, sizes, n, priced, sum: priced ? sizes.reduce((a, s) => a + s.n * s.each, 0) : 0, fabricInfo: fabricBy(c, l.fabric) };
  });
  const n = rows.reduce((a, r) => a + r.n, 0);
  const canExpress = n > 0 && rows.every(r => r.n === 0 || r.fabricInfo?.group.express);
  const ex = c?.express, expressFee = express && canExpress && ex ? n * (n <= ex.upTo ? ex.small : ex.large) : 0;
  const so = c?.smallOrder, smallFee = n > 0 && so && n < so.under ? so.fee : 0;
  const subtotal = rows.reduce((a, r) => a + r.sum, 0);
  return { rows, n, subtotal, canExpress, expressFee, smallFee, total: subtotal + expressFee + smallFee, priced: rows.every(r => r.priced) };
}
