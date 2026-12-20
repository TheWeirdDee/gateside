import map from '../../data/map.json';

const cities = map.cities as unknown as Record<string, [string, number, number]>;
export const cityCode = (name: string) => cities[name]?.[0];

interface Props {
  from?: string;
  to?: string;
  /** Names the two ends. Off where the codes are printed beside the map anyway. */
  codes?: boolean;
}

/** Nigeria as dots, with the flight drawn across it. Outline from Natural Earth, public domain. */
export function RouteMap({ from = '', to = '', codes = true }: Props) {
  const a = cities[from];
  const b = cities[to];
  let arc = '';
  if (a && b && a !== b) {
    const [dx, dy] = [b[1] - a[1], b[2] - a[2]];
    const long = Math.hypot(dx, dy);
    const lift = Math.min(70, long * 0.32) * (dx < 0 ? -1 : 1);
    const mx = (a[1] + b[1]) / 2 + (dy / long) * lift;
    const my = (a[2] + b[2]) / 2 - (dx / long) * lift;
    arc = `M${a[1]} ${a[2]}Q${mx.toFixed(1)} ${my.toFixed(1)} ${b[1]} ${b[2]}`;
  }
  return (
    <svg className="route-map" viewBox="0 0 400 322" aria-hidden="true">
      <path className="land" d={map.outline} />
      <path className="dots" d={map.dots} />
      {Object.entries(cities).map(([name, [, x, y]]) => (
        <circle key={name} className="town" cx={x} cy={y} r="2" />
      ))}
      {arc && (
        <g key={arc}>
          <path className="arc" d={arc} pathLength={1} />
          <path className="comet" d={arc} pathLength={1} />
        </g>
      )}
      {[a, b].map(
        (c, i) =>
          c && (
            <g key={i + c[0]} className={i ? 'end to' : 'end'}>
              <circle className="ring" cx={c[1]} cy={c[2]} r="9" />
              <circle cx={c[1]} cy={c[2]} r="4" />
              {codes && (
                <text x={c[1]} y={c[2] + 22} textAnchor="middle">
                  {c[0]}
                </text>
              )}
            </g>
          ),
      )}
    </svg>
  );
}
