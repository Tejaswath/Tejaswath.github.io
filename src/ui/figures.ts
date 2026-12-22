/** Line drawings for the made-up lighthouse manual, by page number. The part a page is about has the class "hot". */
const text = (x: number, y: number, s: string, hot = false, anchor = 'start') => `<text x="${x}" y="${y}" text-anchor="${anchor}"${hot ? ' class="hot"' : ''}>${s}</text>`;
const line = (d: string, hot = false) => `<path d="${d}"${hot ? ' class="hot"' : ''}/>`;
const circle = (x: number, y: number, r: number, hot = false) => `<circle cx="${x}" cy="${y}" r="${r}"${hot ? ' class="hot"' : ''}/>`;
const rect = (x: number, y: number, w: number, h: number, r = 0, hot = false) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"${hot ? ' class="hot"' : ''}/>`;
const arc = (x: number, y: number, r: number, from: number, to: number) => {
  const at = (a: number) => `${(x + r * Math.cos((a * Math.PI) / 180)).toFixed(1)} ${(y + r * Math.sin((a * Math.PI) / 180)).toFixed(1)}`;
  return `M${at(from)}A${r} ${r} 0 ${Math.abs(to - from) > 180 ? 1 : 0} ${to > from ? 1 : 0} ${at(to)}`;
};

function gear(x: number, y: number, r: number, teeth: number, turn: number): string {
  const points: string[] = [];
  for (let i = 0; i < teeth * 4; i++) {
    const a = ((i + (i % 4 === 1 ? 0.25 : i % 4 === 2 ? -0.25 : 0)) / (teeth * 4)) * Math.PI * 2 + turn;
    const d = i % 4 === 1 || i % 4 === 2 ? r + 9 : r;
    points.push(`${(x + d * Math.cos(a)).toFixed(1)} ${(y + d * Math.sin(a)).toFixed(1)}`);
  }
  return line(`M${points.join('L')}Z`) + circle(x, y, r * 0.24) + circle(x, y, r * 0.72);
}

const tower = (x: number, top: number, foot: number, w: number) => {
  const h = foot - top;
  const g = top + h * 0.24;
  const n = w * 0.62;
  return (
    line(`M${x - w} ${foot}L${x - n} ${g}H${x + n}L${x + w} ${foot}Z`) +
    line(`M${x - n - 8} ${g}H${x + n + 8}M${x - n - 6} ${g}v-9H${x + n + 6}v9`) +
    line(`M${x - n * 0.7} ${g - 9}V${top + h * 0.1}H${x + n * 0.7}V${g - 9}M${x} ${top + h * 0.1}V${g - 9}`) +
    line(`M${x - n * 0.85} ${top + h * 0.1}Q${x} ${top - h * 0.03} ${x + n * 0.85} ${top + h * 0.1}`)
  );
};

const stairs = (() => {
  let d = 'M121 176';
  for (let i = 1; i <= 9; i++) {
    const y = 176 - i * 13.4;
    const half = 29 - i * 1.25;
    d += `L${(150 + (i % 2 ? half : -half)).toFixed(1)} ${y.toFixed(1)}`;
  }
  return line(d, true);
})();

const bulb = (x: number, y: number, s: number, hot = false) =>
  `<g transform="translate(${x} ${y}) scale(${s})"${hot ? ' class="hot"' : ''}>${circle(0, 0, 13)}${line('M-6 11V18H6V11M-6 21H6M-4 24H4M-4 11L-2 0L0 6L2 0L4 11')}</g>`;

