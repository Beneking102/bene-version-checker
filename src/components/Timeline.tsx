import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import type { Advisories, History } from "@/lib/check";
import { formatDate } from "@/lib/dates";
import type { Release } from "@/lib/types";
import { majorOf } from "@/lib/versions";
import { plural } from "./severity";

const ROW = 30;
const GUTTER = 56;
const EDGE = 14;
const AXIS = 34;
const MAX_ROWS = 14;
const REACH = 26; // how far a pointer may be away from a release

interface Point {
  release: Release;
  x: number;
  y: number;
  /** Undefined while the release has not been looked up. */
  affected?: boolean;
}

const COLORS = {
  affected: { fill: "fill-critical", text: "text-critical", label: "Known vulnerabilities" },
  clean: { fill: "fill-sky", text: "text-sky", label: "None known" },
  open: { fill: "fill-soft", text: "text-soft", label: "Not looked up yet" },
};
const state = ({ affected }: Point) => (affected === undefined ? "open" : affected ? "affected" : "clean");

interface Row {
  label: string;
  releases: Release[];
}

/** One row per major version, the newest on top. Very old ones share the last row. */
function toRows(releases: Release[]): Row[] {
  const byMajor = Map.groupBy(releases, (release) => majorOf(release.version));
  const majors = [...byMajor.keys()].sort((a, b) => b - a);
  const own = majors.length > MAX_ROWS ? majors.slice(0, MAX_ROWS - 1) : majors;
  const rows = own.map((major) => ({ label: `${major}.x`, releases: byMajor.get(major)! }));
  if (own.length < majors.length) rows.push({ label: "older", releases: majors.slice(own.length).flatMap((major) => byMajor.get(major)!) });
  return rows;
}

function yearTicks(from: number, to: number, width: number): Array<{ time: number; label: string }> {
  const first = new Date(from).getUTCFullYear() + 1;
  const last = new Date(to).getUTCFullYear();
  const step = Math.max(1, Math.ceil((last - first + 1) / Math.max(2, Math.floor(width / 64))));
  return Array.from({ length: Math.max(0, Math.floor((last - first) / step) + 1) }, (_, i) => {
    const year = last - i * step;
    return { time: Date.UTC(year, 0, 1), label: `${year}` };
  });
}

interface Props {
  history: History;
  advisories: Advisories;
  version: string;
  onSelect: (version: string) => void;
}

