/** Keep the actual source courtyard; a private routing template has no body artwork. */
interface RoutingFootprint {
  fpLines: { layer?: { getString(): string } }[];
  getString(): string;
}

export function routingTemplate(footprint: RoutingFootprint): string {
  // Fab body rectangles came from pad-centred extents, not actual assembly bounds.
  // Sourced courtyard, pads and owned NPTH remain unchanged, with normal DRC rules.
  footprint.fpLines = footprint.fpLines.filter((line) => /[FB]\.CrtYd/.test(line.layer?.getString() ?? ''));
  return footprint.getString().replace(/\(layer ("?)F\.SilkS\1\)/g, '(layer "F.Fab")');
}
