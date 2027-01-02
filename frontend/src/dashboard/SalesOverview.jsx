import React, { useMemo, useState, useRef, useEffect } from "react";
import { format, parseISO } from "date-fns";
import { money } from "./Performance";
import { series, leaders } from "./salesSeries.mjs";
const channels = ["Showroom", "Website"];
const colors = { Showroom: "#64172e", Website: "#b58230" };
const day = (s) => format(parseISO(s), "d MMM");
const hour = (h) => (h % 12 || 12) + (h < 12 || h === 24 ? " am" : " pm");
const total = (b) => b.Showroom + b.Website;

export function SalesFilters({ d, channel, changeChannel, choose }) {
  const [start, from] = useState(d.start),
    [end, to] = useState(d.end);
  const valid =
    start &&
    end &&
    start <= end &&
    end <= d.today &&
    Date.parse(end) - Date.parse(start) <= 365 * 86400000;
  const changed = start !== d.start || end !== d.end;
  return (
    <form
      className="ks-head"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) choose({ preset: "custom", start, end });
      }}
    >
      <div>
        <small>KHAN’S COUTURE</small>
        <h2>Sales overview</h2>
      </div>
      <div className="ks-filters">
        <label className="ks-channel">
          Channel
          <select
            value={channel}
            onChange={(e) => changeChannel(e.target.value)}
          >
            {["Both", ...channels].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          From
          <input
            type="date"
            required
            max={d.today}
            value={start}
            onChange={(e) => from(e.target.value)}
          />
        </label>
        <label>
          To
          <input
            type="date"
            required
            max={d.today}
            value={end}
            onChange={(e) => to(e.target.value)}
          />
        </label>
        {changed && (
          <button type="submit" disabled={!valid}>
            Apply
          </button>
        )}
        {!changed &&
          (d.end !== d.today ||
            Date.parse(d.end) - Date.parse(d.start) !== 9 * 86400000) && (
            <button type="button" onClick={() => choose({ preset: "ten" })}>
              Last 10 days
            </button>
          )}
      </div>
      {changed && !valid && (
        <p role="alert">Choose up to 366 days, ending today or earlier.</p>
      )}
    </form>
  );
}

function scale(values) {
  const lo = Math.min(0, ...values),
    hi = Math.max(0, ...values);
  const step = Math.max(1, Math.ceil((hi - lo || 400) / 4));
  const unit = 10 ** Math.floor(Math.log10(step));
  const gap = Math.ceil(step / unit) * unit;
  const min = Math.floor(lo / gap) * gap,
    max = Math.max(min + gap * 4, Math.ceil(hi / gap) * gap);
  return Array.from({ length: 1 + (max - min) / gap }, (_, i) => min + i * gap);
}
function tick(n) {
  for (const [size, label] of [
    [1e9, "Cr"],
    [1e7, "L"],
    [1e5, "k"],
  ]) {
    if (Math.abs(n) >= size) return "₹" + Number((n / size).toFixed(2)) + label;
  }
  return money(n);
}
function Plot({ points, sources, heat, drill, open, show }) {
  const [selected, set] = useState(null);
  const scroller=useRef(null);
  const all = heat ? points.flatMap((d) => d.hours) : points;
  const high = Math.max(...all.map(total));
  const active = selected ?? all.findIndex((b) => total(b) === high);
  const current = all[Math.max(0, active)] || all[0];
  const width = Math.max(550, points.length * (drill ? 32 : 44) + 76);
  const step = (width - 80) / points.length,
    x = (i) => 58 + (i + 0.5) * step;
  const ticks = scale(points.flatMap((b) => sources.map((s) => b[s])));
  const y = (n) => 220 - (195 * (n - ticks[0])) / (ticks.at(-1) - ticks[0]);
  const label = (i) => (drill ? hour(points[i].label) : day(points[i].label));
  useEffect(()=>{
    const el=scroller.current;
    if(el && el.scrollWidth>el.clientWidth){
      const i=heat?Math.floor(Math.max(0,active)/15):Math.max(0,active);
      el.scrollLeft=Math.max(0,x(i)-el.clientWidth/2);
    }
  },[points.length,drill,heat]);
  const describe = (i) =>
    heat
      ? label(Math.floor(i / 15)) +
        " · " +
        hour(all[i].label) +
        " – " +
        hour(all[i].label + 1)
      : label(i);
  const values = (b) =>
    heat
      ? money(total(b))
      : sources.map((s) => s + " " + money(b[s])).join("  ·  ");
  const inspect = (i) => {
    if (!drill && !heat) open(points[i].label);
    else if (all[i].rows.length)
      show((drill ? day(drill) + " · " : "") + describe(i), all[i].rows);
  };
  function hit(i) {
    const select = () => set(i);
    return {
      role: "button",
      tabIndex: 0,
      "aria-label": describe(i) + " " + values(all[i]),
      onFocus: select,
      onMouseEnter: select,
      onClick: () => {
        select();
        inspect(i);
      },
      onKeyDown: (e) => {
        if (["Enter", " "].includes(e.key)) {
          e.preventDefault();
          inspect(i);
        }
      },
    };
  }
  return (
    <>
      <div className="ks-scroll" ref={scroller}>
        <svg
          style={{
            minWidth: width,
            ...(width > 650 ? { width, height: 260 } : {}),
          }}
          viewBox={"0 0 " + width + " 260"}
          aria-label={heat ? "Sales by hour and day" : "Sales in rupees"}
        >
          {!heat ? (
            <>
              {ticks.map((n) => (
                <g key={n}>
                  <text x="49" y={y(n) + 4} textAnchor="end">
                    {tick(n)}
                  </text>
                  <path
                    d={"M58 " + y(n) + "H" + (width - 22)}
                    stroke="#e9dfd4"
                    strokeDasharray="4 4"
                  />
                </g>
              ))}
              <path
                d={"M" + x(Math.max(0, active)) + " 15V220"}
                stroke="#b7a28f"
                strokeDasharray="3 4"
              />
              {sources.map((s) => (
                <g key={s}>
                  <polyline
                    fill="none"
                    stroke={colors[s]}
                    strokeWidth="3"
                    strokeLinejoin="round"
                    points={points
                      .map((b, i) => x(i) + "," + y(b[s]))
                      .join(" ")}
                  />
                  {points.map((b, i) => (
                    <circle
                      key={i}
                      cx={x(i)}
                      cy={y(b[s])}
                      r="4"
                      stroke="white"
                      strokeWidth="1.5"
                      fill={colors[s]}
                    />
                  ))}
                </g>
              ))}
            </>
          ) : (
            [9, 12, 15, 18, 21, 24].map((h) => (
              <text key={h} textAnchor="end" x="50" y={19 + (h - 9) * 14}>
                {hour(h)}
              </text>
            ))
          )}
          {points.map((point, i) => (
            <g key={i}>
              {(!drill || i % 2 === 0) && (
                <text x={x(i)} textAnchor="middle" y="245">
                  {label(i)}
                </text>
              )}
              {heat ? (
                point.hours.map((b, h) => (
                  <rect
                    key={h}
                    {...hit(i * 15 + h)}
                    x={x(i) - step / 2 + 1}
                    y={15 + h * 14}
                    width={step - 2}
                    height="12"
                    rx="3"
                    fill={
                      total(b) < 0
                        ? "#9ca9b5"
                        : "color-mix(in srgb,#65162e " +
                          (100 * total(b)) / (high || 1) +
                          "%,#f5eee4)"
                    }
                  />
                ))
              ) : (
                <rect
                  {...hit(i)}
                  x={x(i) - step / 2}
                  y="8"
                  width={step}
                  height="244"
                  fill="transparent"
                />
              )}
            </g>
          ))}
        </svg>
      </div>
      <div className="ks-read" aria-live="polite">
        <b>{describe(Math.max(0, active))}</b> {values(current)}
      </div>
      <div className="ks-foot">
        <span>
          {heat
            ? "Select a cell for hourly details"
            : drill
              ? "9 am – midnight · Select an hour for details"
              : "Select a date for hourly sales · scroll for more dates"}
        </span>
        <b>India time</b>
      </div>
      {heat && all.some((b) => total(b) < 0) && (
        <p>Blue-grey indicates net returns.</p>
      )}
    </>
  );
}

