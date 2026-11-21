'use strict';

window.robotStudioStory = (() => {
  const light = [
    { id: 'capture', title: 'Capture an image', subtitle: 'Use a camera frame', tag: 'Input', link: 'Image', accent: 'blue',
      explanation: 'The robot starts with an image of the status light. The two buttons above use the same 32 × 32 pixel images included with the offline example.',
      handoff: '32 × 32 RGB image' },
    { id: 'prepare', title: 'Prepare the pixels', subtitle: 'Split red, green and blue', tag: 'Prepare', link: 'RGB tensor', accent: 'cyan',
      explanation: 'Robot Studio puts the red, green and blue channels in separate layers and scales each channel to a value from 0 to 1.',
      handoff: '1 × 3 × 32 × 32 numeric input' },
    { id: 'classify', title: 'Compare the colours', subtitle: 'Run the ONNX model', tag: 'Inference', link: 'Two scores', accent: 'violet',
      explanation: 'The model examines the centre 6 × 6 pixels, averages their colour channels and compares red with green. It returns one score for green and one for amber.',
      handoff: 'Green score and amber score' },
    { id: 'deliver', title: 'Return the label', subtitle: 'Give the robot a colour', tag: 'Output', accent: 'green',
      explanation: 'The program picks the label with the higher score. Robot code can use that result as an input to its next decision.',
      handoff: 'Light colour · Green or Amber' },
  ];
  const voice = [
    { id: 'capture', title: 'Capture speech', subtitle: 'Record a short clip', tag: 'Input', link: 'Audio', accent: 'blue',
      explanation: 'A microphone captures the words spoken to the robot. Choose one of the example phrases to follow it through the diagram.',
      handoff: 'Short audio clip' },
    { id: 'prepare', title: 'Prepare the audio', subtitle: 'Match the model input', tag: 'Prepare', link: 'Audio features', accent: 'cyan',
      explanation: 'The audio adapter prepares the recording in the sample rate and feature format expected by the speech model.',
      handoff: 'Model-specific audio features' },
    { id: 'classify', title: 'Transcribe speech', subtitle: 'Run the speech model', tag: 'Inference', link: 'Text', accent: 'violet',
      explanation: 'The speech model turns those audio features into a text transcript.',
      handoff: 'Transcript' },
    { id: 'deliver', title: 'Pass on the words', subtitle: 'Return text to the robot', tag: 'Output', accent: 'green',
      explanation: 'The robot program receives the transcript. A separate command parser decides which action, if any, matches those words.',
      handoff: 'Text for the command parser' },
  ];
  const steps = (model) => model.id === 'voice' ? voice : light;

  function render(model, state) {
    const list = steps(model);
    const index = Math.max(0, list.findIndex((step) => step.id === state.step));
    const current = list[index];
    const example = model.samples.find(({ id }) => id === state.sample) ?? model.samples[0];
    const speech = model.id === 'voice';
    const runLabel = state.playing ? 'Pause example' : state.paused ? 'Resume example' : state.complete ? 'Replay example' : 'Run example';
    const illustrations = window.robotStudioIllustrations;
    const nodes = list.map((step) => ({
      ...step,
      art: illustrations.render(step.id, { sample: example.id, speech, resolved: state.complete }),
      link: step.link,
    }));
    const sampleButtons = model.samples.map((sample) => `<button type="button" class="story-sample" data-action="story-sample" data-value="${sample.id}"
      aria-pressed="${sample.id === example.id}" aria-label="${esc(sample.title)}">
      ${speech ? icon('audio') : illustrations.sampleImage(sample.id)}<span>${esc(sample.title)}</span>
    </button>`).join('');
    return `<section class="panel walkthrough" aria-labelledby="walkthrough-title">
      <header class="walkthrough-head">
        <div><h2 id="walkthrough-title">${speech ? 'From voice to text' : 'From camera to colour'}</h2>
          <p>${speech ? 'Follow a spoken phrase from the microphone to the robot’s program.' : 'Follow the same frame from the camera to the colour the robot receives.'}</p></div>
        <div class="story-controls">
          <div class="story-samples" role="group" aria-label="${speech ? 'Example phrase' : 'Example image'}">${sampleButtons}</div>
          ${button(runLabel, 'story-run', { tone: 'primary', symbol: state.playing ? 'pause' : 'play' })}
        </div>
      </header>
      <div class="story-canvas">${window.robotStudioFlow.render(nodes, { active: current.id, playing: state.playing, mode: 'story' })}</div>
      <div class="story-inspector">
        <div class="story-detail">
          <small>Step ${index + 1} of ${list.length}</small>
          <h3>${esc(current.title)}</h3>
          <p>${esc(current.explanation)}</p>
        </div>
        <div class="story-handoff" ${state.complete ? 'role="status"' : ''}>
          ${icon(state.complete ? 'check' : 'output')}
          <div><small>${state.complete ? 'Example result' : 'Passed to the next step'}</small>
            <strong>${esc(state.complete ? example.output : current.handoff)}</strong></div>
        </div>
      </div>
      <footer class="story-footer">
        <div class="story-navigation" role="group" aria-label="Walkthrough controls">
          ${button('Previous step', 'story-previous', { symbol: 'back', disabled: index === 0 })}
          ${button('Next step', 'story-next', { symbol: 'arrow', disabled: index === list.length - 1 })}
        </div>
        ${button('Choose a deployment target', 'workspace', { value: 'lifecycle', symbol: 'target', tone: 'ghost' })}
      </footer>
    </section>`;
  }

  return { steps, render };
})();
