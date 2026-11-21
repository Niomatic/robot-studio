'use strict';

window.robotStudioDestinations = (() => {
  const kinds = [
    { id: 'computer', label: 'Personal computer or workstation', art: 'lan' },
    { id: 'board', label: 'Onboard computer or board', art: 'onboard' },
    { id: 'api', label: 'Existing inference API', art: 'cloud' },
    { id: 'host', label: 'Other host', art: 'lan' },
  ];
  let next = 1;

  function open(dialog, add) {
    dialog.innerHTML = `<form class="destination-form">
      <h2 id="destination-title">Add a destination</h2>
      <p>Describe where the model would run in this preview.</p>
      <label class="field">Name<input name="name" required maxlength="64" placeholder="Workshop computer"></label>
      <label class="field">Kind<select name="kind">${kinds.map(({ id, label }) =>
        `<option value="${id}">${label}</option>`).join('')}</select></label>
      <div class="destination-fields">
        <label class="field">Board, host or endpoint<input name="address" required maxlength="140" placeholder="Board name, hostname or URL"></label>
        <label class="field">Connection<input name="transport" required maxlength="48" placeholder="Wi-Fi, USB or HTTPS"></label>
        <label class="field">Runtime<input name="runtime" required maxlength="64" placeholder="ONNX Runtime"></label>
      </div>
      <details>
        <summary>Compatibility details</summary>
        <div class="destination-fields">
          <label class="field">Platform or architecture<input name="platform" maxlength="64" placeholder="Linux ARM64"></label>
          <label class="field">Accepted artifact formats<input name="formats" maxlength="64" placeholder="ONNX"></label>
        </div>
      </details>
      <p class="destination-proposal" aria-live="polite"></p>
      <div class="dialog-actions">
        <button class="button ghost" type="button" data-proposal>Preview an agent proposal</button>
        <button class="button" type="button" data-cancel>Cancel</button>
        <button class="button primary" type="submit">Add destination</button>
      </div>
    </form>`;
    const form = dialog.querySelector('form');
    let source = 'User';
    form.querySelector('[data-cancel]').addEventListener('click', () => dialog.close());
    form.querySelector('[data-proposal]').addEventListener('click', () => {
      const proposal = {
        name: 'Workshop GPU computer', kind: 'computer', address: 'workshop-gpu.local',
        transport: 'Workshop LAN', runtime: 'ONNX Runtime', platform: 'Linux x64', formats: 'ONNX',
      };
      for (const [key, value] of Object.entries(proposal)) form.elements.namedItem(key).value = value;
      source = 'Agent proposal';
      form.querySelector('.destination-proposal').textContent = 'Example agent proposal loaded. Review or edit the fields before adding.';
      form.elements.namedItem('name').focus();
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const values = Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, value.trim()]));
      const blank = ['name', 'address', 'transport', 'runtime'].find((key) => !values[key]);
      if (blank) {
        form.elements.namedItem(blank).focus();
        form.querySelector('.destination-proposal').textContent = 'Fill in the field to add this destination.';
        return;
      }
      const kind = kinds.find(({ id }) => id === values.kind);
      dialog.close();
      add({
        id: 'destination-' + next++, label: values.name, detail: kind.label,
        profile: kind.art, existingApi: kind.id === 'api', custom: { ...values, source },
        route: { endpoint: values.name, transport: values.transport },
        candidates: [],
        deployment: {
          status: 'ready',
          steps: [
            { label: 'Check the destination', detail: 'Verify the connection, runtime and supported artifact format.' },
            kind.id === 'api'
              ? { label: 'Review the API contract', detail: 'Check request and response formats and the permitted test input.' }
              : { label: 'Stage the release', detail: 'Review this destination and the model version before staging.' },
            { label: 'Verify the runtime', detail: 'Read the model checksum, active version and health from the target.' },
          ],
        },
      });
    });
    dialog.showModal();
  }

  return { open };
})();
