import { S } from '../store.js';
import { COLLARS } from '../engine/sheet.js';

// Small drawings of each collar in the colours of the current design.
function Draw({ k, collar, trim, body }) {
  const line = { stroke: '#0b0e14', strokeWidth: .8, strokeLinejoin: 'round' }, inside = '#39404f', shirt = <path d="M0 30 L22 17 C26 22 54 22 58 17 L80 30 V64 H0 Z" fill={body} {...line} />;
  const art = {
    o: <><path d="M22 17 C23 47 57 47 58 17 C52 13 28 13 22 17Z" fill={collar} {...line} /><path d="M27 17.5 C28 40 52 40 53 17.5 C48 15.5 32 15.5 27 17.5Z" fill={inside} {...line} /></>,
    v: <><path d="M22 17 L40 50 L58 17 C52 13 28 13 22 17Z" fill={collar} {...line} /><path d="M27 17.5 L40 41 L53 17.5 C48 15.5 32 15.5 27 17.5Z" fill={inside} {...line} /><path d="M40 41 V50" {...line} /></>,
    silang: <><path d="M22 17 L40 50 L58 17 C52 13 28 13 22 17Z" fill={collar} {...line} /><path d="M27 17.5 L40 41 L53 17.5 C48 15.5 32 15.5 27 17.5Z" fill={inside} {...line} /><path d="M53 17.5 L36.5 46 L40 50 L58 17Z" fill={collar} {...line} /></>,
    polo: <><path d="M36 30 H44 V58 H36Z" fill={trim} {...line} /><circle cx="40" cy="41" r="1.5" fill="#f4f5f7" /><circle cx="40" cy="50" r="1.5" fill="#f4f5f7" /><path d="M27 14 C32 10 48 10 53 14 L40 34Z" fill={inside} {...line} /><path d="M27 13 L18 33 L31 41 L40 33 L29 17Z" fill={collar} {...line} /><path d="M53 13 L62 33 L49 41 L40 33 L51 17Z" fill={collar} {...line} /></>,
    sanghai: <><path d="M25 12 C30 7 50 7 55 12 L57 22 C52 31 44 32 40 32 C36 32 28 31 23 22Z" fill={collar} {...line} /><path d="M28 13 C33 9.5 47 9.5 52 13 C49 20 44 23 40 23 C36 23 31 20 28 13Z" fill={inside} {...line} /><path d="M40 23 V58" stroke="#f4f5f7" strokeWidth="2.6" /><path d="M40 23 V58" stroke="#0b0e14" strokeWidth="1.2" strokeDasharray="1.2 1" /></>,
    hood: <><path d="M18 26 C14 6 30 0 40 0 C50 0 66 6 62 26 L58 30 C52 22 28 22 22 30Z" fill={body} {...line} /><path d="M27 24 C26 12 32 7 40 7 C48 7 54 12 53 24 C49 30 44 33 40 33 C36 33 31 30 27 24Z" fill={inside} {...line} /><path d="M40 33 V64" stroke="#f4f5f7" strokeWidth="2.6" /><path d="M40 33 V64" stroke="#0b0e14" strokeWidth="1.2" strokeDasharray="1.2 1" /><path d="M35 31 V44 M45 31 V44" stroke={collar} strokeWidth="1.4" strokeLinecap="round" /></>,
  }[k];
  return <svg viewBox="0 0 80 64" aria-hidden="true">{shirt}{art}</svg>;
}
export default function Collars({ options, value, onPick }) {
  const c = S().colors, body = S().skins.front?.fill || c.body;
  return <div className="collars" role="group" aria-label="Kerah">{options.map(k => <button key={k} type="button" aria-pressed={k === value} onClick={() => onPick(k)}><Draw k={k} collar={c.collar} trim={c.trim} body={body} /><span>{COLLARS[k].name}</span></button>)}</div>;
}
