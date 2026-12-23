import { useId } from 'react';
import { fillLevel, inStock, isLow } from '../utils/shop.js';
import { round } from '../utils/money.js';

const SHAPES = {
  jar: { body: 'M24 22h52q9 4 9 15v61q0 10-10 10H25q-10 0-10-10V37q0-11 9-15Z', top: 24, lid: 'M25 6h50q4 0 4 4v12H21V10q0-4 4-4Z' },
  bottle: { body: 'M42 16h16v14q17 9 17 25v43q0 10-9 10H34q-9 0-9-10V55q0-16 17-25Z', top: 34, lid: 'M40 4h20v13H40Z' },
  sack: { body: 'M19 26q31-12 62 0q9 38 4 78q-35 8-70 0q-5-40 4-78Z', top: 26, lid: 'M15 20q35-14 70 0q4 6-2 9q-33-10-66 0q-6-3-2-9Z' },
  tin: { body: 'M17 18h66q3 0 3 3v84q0 3-3 3H17q-3 0-3-3V21q0-3 3-3Z', top: 20, lid: 'M11 10h78v9H11Z' },
};
const BOTTOM = 108;
const shapeOf = (unit) => ({ kg: 'jar', litre: 'bottle', bottle: 'bottle', bag: 'sack' }[unit] || 'tin');

const FOODS = [
  [/sugar|salt|milk|rice|atta|flour|maida|चीनी|नमक|दूध|चावल|आटा|chini|namak|doodh|chawal/i, '#f6ecd2'],
  [/turmeric|dal|oil|besan|haldi|tel|हल्दी|दाल|तेल/i, '#eda51f'],
  [/chana|tea|coffee|jaggery|chai|gud|चना|चाय|गुड़/i, '#8a5426'],
  [/chilli|rajma|masoor|mirch|मिर्च|राजमा|मसूर/i, '#b8321f'],
];
const PAINTS = ['#d9542b', '#3f7d3a', '#e3a52b', '#8e2447', '#4b6fae', '#c97a3d'];
const colourOf = (name) => FOODS.find(([word]) => word.test(name))?.[1]
  || PAINTS[[...name].reduce((n, c) => (n * 31 + c.codePointAt(0)) % 997, 7) % PAINTS.length];

// The drawn level is the real stock: full at three times the reminder level, minus what is on the bill.
export default function Jar({ item, taken = 0 }) {
  const id = useId();
  const shape = shapeOf(item.unit);
  const { body, top, lid } = SHAPES[shape];
  const left = round(Math.max(0, inStock(item) - taken), 3);
  const shown = left < 1 ? round(left) : left < 100 ? round(left, 1) : Math.floor(left);
  const down = (1 - fillLevel(item, taken)) * (BOTTOM - top);
  const low = isLow({ ...item, stock: left });
  const mark = BOTTOM - (BOTTOM - top) / 3;

  return (
    <svg viewBox="0 0 100 110" className="jar" aria-hidden="true">
      <defs>
        <clipPath id={`${id}c`}><path d={body} /></clipPath>
        <pattern id={`${id}p`} width={shape === 'tin' ? 24 : 9} height={shape === 'tin' ? 14 : 9} patternUnits="userSpaceOnUse">
          {shape === 'tin'
            ? <path d="M0 .8h24M0 7.8h24M6 0v7M18 7v7" stroke="#2a120b" strokeOpacity=".35" strokeWidth="1.4" />
            : <><circle cx="2" cy="2" r="1.3" fill="#2a120b" opacity=".2" /><circle cx="6.5" cy="6" r="1.3" fill="#fff" opacity=".35" /></>}
        </pattern>
      </defs>
      <path d={body} className={shape === 'sack' ? 'jar-sack' : 'jar-glass'} />
      <g clipPath={`url(#${id}c)`}>
        <g className="jar-level" style={{ transform: `translateY(${down}px)` }}>
          <rect y={top} width="100" height="90" fill={colourOf(item.name)} />
          {shape !== 'bottle' && <rect y={top} width="100" height="90" fill={`url(#${id}p)`} />}
          <rect y={top} width="100" height="2.5" fill="#2a120b" opacity=".25" />
        </g>
        {shape !== 'sack' && <path d="M23 34v58" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity=".55" />}
        <path d={`M0 ${mark}h12M88 ${mark}h12`} stroke="#c3161c" strokeWidth="4" />
      </g>
      <path d={body} className="jar-line" />
      <path d={lid} className={shape === 'sack' ? 'jar-roll' : 'jar-lid'} />
      <g className={low ? 'jar-tag jar-tag-low' : 'jar-tag'}>
        <rect x="29" y="54" width="42" height="29" rx="3" />
        <text x="50" y="76" textAnchor="middle" fontSize={String(shown).length > 4 ? 15 : 21}>{shown}</text>
      </g>
    </svg>
  );
}
