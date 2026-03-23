export const neuralTheme = {
  background: "#0a0a1a",
  palette: [
    "#22d3ee", // cyan
    "#a78bfa", // purple
    "#f59e0b", // amber
    "#10b981", // emerald
    "#f472b6", // pink
    "#60a5fa", // blue
    "#34d399", // green
    "#fb923c", // orange
  ],
  nodeSize: (connections: number) => Math.max(3, Math.min(12, 3 + connections * 0.8)),
  nodeOpacity: 0.9,
  edgeOpacity: 0.35,
  edgeWidth: 1.5,
  focus: {
    dimOpacity: 0.08,
    brightOpacity: 1.0,
    transitionMs: 800,
  },
  glowIntensity: 0.6,
};

export function getNodeColor(type: string, palette: string[]): string {
  let hash = 0;
  for (let i = 0; i < type.length; i++) {
    hash = (hash << 5) - hash + type.charCodeAt(i);
    hash |= 0;
  }
  return palette[Math.abs(hash) % palette.length];
}
