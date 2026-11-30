import { useEffect, useId, useRef, useState } from 'react';
import { commit, toast } from './store.js';

const ICON = {
  select: '<path d="m3 2 10 5.2-4.4 1.4L6.8 13z"/>', hand: '<path d="M5 8V3.8a1 1 0 0 1 2 0V7m0-4.200a1 1 0 0 1 2 0V7m0-3.200a1 1 0 0 1 2 0V8m0-2.200a1 1 0 0 1 2 0V10c0 2.5-1.7 4.2-4 4.200S5.3 13 4.3 11.200L2.8 8.700c-.5-1 .8-1.8 1.5-1L5 8.5"/>',
  image: '<rect x="2" y="3" width="12" height="10" rx="1.5"/><circle cx="5.5" cy="6.5" r="1"/><path d="m3 12 4-3.5 2.5 2L12 8l2 2"/>', text: '<path d="M3 4V3h10v1M8 3v10M6 13h4"/>', shape: '<rect x="2" y="2" width="7" height="7" rx="1"/><circle cx="10.5" cy="10.5" r="3.5"/>',
  eye: '<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/>', off: '<path d="M2 2l12 12M6 3.800c.6-.2 1.3-.3 2-.3 4 0 6.5 4.5 6.5 4.500s-.8 1.5-2.3 2.800M9.5 12.300c-.5.1-1 .2-1.5.2C4 12.5 1.5 8 1.5 8s.8-1.5 2.2-2.7"/>',
  undo: '<path d="M6 3 3 6l3 3M3 6h6.500a3.5 3.5 0 0 1 0 7H6"/>', redo: '<path d="m10 3 3 3-3 3M13 6H6.500a3.5 3.5 0 0 0 0 7H10"/>', plus: '<path d="M8 3v10M3 8h10"/>', minus: '<path d="M3 8h10"/>', fit: '<path d="M2.5 6V2.500H6M10 2.500h3.500V6M13.5 10v3.500H10M6 13.500H2.500V10"/>',
  reset: '<path d="M3 8a5 5 0 1 1 1.5 3.500M3 12V8.500h3.5"/>', spin: '<ellipse cx="8" cy="8" rx="6.5" ry="3"/><path d="m10 9.5 2 1-1 2"/>', camera: '<rect x="1.5" y="4.5" width="13" height="9" rx="1.5"/><circle cx="8" cy="9" r="2.5"/><path d="m5.5 4.5 1-2h3l1 2"/>',
  file: '<path d="M4 1.500h5.500L12.5 5v9.500H4zM9.5 1.500V5h3"/>', folder: '<path d="M1.5 4h4.500l1.5 2h7v7.500h-13z"/>', save: '<path d="M2.5 2.500h9l2 2v9h-11zM5 2.500v4h5.500v-4M5 13.500V9.500h6v4"/>', help: '<circle cx="8" cy="8" r="6.5"/><path d="M6 6.300a2 2 0 1 1 2.8 1.800c-.6.3-.8.6-.8 1.400M8 11.700v.1"/>', down: '<path d="m4 6 4 4 4-4"/>', up: '<path d="m4 10 4-4 4 4"/>',
  hanger: '<path d="M8 6V4.800a1.6 1.6 0 1 1 1.6-1.600M8 6l6.5 5c.6.5.3 1.5-.6 1.500H2.100c-.9 0-1.2-1-.6-1.500z"/>', tag: '<path d="M2 2h5.500l6.5 6.5-5.5 5.500L2 7.500z"/><circle cx="5" cy="5" r="1"/>', ruler: '<path d="M2 5h12v6H2zM5 5v2.500M8 5v3.500M11 5v2.5"/>', drop: '<path d="m9 4 3 3M2.5 13.500l.8-2.800L9.5 4.500l2 2-6.2 6.200zM10.2 3.200l1-1a1.4 1.4 0 0 1 2 2l-1 1z"/>', box: '<path d="M8 1.5 14 5v6l-6 3.500L2 11V5zM2 5l6 3.500L14 5M8 8.500v6"/>', x: '<path d="m4 4 8 8M12 4l-8 8"/>', cut: '<circle cx="4" cy="4" r="2"/><circle cx="4" cy="12" r="2"/><path d="m5.6 5.2 8 6.300M5.6 10.800l8-6.3"/>',
};
export const Icon = ({ n, s = 16 }) => <svg className="ic" viewBox="0 0 16 16" width={s} height={s} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICON[n] }} />;
export const IconBtn = ({ n, label, className = '', ...p }) => <button type="button" className={'icb ' + className} aria-label={label} title={label} {...p}><Icon n={n} /></button>;

