import { interfaceCount } from '../compute';
import type { ComputeIssue, ComputeRule } from '../computeBudget';

/**
 * More CSI cameras joined to a computer — by a wire whose ends they are, or by their CSI nets — or stated to be needed on it,
 * than it has camera ports. A USB camera takes no camera port.
 */
export const computeCameras: ComputeRule = {
  id: 'compute.csi',
  title: 'Camera without a port',
  what: 'More CSI cameras joined to a computer (by a wire between them or by signal nets), or stated as needed, than the camera (CSI) ports its maker states.',
  check({ computers }) {
    const issues: ComputeIssue[] = [];
    for (const c of computers) {
      const csi = c.cameras.filter((camera) => camera.csi);
      const asked = Math.max(csi.length, ...c.needs.map((need) => need.cameras ?? 0));
      if (!asked) continue;
      const ports = interfaceCount(c.profile, 'csi');
      const who = `${c.partId} (${c.def.name})`;
      const portWords = ports.stated ? `${ports.count} camera port${ports.count === 1 ? '' : 's'}` : 'no camera port its data states';
      if (csi.length > ports.count) {
        const without = csi.slice(ports.count);
        issues.push({ rule: this.id, severity: 'error', message: `${csi.length} CSI camera${csi.length > 1 ? 's are' : ' is'} joined to ${who}, which has ${portWords}: ${without.map((cam) => cam.partId).join(', ')} ${without.length > 1 ? 'have' : 'has'} no port.`, computer: c.partId, parts: [c.partId, ...without.map((cam) => cam.partId)] });
      } else if (asked > ports.count) {
        issues.push({ rule: this.id, severity: 'error', message: `${asked} cameras are needed on ${who} (${c.needs.find((need) => (need.cameras ?? 0) === asked)?.what ?? 'stated'}); it has ${portWords}.`, computer: c.partId, parts: [c.partId] });
      }
    }
    return issues;
  },
};