const FIGURES: Record<number, string> = {
  3: tower(150, 8, 178, 33) + stairs + line('M70 178H230M214 48V178M209 48H219M209 178H219') + text(222, 118, '112 steps'),
  6: rect(34, 22, 232, 146) + line('M34 50H266M34 80H266M34 109H266M34 138H266M92 22V168M150 22V168M208 22V168') + text(42, 41, 'Time') + text(100, 41, 'Weather') + text(158, 41, 'View') + text(216, 41, 'Volts') + text(42, 70, '08:00') + text(100, 70, 'Snow') + text(158, 70, '1.5 nm') + text(216, 70, '24.1', true) + text(42, 99, '20:00') + text(100, 99, 'Clear') + text(158, 99, '9 nm') + text(216, 99, '24.0', true) + text(42, 128, '08:00') + text(100, 128, 'Fog') + text(158, 128, '0.5 nm') + text(216, 128, '23.8', true),
  9: line('M26 132H274') + line(arc(150, 132, 92, 180, 360)) + circle(58, 132, 11) + circle(242, 132, 11, true) + circle(150, 40, 11) + rect(136, 144, 28, 18, 3, true) + line('M150 144V132', true) + text(58, 158, 'Sunrise', false, 'middle') + text(242, 158, 'Sunset', false, 'middle') + text(150, 180, 'Sensor', true, 'middle'),
  12: [16, 29, 42, 55, 68].map((r) => circle(112, 95, r)).join('') + [35.5, 48.5, 61.5].map((r) => circle(112, 95, r)).join('') + line('M112 95L268 72M112 95L268 118M112 95H276') + line('M66 58Q92 34 124 42Q104 60 84 78Q70 74 66 58Z', true) + text(210, 146, 'Beam'),
  14: rect(108, 20, 84, 88, 8) + line('M122 20V108M136 20V108M150 20V108M164 20V108M178 20V108M108 48H192M108 80H192') + `<ellipse cx="150" cy="118" rx="58" ry="10"/>` + `<ellipse cx="150" cy="133" rx="46" ry="8" class="hot"/>` + `<ellipse cx="150" cy="156" rx="78" ry="14"/>` + line('M72 156V168Q150 192 228 168V156M104 133V152M196 133V152') + circle(94, 133, 5, true) + circle(206, 133, 5, true) + line('M211 133H240', true) + text(244, 137, 'Grease', true),
  15: circle(82, 98, 24) + circle(82, 98, 5) + circle(204, 98, 50) + circle(204, 98, 8) + line('M78 74.4L195.7 48.7M78 121.6L195.7 147.3', true) + line('M83 71.5L196 45.5M83 124.5L196 150.5', true) + rect(48, 132, 68, 34, 4) + line('M82 122V132') + text(82, 154, '23 V', false, 'middle') + text(142, 38, 'Belt', true, 'middle'),
  17: circle(150, 104, 13) + line('M150 91V58', true) + line('M163 104H206') + line(arc(150, 104, 62, -78, -14)) + line('M206 80L211 90L200 91') + bulb(150, 40, 1, true) + `<g transform="rotate(90 218 104)">${bulb(218, 104, 1)}</g>` + rect(118, 134, 64, 30, 4) + line('M150 117V134') + text(196, 160, 'Spare'),
  18: circle(150, 70, 46) + line('M130 111V134H170V111M130 142H170M130 150H170M136 158H164M138 111L143 68L150 86L157 68L162 111') + line('M166 48q10 10 8 24M172 42q14 14 10 34M160 54q6 8 6 16', true) + line('M178 54L226 36') + text(230, 39, 'No fingers', true),
  21: rect(76, 44, 140, 96, 6) + rect(216, 76, 12, 32, 3) + rect(86, 54, 26, 76, 2, true) + line('M118 54V130M150 54V130M182 54V130M206 54V130', false) + line('M96 28V38M91 33H101M196 33H206') + text(146, 168, '22 V for an hour', true, 'middle'),
  22: rect(70, 62, 142, 88, 6) + circle(112, 106, 28) + circle(112, 106, 7) + line('M140 106H158M152 76H198M152 88H198M152 100H198') + line('M212 126H232V150M84 150V166M198 150V166M62 166H222') + rect(160, 40, 34, 22, 4) + line('M177 40V28M165 28H189', true) + text(200, 32, 'Fuel tap', true),
  24: line('M54 148L104 48H258L208 148Z') + line('M92.5 148L142.5 48M131 148L181 48M169.5 148L219.5 48M70.7 114.7H224.7M87.3 81.3H241.3') + line('M107.8 114.7L124.5 81.3H163L146.3 114.7Z', true) + line('M146 148V172M120 172H172') + line('M186 26L160 60M150 58L168 68M152 64L148 76M158 67L154 79M164 70L160 82'),
  26: line('M52 84H104L186 44V146L104 106H52ZM186 44Q202 95 186 146') + rect(28, 78, 24, 34, 4) + line(`${arc(176, 95, 46, -34, 34)}${arc(176, 95, 64, -34, 34)}${arc(176, 95, 82, -34, 34)}`, true) + text(116, 170, 'One blast every 30 seconds', true, 'middle'),
  27: rect(64, 92, 146, 56, 28) + line('M92 148V166M182 148V166M76 166H198M210 120H238V94') + circle(137, 58, 30) + line('M137 88V92') + line(arc(137, 58, 22, 150, 390)) + line('M137 58L121 47', true) + circle(137, 58, 3, true) + text(176, 52, 'Under 4 bar', true),
  29: rect(62, 24, 176, 136, 4) + line('M120.7 24V160M179.3 24V160M62 92H238') + line('M72 40H226V56H74V72H226V80M74 104H226V120H74V136H226V150H74', true) + line('M78 24l5 15l5-15M104 24l4 10l4-10M196 24l5 17l5-17M214 24l4 9l4-9'),
  31: line('M56 76L150 28L244 76M56 76V84H244V76M72 84V156M228 84V156') + rect(136, 14, 28, 20, 3) + line('M126 40H174', true) + line('M108 96q-7 11 0 15q7-4 0-15M150 108q-7 11 0 15q7-4 0-15M188 92q-7 11 0 15q7-4 0-15', true) + `<ellipse cx="150" cy="158" rx="66" ry="9"/>` + text(196, 34, 'Seal', true),
  33: line('M84 92Q92 146 150 148Q208 146 216 92') + line('M74 96Q150 124 226 96M80 104Q150 134 220 104M88 118Q150 144 212 118M98 130L82 138M206 128L224 138M118 142L108 154M184 142L196 152') + `<g class="hot"><ellipse cx="128" cy="92" rx="13" ry="17" transform="rotate(-12 128 92)"/><ellipse cx="152" cy="88" rx="13" ry="17"/><ellipse cx="176" cy="92" rx="13" ry="17" transform="rotate(12 176 92)"/></g>` + text(150, 48, 'April to July', true, 'middle'),
  34: rect(118, 50, 64, 122, 8) + line('M134 50V14M130 14H138') + rect(128, 62, 44, 32, 3) + text(150, 84, '16', true, 'middle') + [0, 1, 2].map((r) => [0, 1, 2].map((c) => rect(129 + c * 15.5, 104 + r * 14, 11, 8, 2)).join('')).join('') + line('M130 154H170M130 160H170') + line(`${arc(134, 14, 22, -50, 50)}${arc(134, 14, 34, -50, 50)}`, true),
  36: rect(42, 40, 88, 110, 3) + line('M86 40V150') + [0, 1, 2, 3, 4, 5].map((i) => line(`M48 ${54 + i * 16}H80M92 ${54 + i * 16}H124`)).join('') + line('M150 66H238q16 0 16-14t-14-14t-13 12M150 92H262M150 118H226q14 0 14 13t-12 13t-12-10', true) + text(150, 174, '20 m/s', true),
  38: tower(150, 8, 178, 33) + line('M129.4 92H170.6L174 122H126Z', true) + line('M133 92L127 104M142 92L128 120M152 92L138 122M162 92L148 122M171 96L158 122M173 112L168 122', true) + line('M176 106H206V122M196 122H216V134H196ZM206 134V152M96 178H230') + text(224, 131, 'Red'),
  39: tower(118, 26, 170, 28) + line('M150 6L132 26L143 30L124 52', true) + line('M140 62H196V170', true) + line('M184 170H208M188 176H204M192 182H200', true) + line('M60 170H176') + text(204, 116, 'Earth cable', true),
  41: gear(112, 96, 46, 14, 0.05) + gear(203, 96, 27, 9, 0.38) + line('M153 80q12 16 0 32', true) + circle(160, 96, 17, true) + line('M172 84L204 40', true) + text(208, 38, 'Worn', true),
};

export const figure = (page: number): string => `<svg viewBox="0 0 300 190" aria-hidden="true">${FIGURES[page] ?? ''}</svg>`;
export const cover = `<svg viewBox="0 0 300 330" aria-hidden="true">${tower(150, 30, 292, 44)}${line('M60 292H240M150 66L20 34M150 66L20 98M150 66L280 34M150 66L280 98')}</svg>`;