export const Panel = ({ title, extra, children, className = '' }) => <section className={'panel ' + className}><div className="panel-head"><h2>{title}</h2>{extra}</div>{children}</section>;
// Section of the side panel; can start folded.
export function Sect({ title, extra, children, fold }) {
  const [open, setOpen] = useState(!fold);
  return <section className="sect"><div className="sect-head">{fold === undefined ? <h3>{title}</h3> : <button type="button" className="fold" aria-expanded={open} onClick={() => setOpen(!open)}><h3>{title}</h3><Icon n={open ? 'up' : 'down'} /></button>}{extra}</div>{open && children}</section>;
}
export const COLORS = [['Putih', '#f4f5f7'], ['Hitam', '#151a24'], ['Navy', '#12245f'], ['Royal', '#1c3fae'], ['Biru muda', '#7fb8ea'], ['Tosca', '#1f9d94'], ['Hijau', '#0d5c4a'], ['Army', '#4d5535'], ['Kuning', '#f5c518'], ['Emas', '#e0a72e'], ['Oranye', '#f0701c'], ['Merah', '#d3182c'], ['Maroon', '#7b1628'], ['Pink', '#ee8fb0'], ['Krem', '#f1eadb']];
const canDrop = typeof window !== 'undefined' && 'EyeDropper' in window;
export function Swatches({ label, value, onLive, colors = COLORS }) {
  const name = colors.find(c => c[1] === value)?.[0] || value;
  const drop = async () => { try { const { sRGBHex } = await new window.EyeDropper().open(); onLive(sRGBHex); commit(); } catch { /* cancelled */ } };
  return <div className="group"><div className="label"><span>{label}</span><b>{name}</b></div>
    <div className="swatches">
      {colors.map(([n, c]) => <button key={c} type="button" className="sw" style={{ background: c }} title={n} aria-label={`${label}: ${n}`} aria-pressed={c === value} onClick={() => { onLive(c); commit(); }} />)}
      <label className="sw custom" title="Warna lain"><span aria-hidden="true">+</span><input type="color" aria-label={`${label}: warna lain`} value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#000000'} onInput={e => onLive(e.target.value)} onChange={() => {}} onBlur={commit} /></label>
      {canDrop && <button type="button" className="sw custom" title="Ambil warna dari layar" aria-label={`${label}: ambil warna dari layar`} onClick={drop}><Icon n="drop" s={13} /></button>}
    </div></div>;
}
export function Slider({ label, value, min, max, step = 1, show = v => v, onLive, disabled }) {
  const id = useId();
  return <div className="slider"><label htmlFor={id}>{label}</label><input id={id} type="range" disabled={disabled} min={min} max={max} step={step} value={value} onChange={e => onLive(+e.target.value)} onPointerUp={commit} onKeyUp={commit} /><b>{show(value)}</b></div>;
}
export const Chips = ({ options, value, onPick, label }) => <div className="chips" role="group" aria-label={label}>{options.map(([k, t]) => <button key={k} type="button" className="chip" aria-pressed={k === value} onClick={() => onPick(k)}>{t}</button>)}</div>;
export const Seg = ({ options, value, onPick, label, className = '' }) => <div className={'seg ' + className} role="group" aria-label={label}>{options.map(([k, t]) => <button key={k} type="button" aria-pressed={k === value} onClick={() => onPick(k)}>{t}</button>)}</div>;
export const Field = ({ label, children, row }) => <label className={row ? 'field row-field' : 'field'}><span>{label}</span>{children}</label>;
export const Pick = ({ label, value, options, onPick }) => <Field row label={label}><select value={value} onChange={e => onPick(e.target.value)}>{options.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></Field>;
export const Toggle = ({ label, checked, onChange }) => <label className="toggle"><span>{label}</span><input type="checkbox" role="switch" checked={checked} onChange={e => onChange(e.target.checked)} /></label>;
export const Check = ({ label, checked, onChange }) => <label className="check"><input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />{label}</label>;
export const Btn = ({ kind = '', ...p }) => <button type="button" className={'btn ' + kind} {...p} />;
export function Dialog({ title, onClose, children, wide }) {
  const ref = useRef(null); useEffect(() => { ref.current.showModal(); }, []);
  return <dialog ref={ref} className={'dlg' + (wide ? ' wide' : '')} onClose={onClose} aria-label={title}><div className="dlg-head"><h2>{title}</h2><IconBtn n="x" label="Tutup" onClick={() => ref.current.close()} /></div>{children}</dialog>;
}
// Button with a popover menu that closes on an outside click or Escape.
export function Menu({ button, children, className = '', right }) {
  const [open, setOpen] = useState(false), ref = useRef(null);
  useEffect(() => { if (!open) return; const out = e => { if (!ref.current?.contains(e.target)) setOpen(false); }, esc = e => e.key === 'Escape' && setOpen(false); document.addEventListener('pointerdown', out); document.addEventListener('keydown', esc); return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', esc); }; }, [open]);
  return <div className="pop" ref={ref}>{button({ onClick: () => setOpen(!open), 'aria-expanded': open })}{open && <div className={'menu ' + className + (right ? ' right' : '')} onClick={e => { if (e.target.closest('[data-close]')) setOpen(false); }}>{children}</div>}</div>;
}
export { toast };
