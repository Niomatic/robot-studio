'use strict';

window.robotStudioIllustrations = (() => {
  // Lossless PNGs of the two bitmaps returned by src/core/ai/statusLight.ts's statusLightImage.
  const samples = {
    green: 'iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAIAAAD8GO2jAAABaElEQVR42mOUULNioCVgYqAxGLWAIGCBUKbONlQ3+vTeIwgLGBgYLl898+H+MwFFKQrNhRiiq22CHkQf7j+Dk5SYjmYIwgKI2yn0AaYhLMjSS+ttIYzsRXcZGBi+PXyKLOvk4wZn79uyC1mKS14azQ7sFsCBmrI6AwPDBZgFEKNPHTuBZhncGoj6fOs/yO7DYgGyBLJZyEZDAETEyccNYsetuzcZGBgYrJVxJlNcAG668cYqNKmz/m2njp2A24HLfURlNIjp8yXNMQVJy8lT45QhCDNwIKaj2QEJK+TIJzaIIJGGDBKfn5wvaZ74/CQe9SRHsoWuNpoduJxJfiSTBEiO5H1bdplZWeA31MzKAi3TkZOKzvq3ESlIIIjg6Qfu2X1bdkHSElbjCDqfqKICYgdaUQEJOuoUFXCD8BR2xKYitAoHuYxkYGA4cfkqLilk96EZMpwqHF1tEwZtauQ3VEMYR5uOw98CAOnrs5jldIl8AAAAAElFTkSuQmCC',
    amber: 'iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAIAAAD8GO2jAAABaElEQVR42mOUULNioCVgYqAxGLWAIGCBUKbONlQ3+vTeIwgLGBgYLl898+H+MwFFKQrNhRiiq22CHkQf7j+Dk5SYjmYIwgKI2yn0AaYhLMjSS+ttIYzsRXcZGBi+PXyKLOvk4wZn79uyC1mKS14azQ7sFsCBmrI6AwPDBZgFEKNPHTuBZhncGoj6fOs/yO7DYgGyBLJZyEZDAETEyccNYsetuzcZGBgYrJVxJlNcAG763U5JNCnl8uenjp2A24HLfURlNIjpXx1nYAqSlpOnxilDEGbgQExHswMSVsiRT2wQQSINGXDvz/jqOIN7fwYe9SRHsoWuNpoduJxJfiSTBEiO5H1bdplZWeA31MzKAi3TkZOKlMufEylIIIjg6Qfu2X1bdkHSElbjCDqfqKICYgdaUQEJOuoUFXCD8BR2xKYitAoHuYxkYGA4cfkqLilk96EZMpwqHF1tEwZtauQ3VEMYR5uOw98CAA1+tFawjRhVAAAAAElFTkSuQmCC',
  };
  const tones = {
    capture: ['#e8f3ff', '#c4e2fa', '#2c70c7'],
    prepare: ['#e2f7f7', '#c8e9ee', '#187d8d'],
    classify: ['#edf0ff', '#d4ddfd', '#514db4'],
    deliver: ['#e6f7f1', '#c9ebdf', '#237750'],
    onboard: ['#e4f7f2', '#c5ece1', '#22786b'],
    lan: ['#e8f1ff', '#cbdef9', '#3266af'],
    cloud: ['#eef1ff', '#d9dffe', '#5b53b5'],
  };
  const png = (sample) => 'data:image/png;base64,' + samples[sample === 'amber' ? 'amber' : 'green'];
  const isAmber = (sample) => sample === 'amber';
  const lampColour = (sample) => isAmber(sample) ? '#ffb13e' : '#50e4a8';
  const mono = (x, y, text, fill = '#52718d') =>
    `<text x="${x}" y="${y}" fill="${fill}" font-family="Consolas, monospace" font-size="9" font-weight="700">${text}</text>`;
  const image = (sample, x, y, size) =>
    `<image href="${png(sample)}" x="${x}" y="${y}" width="${size}" height="${size}" style="image-rendering:pixelated"/>`;
  const waveform = 'M0 0h5l3-4 3 7 4-10 4 14 4-9 4 3 4-10 4 17 4-8 4 5 4-12 4 8 4-3 4 2h5';
  let nextPicture = 0;

  function sampleImage(sample) {
    const colour = isAmber(sample) ? 'amber' : 'green';
    const label = colour === 'amber' ? 'an amber status light' : 'a green status light';
    return `<img class="model-sample-image" src="${png(colour)}" width="32" height="32" alt="32 by 32 model input showing ${label}">`;
  }

  function capture({ id, sample, speech, accent }) {
    if (speech) return `
      <ellipse cx="94" cy="118" rx="36" ry="7" fill="#193d681a"/>
      <rect x="78" y="27" width="29" height="58" rx="15" fill="url(#${id}-metal)" stroke="#234767" stroke-width="2"/>
      <rect x="83" y="33" width="19" height="38" rx="9" fill="#314e73"/>
      <path d="M85 43h15m-16 5h17m-18 5h19m-17 5h15m-14 5h12" stroke="#91b5d5"/>
      <path d="M68 67v7a24 24 0 0 0 48 0v-7m-24 31v16m-16 0h32" stroke="#294d72" stroke-width="4" stroke-linecap="round"/>
      <path d="M114 47C131 48 136 52 149 65m-33 21c17 0 21-4 33-13" stroke="${accent}" stroke-dasharray="3 3" opacity=".62"/>
      <rect x="152" y="36" width="93" height="74" rx="9" fill="#234262" stroke="#a5c3dd" stroke-width="3"/>
      <path d="M161 74h75m-37-29v56" stroke="#7da3be38"/>
      <path d="${waveform}" transform="translate(165 74)" stroke="#8edee9" stroke-width="2" stroke-linecap="round"/>
      ${mono(173, 123, 'AUDIO CLIP')}`;
    return `
      <ellipse cx="75" cy="107" rx="47" ry="10" fill="#284c781f"/>
      <path d="M101 63l68-23v61l-68-22z" fill="#4c98eb23"/>
      <path d="M109 64q29-13 56-22m-56 36q29 13 56 22" stroke="${accent}" stroke-dasharray="3 4" opacity=".75"/>
      <path d="M42 58l27-14 34 10-28 16z" fill="#e8f0f7" stroke="#426d91" stroke-width="1.5"/>
      <path d="M42 58l33 12v27l-33-11z" fill="#6d8cab" stroke="#426d91" stroke-width="1.7"/>
      <path d="M75 70l28-16v27L75 97z" fill="url(#${id}-metal)" stroke="#426d91" stroke-width="1.7"/>
      <path d="M47 64l23 8m-23-3l23 8m-23-3l23 8" stroke="#bbd0de" opacity=".56"/>
      <ellipse cx="90" cy="75" rx="10" ry="12" transform="rotate(27 90 75)" fill="#102c48" stroke="#274e76" stroke-width="3"/>
      <ellipse cx="90" cy="75" rx="5" ry="7" transform="rotate(27 90 75)" fill="#72bbe8"/>
      <circle cx="90" cy="72" r="1.6" fill="#e5f5ff"/>
      <rect x="170" y="29" width="68" height="78" rx="7" fill="#f5fbff" stroke="#83a9cc" stroke-width="1.5"/>
      ${image(sample, 176, 35, 56)}
      <path d="M177 42v-6h6m42 0h6v6m0 42v6h-6m-42 0h-6v-6" stroke="#b6e4ff" stroke-width="1.3"/>
      <circle cx="178" cy="98" r="2.3" fill="${lampColour(sample)}"/>
      ${mono(185, 101, '32 × 32', '#284867')}`;
  }

  function prepare({ id, sample, speech, accent }) {
    if (speech) return `
      <rect x="34" y="38" width="93" height="73" rx="8" fill="#284764" stroke="#91b5c8" stroke-width="2"/>
      <path d="M45 75h71m-35-27v52" stroke="#abcbdc46"/>
      <path d="${waveform}" transform="translate(47 75) scale(.95 1)" stroke="#a1eade" stroke-width="2" stroke-linecap="round"/>
      <path d="M135 74h26m-5-5 5 5-5 5" stroke="${accent}" stroke-width="2" stroke-linecap="round"/>
      <rect x="172" y="30" width="77" height="87" rx="8" fill="#effffd" stroke="#83b7bb"/>
      <path d="M181 94h57m-57-11h57m-57-11h57m-57-11h57m-57-11h57" stroke="#a5cfcd"/>
      <path d="M185 89l6-27 6 16 6-24 6 39 6-31 6 21 6-33 7 28" stroke="${accent}" stroke-width="2" fill="none"/>
      ${mono(185, 107, 'FEATURES', '#265f64')}`;
    const layers = [
      { letter: 'B', x: 207, y: 89, fill: '#4283d3' },
      { letter: 'G', x: 197, y: 67, fill: '#279371' },
      { letter: 'R', x: 187, y: 45, fill: '#c55e5a' },
    ];
    return `
      <rect x="36" y="43" width="64" height="64" rx="7" fill="#f4fcff" stroke="#91becb"/>
      ${image(sample, 41, 48, 54)}
      <path d="M109 75h27m-5-5 5 5-5 5" stroke="${accent}" stroke-width="2" stroke-linecap="round"/>
      <ellipse cx="191" cy="111" rx="58" ry="8" fill="#1d657f1c"/>
      ${layers.map(({ letter, x, y, fill }) => `
        <path d="M${x - 34} ${y - 20}l66 13 16 32-65-13z" fill="${fill}" fill-opacity=".45" stroke="${fill}" stroke-width="1.1"/>
        <path d="M${x - 34} ${y - 20}l66 13 16 32-65-13z" fill="url(#${id}-grid)" opacity=".8"/>
        <circle cx="${x + 33}" cy="${y + 11}" r="7.5" fill="${fill}"/>
        ${mono(x + 30.4, y + 14.3, letter, '#fff')}`).join('')}
      ${mono(119, 132, '1 × 3 × 32 × 32', '#306777')}`;
  }

  function classify({ id, speech, sample, accent }) {
    const chips = [
      'M103 63H78L64 51H51',
      'M103 74H66L51 84H39',
      'M103 85H85L69 98H54',
      'M184 62h18l13-13h26',
      'M184 73h29l13 8h21',
      'M184 84h19l13 17h24',
    ];
    return `
      ${speech ? '' : `<rect x="27" y="28" width="36" height="36" rx="4" fill="#e8edff" stroke="#88a0d2"/>
        ${image(sample, 29, 30, 32)}
        <path d="M42 43h6v6h-6z" stroke="#f6fbff" stroke-width="1" fill="none"/>`}
      <ellipse cx="144" cy="111" rx="58" ry="9" fill="#263a6f23"/>
      <g stroke="${accent}" stroke-width="1.8" opacity=".68" fill="none">${chips.map((trace) => `<path d="${trace}"/>`).join('')}</g>
      <g fill="#edefef" stroke="${accent}"><circle cx="39" cy="84" r="3"/><circle cx="54" cy="98" r="3"/>
        <circle cx="241" cy="49" r="3"/><circle cx="247" cy="81" r="3"/><circle cx="240" cy="101" r="3"/></g>
      <rect x="104" y="39" width="80" height="68" rx="8" fill="url(#${id}-metal)" stroke="#6382aa" stroke-width="1.5"/>
      <path d="M113 48h62v50h-62z" fill="#253a58" stroke="#93aed0"/>
      <path d="M118 55h52v35h-52z" fill="#394f78"/>
      <g stroke="#92aadc" stroke-width="2"><path d="M115 33v6m10-6v6m10-6v6m10-6v6m10-6v6m10-6v6m10-6v6
        m-60 68v6m10-6v6m10-6v6m10-6v6m10-6v6m10-6v6m10-6v6"/></g>
      <path d="M122 84h43M123 61h8m26 0h8" stroke="#a1b8e1" opacity=".66"/>
      <text x="144" y="78" text-anchor="middle" font-size="14" font-weight="700" fill="#e4f0ff">${speech ? 'ASR' : 'ONNX'}</text>
      ${mono(100, 128, speech ? 'SPEECH MODEL' : 'COLOUR CLASSIFIER')}`;
  }

  function deliver({ id, sample, speech, accent, resolved }) {
    const output = !resolved ? 'Awaiting input' : speech ? (sample === 'battery' ? 'Check battery' : 'Turn left') : (isAmber(sample) ? 'Amber' : 'Green');
    return `
      <ellipse cx="150" cy="115" rx="48" ry="8" fill="#28645125"/>
      <rect x="36" y="43" width="58" height="63" rx="7" fill="url(#${id}-metal)" stroke="#5d9a8d" stroke-width="1.5"/>
      <rect x="42" y="54" width="46" height="45" rx="2.5" fill="#2b5d58"/>
      <circle cx="47" cy="48.5" r="1.6" fill="#74b6a2"/>
      <path d="m55 65-5 5 5 5m17-10 5 5-5 5m-8-10-5 13m-8 8h30m-30 5h21" stroke="#a7e8d0" stroke-width="1.5"/>
      <path d="M96 76c14 0 18-8 30-8m-4-4 4 4-4 4" stroke="${accent}" stroke-width="2" fill="none"/>
      <rect x="135" y="37" width="115" height="73" rx="10" fill="#f7fffb" stroke="#81bca8" stroke-width="1.4"/>
      ${mono(147, 56, speech ? 'TRANSCRIPT' : 'CLASS LABEL', '#477b6c')}
      <circle cx="154" cy="80" r="7.5" fill="${!resolved ? '#b9d1c8' : speech ? '#9ac2fd' : lampColour(sample)}" stroke="#43857889"/>
      <text x="169" y="84" fill="#204d42" font-size="${resolved ? 14 : 10.5}" font-weight="720">${output}</text>
      <path d="M147 99h89" stroke="#aed0c4" opacity=".7"/>`;
  }

  function onboard({ id, accent }) {
    return `
      <ellipse cx="147" cy="117" rx="75" ry="10" fill="#2c675f24"/>
      <path d="M53 82 141 41l91 34-88 43z" fill="#1d625b"/>
      <path d="M53 77 141 36l91 34-88 43z" fill="#50a697" stroke="#297e72" stroke-width="2"/>
      <path d="M57 78l87 34 83-41m-161 6 74-35 73 29m-77 30 4-16 49-27" stroke="#a4d6bc" opacity=".7" fill="none"/>
      <path d="M115 60l31-13 30 13-31 15z" fill="#dae4ef" stroke="#2b6c73"/>
      <path d="M115 60l30 15v22l-30-15zm30 15 31-15v22l-31 15z" fill="url(#${id}-metal)" stroke="#2b6c73"/>
      <path d="m182 78 24-10 15 6-24 10v10l-15-7zm-89 6 13 5v11l-13-6z" fill="#e1e9ed" stroke="#428883"/>
      <path d="m75 67 25-11m52-17 38 14m-79 46 26 10" stroke="#eed690" stroke-width="3" stroke-dasharray="2 3"/>
      <circle cx="109" cy="77" r="2.6" fill="#b4ffc9"/>
      <circle cx="207" cy="81" r="2.6" fill="#ffe1a0"/>
      <path d="M233 54c8-14 13-21 24-28m-12 0h12v12" stroke="${accent}" stroke-width="1.4" stroke-dasharray="2 3"/>
      ${mono(54, 37, 'ROBOT BOARD', '#306f65')}`;
  }

  function lan({ id, accent }) {
    return `
      <ellipse cx="148" cy="119" rx="72" ry="8" fill="#2c598224"/>
      <rect x="55" y="30" width="129" height="74" rx="7" fill="url(#${id}-metal)" stroke="#3d6b96" stroke-width="2"/>
      <rect x="61" y="36" width="117" height="60" rx="4" fill="#213c5e"/>
      <path d="M67 43h104v6H67z" fill="#395a7c"/>
      <path d="M74 66h28m-28 7h25m-25 7h18m16-1 12-12 9 4 17-17 17 4" stroke="#a2d9f9" stroke-width="2" fill="none"/>
      <circle cx="75" cy="46" r="1.5" fill="#76dbe1"/>
      <path d="M114 103v13m-16 3h41" stroke="#557da0" stroke-width="4" stroke-linecap="round"/>
      <path d="M202 96l14-7 21 6-13 7zm0 0 22 6v14l-22-6zm22 6 13-7v13l-13 8" fill="url(#${id}-metal)" stroke="#527b9b"/>
      <path d="M189 77q13-14 29 0m-24 4q9-9 18 0m-13 4q4-4 8 0" stroke="${accent}" stroke-width="1.5" fill="none"/>
      ${mono(194, 52, 'WI-FI API', '#325b8b')}`;
  }

  function cloud({ id, accent }) {
    return `
      <path d="M79 103a26 26 0 0 1-3-52 38 38 0 0 1 70-14 28 28 0 0 1 45 13 27 27 0 0 1 19 53z" fill="#b8c9f553" stroke="${accent}" stroke-width="1.8" stroke-dasharray="4 4"/>
      <ellipse cx="149" cy="118" rx="68" ry="8" fill="#44529122"/>
      ${[87, 139].map((x) => `
        <rect x="${x}" y="42" width="44" height="69" rx="6" fill="url(#${id}-metal)" stroke="#6f83bc" stroke-width="1.6"/>
        <path d="M${x + 5} 49h34v14h-34zm0 20h34v14h-34zm0 20h34v14h-34z" fill="#364972" stroke="#6e83b0"/>
        <path d="M${x + 11} 55h13m-13 20h13m-13 20h13" stroke="#9cadd3" stroke-width="1.5"/>
        <circle cx="${x + 33}" cy="56" r="2" fill="#92e9cb"/>
        <circle cx="${x + 33}" cy="76" r="2" fill="#92e9cb"/>
        <circle cx="${x + 33}" cy="96" r="2" fill="#92e9cb"/>`).join('')}
      <path d="M198 75h40m-5-5 5 5-5 5" stroke="${accent}" stroke-width="1.6"/>
      ${mono(199, 63, 'HTTPS', '#4e549b')}`;
  }

  const illustrations = { capture, prepare, classify, deliver, onboard, lan, cloud };

  function render(kind, { sample = 'green', speech = false, resolved = false } = {}) {
    const draw = illustrations[kind];
    if (!draw) return '';
    const [light, shade, accent] = tones[kind];
    const id = `ai-picture-${++nextPicture}`;
    return `<svg class="model-illustration" viewBox="0 0 288 148" aria-hidden="true" focusable="false" style="stroke:none" data-illustration="${kind}">
      <defs>
        <linearGradient id="${id}-wash" x2="1" y2="1"><stop stop-color="${light}"/><stop offset="1" stop-color="${shade}"/></linearGradient>
        <linearGradient id="${id}-metal" x2="0" y2="1"><stop stop-color="#f2f7fb"/><stop offset="1" stop-color="#9fb6cb"/></linearGradient>
        <pattern id="${id}-grid" width="9" height="9" patternUnits="userSpaceOnUse"><path d="M0 9V0h9" stroke="#628da84f" stroke-width=".65" fill="none"/></pattern>
      </defs>
      <rect width="288" height="148" rx="12" fill="url(#${id}-wash)"/>
      <rect x="9" y="9" width="270" height="130" rx="8" fill="url(#${id}-grid)" opacity=".62"/>
      <path d="M22 33V19h14m216 0h14v14m0 82v14h-14m-216 0H22v-14" fill="none" stroke="${accent}" stroke-width="1" opacity=".32"/>
      ${draw({ id, sample, speech, accent, resolved })}
    </svg>`;
  }

  return { render, sampleImage };
})();