export default function SalesOverview({ d, channel, show }) {
  const [heat, mode] = useState(false),
    [drill, open] = useState(null);
  const days = useMemo(() => series(d, channel), [d, channel]);
  const [least,sortLeast]=useState(false);
  const top = useMemo(() => leaders(d, channel, drill,least), [d, channel, drill,least]);
  const sources = channel === "Both" ? channels : [channel];
  const points = drill ? days.find((b) => b.label === drill).hours : days;
  return (
    <div className="ks-overview">
      <article>
        <div className="ks-line">
          <h2>{drill ? day(drill) : heat ? "Busiest hours" : "Sales trend"}</h2>
          <div className="ks-toggle">
            {["Sales trend", "Busiest hours"].map((v, i) => (
              <button
                key={v}
                aria-pressed={heat === !!i}
                onClick={() => {
                  mode(!!i);
                  open(null);
                }}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
        <div className="ks-key">
          {heat ? (
            <>
              Sales by hour　₹0 <i /> High
            </>
          ) : (
            sources.map((s) => (
              <span key={s}>
                <i style={{ background: colors[s] }} />
                {s}
              </span>
            ))
          )}
          {drill && <button onClick={() => open(null)}>All dates</button>}
        </div>
        <Plot
          key={channel + heat + drill}
          {...{ points, sources, heat, drill, open, show }}
        />
      </article>
      <article>
        <h2>Product sales</h2><div className="kc-rank">{["Best selling","Least selling"].map((label,i)=><button key={label} aria-pressed={least===!!i} onClick={()=>sortLeast(!!i)}>{label}</button>)}</div>
        <p>
          {drill
            ? day(drill)
            : day(d.start) + (d.start === d.end ? "" : " – " + day(d.end))}{" "}
          · {channel} · Units sold
        </p>
        {top.map((g, i) => (
          <button
            key={g.id}
            className="ks-piece" disabled={!g.rows.length}
            onClick={() => show(g.name, g.rows)}
          >
            <em>0{i + 1}</em>
            <span>
              {g.name}
              <span className="ks-track">
                <i style={{ width: (100 * g.qty) / Math.max(1,...top.map(x=>x.qty)) + "%" }} />
              </span>
            </span>
            <b>{g.qty}</b>
          </button>
        ))}
        {!top.length && <p>No net units sold for this selection.</p>}
      </article>
    </div>
  );
}
