(() => {
  function scene(kind, content) {
    return `<svg class="card-art-illustration card-art-${kind}" viewBox="0 0 240 132" aria-hidden="true">
      <path class="card-art-grid" d="M15 34h210M15 66h210M15 98h210M52 16v100M86 16v100M120 16v100M154 16v100M188 16v100"/>
      <path class="card-art-corners" d="M12 25V12h13m190 0h13v13m0 82v13h-13m-190 0H12v-13"/>
      ${content}
    </svg>`;
  }

  const vision = scene('vision', `
    <path class="card-art-guide" d="M102 57l30-22M102 90l30 20"/>
    <g class="card-art-device-group">
      <ellipse class="card-art-shadow" cx="65" cy="108" rx="48" ry="7"/>
      <path class="card-art-outline" d="M29 53h15l8-11h28l7 11h13a7 7 0 0 1 7 7v36a7 7 0 0 1-7 7H29a7 7 0 0 1-7-7V60a7 7 0 0 1 7-7Z"/>
      <path class="card-art-rule card-art-dim" d="M33 62h12m45 31h8m-62 3h9m45-33h10"/>
      <rect class="card-art-plate" x="30" y="68" width="14" height="8" rx="3"/>
      <circle class="card-art-panel" cx="67" cy="78" r="23"/>
      <circle class="card-art-outline" cx="67" cy="78" r="17"/>
      <circle class="card-art-tint" cx="67" cy="78" r="11"/>
      <path class="card-art-light" d="M60 76a7 7 0 0 1 7-5m-4 11a5 5 0 0 0 4 2"/>
      <circle class="card-art-accent" cx="98" cy="62" r="2"/>
    </g>
    <rect class="card-art-shadow" x="134" y="35" width="86" height="75" rx="10"/>
    <rect class="card-art-panel" x="131" y="30" width="86" height="75" rx="10"/>
    <path class="card-art-rule" d="M131 43h86m-78-7h8"/>
    <path class="card-art-rule" d="M142 58v-8h8m48 0h8v8m0 29v8h-8m-48 0h-8v-8"/>
    <path class="card-art-tint" d="m173 55 18 9v19l-18 9-18-9V64Z"/>
    <path class="card-art-rule" d="m155 64 18 9 18-9m-18 9v19"/>
    <path class="card-art-scan" d="M141 60h66"/>
  `);

  const voiceBars = [7, 13, 23, 36, 17, 30, 45, 26, 34, 18, 9];
  const voice = scene('voice', `
    <ellipse class="card-art-shadow" cx="67" cy="115" rx="41" ry="6"/>
    <g class="card-art-device-group">
      <rect class="card-art-outline" x="47" y="24" width="41" height="64" rx="20"/>
      <rect class="card-art-plate" x="53" y="29" width="29" height="49" rx="14"/>
      <path class="card-art-rule" d="M59 43h17m-17 6h17m-17 6h17m-17 6h17"/>
      <path class="card-art-metal" d="M41 62v8a26.5 26.5 0 0 0 53 0v-8m-26.5 35v13m-14 0h28"/>
      <circle class="card-art-accent" cx="67.5" cy="70" r="2.5"/>
    </g>
    <path class="card-art-trace" d="M95 70c17 0 16-12 29-12"/>
    <circle class="card-art-accent" cx="124" cy="58" r="3"/>
    <rect class="card-art-shadow" x="126" y="40" width="96" height="65" rx="10"/>
    <rect class="card-art-panel" x="123" y="35" width="96" height="65" rx="10"/>
    <path class="card-art-rule card-art-dim" d="M132 68h78m-77-24h11m53 0h11"/>
    ${voiceBars.map((height, index) => `<rect class="card-art-voice-bar" x="${135 + index * 7}" y="${68 - height / 2}"
      width="3.5" height="${height}" rx="1.75" style="--bar-delay: ${index * -65}ms"/>`).join('')}
  `);

  const motion = scene('motion', `
    <ellipse class="card-art-shadow" cx="79" cy="114" rx="47" ry="8"/>
    <path class="card-art-outline" d="M39 109a13 13 0 0 1 13-13h51a13 13 0 0 1 13 13v5H39Z"/>
    <path class="card-art-light card-art-dim" d="M48 109h59"/>
    <g class="card-art-device-group">
      <path class="card-art-arm-shadow" d="m77 96 24-45 46-9 20 12"/>
      <path class="card-art-arm" d="m77 96 24-45 46-9 20 12"/>
      <path class="card-art-arm-inset" d="m77 96 24-45 46-9 20 12"/>
      <circle class="card-art-outline" cx="77" cy="96" r="12"/>
      <circle class="card-art-outline" cx="101" cy="51" r="10"/>
      <circle class="card-art-outline" cx="147" cy="42" r="9"/>
      <circle class="card-art-accent" cx="77" cy="96" r="4"/>
      <circle class="card-art-accent" cx="101" cy="51" r="3.5"/>
      <circle class="card-art-accent" cx="147" cy="42" r="3"/>
      <path class="card-art-metal" d="m167 54 8 5 2 10-4 5m-6-20-4 7-7 3-5-3"/>
    </g>
    <rect class="card-art-panel" x="169" y="82" width="51" height="24" rx="6"/>
    <rect class="card-art-tint" x="182" y="78" width="25" height="17" rx="3"/>
    <path class="card-art-rule" d="M187 84h15m-9 5h3"/>
    <path class="card-art-guide" d="M179 58c16-10 23 3 21 14"/>
    <path class="card-art-motion-path card-art-trace" d="M179 58c16-10 23 3 21 14" pathLength="1"/>
    <path class="card-art-rule" d="m196 70 4 4 4-5"/>
  `);

  const language = scene('language', `
    <rect class="card-art-shadow" x="33" y="39" width="143" height="57" rx="11"/>
    <g class="card-art-device-group">
      <path class="card-art-outline" d="M39 28h118a11 11 0 0 1 11 11v34a11 11 0 0 1-11 11H68L53 95V84H39a11 11 0 0 1-11-11V39a11 11 0 0 1 11-11Z"/>
      <circle class="card-art-tint" cx="49" cy="53" r="10"/>
      <path class="card-art-rule" d="M45 53h8m-4-4v8"/>
      <path class="card-art-light" d="M68 45h75m-75 11h55m-55 11h39"/>
      <path class="card-art-light card-art-dim" d="M39 75h14m99-35h6"/>
    </g>
    <path class="card-art-panel" d="M113 70h92a10 10 0 0 1 10 10v22a10 10 0 0 1-10 10h-10v8l-13-8h-69a10 10 0 0 1-10-10V80a10 10 0 0 1 10-10Z"/>
    <rect class="card-art-tint" x="113" y="81" width="39" height="20" rx="7"/>
    <circle class="card-art-type-dot" cx="124" cy="91" r="2"/>
    <circle class="card-art-type-dot" cx="132" cy="91" r="2" style="--dot-delay: .17s"/>
    <circle class="card-art-type-dot" cx="140" cy="91" r="2" style="--dot-delay: .34s"/>
    <path class="card-art-rule" d="M160 87h41m-41 9h30"/>
  `);

  const files = scene('import', `
    <ellipse class="card-art-shadow" cx="113" cy="111" rx="83" ry="6"/>
    <g class="card-art-device-group">
      <rect class="card-art-outline" x="43" y="36" width="60" height="69" rx="8"/>
      <path class="card-art-panel" d="M40 25h37l16 16v54a7 7 0 0 1-7 7H40a7 7 0 0 1-7-7V32a7 7 0 0 1 7-7Z"/>
      <path class="card-art-tint" d="M77 25v16h16Z"/>
      <path class="card-art-rule" d="M45 48h22m-22 9h35m-35 9h35m-35 9h28"/>
      <rect class="card-art-tint" x="45" y="81" width="17" height="11" rx="3"/>
      <path class="card-art-rule" d="m50 85-2 1.5 2 1.5m7-3 2 1.5-2 1.5"/>
    </g>
    <path class="card-art-outline" d="M148 49h24l8 7h28a7 7 0 0 1 7 7v40h-74V56a7 7 0 0 1 7-7Z"/>
    <path class="card-art-tint" d="M145 66h69a5 5 0 0 1 5 6l-8 27a7 7 0 0 1-7 5h-62a5 5 0 0 1-5-6l3-27a5 5 0 0 1 5-5Z"/>
    <path class="card-art-rule" d="M175 85h23m-23 6h16"/>
    <path class="card-art-guide" d="M101 53h9c12 0 16 15 29 15h10"/>
    <g class="card-art-import-arrow">
      <circle class="card-art-plate" cx="126" cy="65" r="11"/>
      <path class="card-art-rule" d="M121 65h10m-4-4 4 4-4 4"/>
    </g>
  `);

  window.overviewCardArt = { vision, voice, motion, language, import: files };
})();
