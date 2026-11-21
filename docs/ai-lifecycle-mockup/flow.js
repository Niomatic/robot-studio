'use strict';

(() => {
  const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (mark) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[mark]);
  const accents = new Set(['blue', 'cyan', 'violet', 'green', 'amber']);
  const actions = { story: 'story-step', lifecycle: 'stage' };
  const descriptions = { story: 'Example steps', route: 'Runtime data flow', lifecycle: 'Lifecycle stages' };
  const curves = {
    across: { size: '0 0 100 64', path: 'M0 18 C41 18 59 46 100 46', arrow: 'M83 37 L94 46 L82 53' },
    down: { size: '0 0 80 48', path: 'M26 0 C26 22 54 26 54 48', arrow: 'M46 36 L54 44 L60 35' },
  };

  const tone = (value) => accents.has(value) ? ` rf-tone-${value}` : '';

  function curve(name, index, playing) {
    const { size, path, arrow } = curves[name];
    return `<svg class="rf-curve rf-curve--${name}" viewBox="${size}" preserveAspectRatio="none" aria-hidden="true">
      <path class="rf-edge-halo" d="${path}"/>
      <path class="rf-edge-line" d="${path}"/>
      <path class="rf-edge-arrow" d="${arrow}"/>
      ${playing ? `<circle class="rf-packet" r="3.3">
        <animateMotion path="${path}" dur="1.65s" begin="${(index * .22).toFixed(2)}s" repeatCount="indefinite"/>
      </circle>` : ''}
    </svg>`;
  }

  function edge(source, index, activeIndex, playing) {
    const state = index < activeIndex ? ' is-complete' : index === activeIndex ? ' is-next' : '';
    return `<span class="rf-edge${state}${tone(source.accent)}">
      ${source.link ? `<small class="rf-edge-label">${escape(source.link)}</small>` : ''}
      ${curve('across', index, playing)}${curve('down', index, playing)}
    </span>`;
  }

  function card(node, index, count, action, active) {
    const properties = `class="rf-node${tone(node.accent)}${active ? ' is-active' : ''}"
      ${index > 0 ? 'data-inlet' : ''} ${index < count - 1 ? 'data-outlet' : ''}`;
    const copy = `${node.art ? `<span class="rf-node-art" aria-hidden="true">${node.art}</span>` : ''}
      <span class="rf-node-copy">
        ${node.tag ? `<small class="rf-node-tag">${escape(node.tag)}</small>` : ''}
        <strong>${escape(node.title)}</strong>
        ${node.subtitle ? `<small class="rf-node-caption">${escape(node.subtitle)}</small>` : ''}
      </span>`;
    return action
      ? `<button type="button" ${properties} data-action="${action}" data-value="${escape(node.id)}" aria-pressed="${active}">${copy}</button>`
      : `<div ${properties}>${copy}</div>`;
  }

  function render(nodes, { active, playing = false, mode = 'route' } = {}) {
    if (!nodes.length) return '';
    const count = nodes.length;
    const selectedMode = Object.hasOwn(descriptions, mode) ? mode : 'route';
    const action = actions[selectedMode];
    const activeIndex = nodes.findIndex((node) => node.id === active);
    const chart = nodes.map((node, index) => card(node, index, count, action, index === activeIndex) +
      (index < count - 1 ? edge(node, index, activeIndex, playing && (selectedMode !== 'story' || index === activeIndex)) : '')).join('');
    return `<div class="rf-shell">
      <div class="rf-flow rf-flow--${selectedMode}${count === 1 ? ' rf-single' : ''}${playing ? ' is-playing' : ''}"
        style="--rf-links:${count - 1}" role="group" aria-label="${descriptions[selectedMode]}">${chart}</div>
    </div>`;
  }

  window.robotStudioFlow = { render };
})();