export function Timeline({ history, advisories, version, onSelect }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hovered, setHovered] = useState<Point | null>(null);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry!.contentRect.width)));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  const { rows, points, ticks, undated } = useMemo(() => {
    const selected = history.releases.find((release) => release.version === version);
    const all = selected && !history.shown.includes(selected) ? [...history.shown, selected] : history.shown;
    const dated = all.filter((release) => release.publishedAt);
    const times = dated.map((release) => Date.parse(release.publishedAt!));
    const from = Math.min(...times);
    const to = Math.max(...times, from + 86_400_000);
    const place = (time: number) => GUTTER + EDGE + ((time - from) / (to - from)) * Math.max(0, width - GUTTER - EDGE * 2);
    const rows = toRows(dated);
    const points = rows.flatMap((row, index) =>
      row.releases.map((release): Point => ({
        release,
        x: place(Date.parse(release.publishedAt!)),
        y: index * ROW + ROW / 2,
        affected: advisories.has(release.version) ? advisories.get(release.version)!.length > 0 : undefined,
      })),
    );
    // Drawn last, so that a release without problems is never hidden behind the others.
    const layer = ({ affected }: Point) => (affected === undefined ? 0 : affected ? 1 : 2);
    points.sort((a, b) => layer(a) - layer(b));
    const ticks = dated.length > 0 ? yearTicks(from, to, width).map((tick) => ({ ...tick, x: place(tick.time) })) : [];
    return { rows, points, ticks, undated: all.length - dated.length };
  }, [history, advisories, version, width]);

  if (points.length < 2 && width > 0) return null;

  const height = rows.length * ROW + AXIS;
  const selected = points.find((point) => point.release.version === version);
  const affectedCount = points.filter((point) => point.affected).length;

  function nearest(event: PointerEvent<SVGSVGElement>): Point | null {
    const area = event.currentTarget.getBoundingClientRect();
    const [x, y] = [event.clientX - area.left, event.clientY - area.top];
    let best: Point | null = null;
    let distance = REACH;
    for (const point of points) {
      const current = Math.hypot(point.x - x, (point.y - y) * 1.4);
      if (current < distance) [best, distance] = [point, current];
    }
    return best;
  }

  return (
    <div>
      <div ref={box} className="relative">
        {width > 0 && (
          <svg
            width={width}
            height={height}
            role="img"
            aria-label={`Time line of ${plural(points.length, "release")}. ${affectedCount} of them have known vulnerabilities. Use the version list to switch.`}
            className={`block touch-pan-y select-none ${hovered ? "cursor-pointer" : ""}`}
            onPointerMove={(event) => setHovered(nearest(event))}
            onPointerLeave={() => setHovered(null)}
            onClick={(event) => {
              const point = nearest(event as unknown as PointerEvent<SVGSVGElement>);
              if (point) onSelect(point.release.version);
            }}
          >
            {ticks.map(({ x, label }) => (
              <g key={label}>
                <line x1={x} x2={x} y1={0} y2={height - AXIS + 6} className="stroke-line" strokeOpacity={0.55} />
                <text x={x} y={height - 8} textAnchor="middle" className="fill-soft text-xs">{label}</text>
              </g>
            ))}
            {rows.map((row, index) => {
              const own = points.filter((point) => row.releases.includes(point.release)).map((point) => point.x);
              const y = index * ROW + ROW / 2;
              return (
                <g key={row.label}>
                  <text x={0} y={y + 4} className="fill-soft font-mono text-xs">{row.label}</text>
                  <line x1={Math.min(...own)} x2={Math.max(...own)} y1={y} y2={y} className="stroke-sky" strokeOpacity={0.2} strokeWidth={2} />
                </g>
              );
            })}
            {points.map((point) =>
              point.affected ? (
                <rect key={point.release.version} x={point.x - 3.75} y={point.y - 3.75} width={7.5} height={7.5} rx={1.5} transform={`rotate(45 ${point.x} ${point.y})`} className="fill-critical" fillOpacity={0.62} />
              ) : (
                <circle key={point.release.version} cx={point.x} cy={point.y} r={point.affected === undefined ? 3 : 4.75} className={point.affected === undefined ? "fill-soft" : "fill-sky"} fillOpacity={point.affected === undefined ? 0.4 : 0.9} />
              ),
            )}
            {hovered && <circle cx={hovered.x} cy={hovered.y} r={9} className="fill-none stroke-text" strokeOpacity={0.6} strokeWidth={1.5} />}
            {selected && (
              <g>
                <line x1={selected.x} x2={selected.x} y1={0} y2={height - AXIS + 6} className="stroke-text" strokeOpacity={0.35} strokeDasharray="2 4" />
                <circle cx={selected.x} cy={selected.y} r={9.5} className={`stroke-text ${COLORS[state(selected)].fill}`} strokeWidth={2.5} />
              </g>
            )}
          </svg>
        )}
        {hovered && (
          <div
            className="pointer-events-none absolute z-10 w-max max-w-60 -translate-y-full rounded-xl bg-raised px-3 py-2 text-sm shadow-xl shadow-ink/60"
            style={{ left: Math.min(Math.max(0, hovered.x - 60), Math.max(0, width - 190)), top: hovered.y - 14 }}
          >
            <p className="font-mono font-semibold break-all">{hovered.release.version}</p>
            <p className="text-soft">{formatDate(hovered.release.publishedAt!)}</p>
            <p className={COLORS[state(hovered)].text}>{COLORS[state(hovered)].label}</p>
          </div>
        )}
      </div>
      <p className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-soft">
        <span className="flex items-center gap-2.5"><span className="size-2.5 rounded-full bg-sky" />No known vulnerability</span>
        <span className="flex items-center gap-2.5"><span className="size-2 rotate-45 rounded-[1.5px] bg-critical" />Known vulnerabilities</span>
        {undated > 0 && <span>{plural(undated, "release")} without a date {undated === 1 ? "is" : "are"} not drawn</span>}
      </p>
    </div>
  );
}
