import { Check, Copy, Download, KeyRound, Wifi } from 'lucide-react';
import { useState } from 'react';
import { STATUS_LIGHT_SIZE, statusLightPixels } from '@core/ai/statusLight';
import robotClient from '@core/ai/status_light_client.py?raw';

const sampleFrame = `data:application/octet-stream;base64,${btoa(String.fromCharCode(...statusLightPixels('green')))}`;

function downloadRobotClient() {
  const url = URL.createObjectURL(new Blob([robotClient], { type: 'text/x-python' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'status_light_client.py';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function CopyButton({ label, value }: { label: string; value: string }) {
  const [status, setStatus] = useState('');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setStatus('Copied');
    } catch {
      setStatus('Select the text to copy it.');
    }
  };
  return (
    <span className="lc-lan-copy">
      <button className="btn" type="button" onClick={() => void copy()}>
        {status === 'Copied' ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />} {label}
      </button>
      {status && <small role="status">{status}</small>}
    </span>
  );
}

export function WifiDeploymentConnection({ endpoint, credentials }: {
  endpoint: string;
  credentials(): Promise<{ token: string }>;
}) {
  const [token, setToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState('');
  const curl = `curl --fail -H "Authorization: Bearer YOUR_TOKEN" -H "Content-Type: application/octet-stream" --data-binary "@frame.rgb" "${endpoint}"`;
  const python = `python3 status_light_client.py "${endpoint}"`;

  const reveal = async () => {
    if (token) { setToken(''); return; }
    setLoading(true);
    setProblem('');
    try {
      setToken((await credentials()).token);
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="lc-lan-connection" aria-label="Robot connection instructions">
      <h3><Wifi size={17} aria-hidden /> Connect the robot</h3>
      <p>On the same private network, send a POST request with one {STATUS_LIGHT_SIZE} × {STATUS_LIGHT_SIZE} frame. Crop around the light and resize it, then send packed RGB8 bytes in row order.</p>
      <div className="lc-lan-endpoint">
        <code data-lan-endpoint>{endpoint}</code>
        <CopyButton label="Copy endpoint" value={endpoint} />
      </div>
      <div className="lc-lan-credentials">
        <p><KeyRound size={15} aria-hidden /> Use the release’s access token in the Authorization header.</p>
        <div className="lc-actions">
          <button className="btn" type="button" disabled={loading} aria-expanded={Boolean(token)} onClick={() => void reveal()}>
            {token ? 'Hide access token' : loading ? 'Reading access token…' : 'Show access token'}
          </button>
          {token && <CopyButton label="Copy access token" value={token} />}
        </div>
        {token && <input className="input" aria-label="Access token" type="text" value={token} readOnly spellCheck={false}
          autoComplete="off" onFocus={(event) => event.currentTarget.select()} />}
        {problem && <p className="ai-finding error" role="alert">{problem}</p>}
      </div>
      <p>Use the downloadable green-light frame to check the connection from the robot’s computer.</p>
      <div className="lc-actions">
        <button className="btn" type="button" onClick={downloadRobotClient}><Download size={14} aria-hidden /> Download robot client</button>
        <a className="btn" href={sampleFrame} download="frame.rgb"><Download size={14} aria-hidden /> Download test frame</a>
      </div>
      <details className="ai-detail-group">
        <summary>curl command</summary>
        <p>Replace YOUR_TOKEN with the access token. In Windows PowerShell, use curl.exe.</p>
        <pre><code>{curl}</code></pre>
        <CopyButton label="Copy curl command" value={curl} />
      </details>
      <details className="ai-detail-group">
        <summary>Python robot client</summary>
        <p>Run the downloaded client on the robot. It prompts for the token or reads ROBOT_STUDIO_AI_TOKEN from the environment. Add <code>--frame frame.rgb</code> to use the test frame instead of the camera.</p>
        <pre><code>{python}</code></pre>
        <CopyButton label="Copy Python command" value={python} />
      </details>
    </section>
  );
}
