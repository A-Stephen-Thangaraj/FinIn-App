import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { ArrowUpRight, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import ReactECharts from 'echarts-for-react';
import { Tip } from '../common/ui';
import { fmtBy, pct, money, num, date } from '../../services/format';

export type KpiT = {
  id: string;
  label: string;
  value: number | null;
  format: string;
  change: number | null;
  change_type?: string;
  comparison: string;
  spark: number[];
  link: string;
  definition: string;
};

function CountUp({ value, format }: { value: number | null; format: string }) {
  const reduce = useReducedMotion();
  const [v, setV] = useState(reduce || value == null ? value : 0);
  useEffect(() => {
    if (reduce || value == null) return setV(value);
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / 700);
      setV(value * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, reduce]);
  return <>{fmtBy(format, v)}</>;
}

export function Kpi({ k, asOf, i = 0 }: { k: KpiT; asOf: string; i?: number }) {
  const change =
    k.change == null
      ? null
      : k.change_type === 'pct'
        ? pct(k.change)
        : k.format === 'currency'
          ? money(k.change)
          : num(k.change);

  const isPos = k.change != null && k.change > 0;
  const isNeg = k.change != null && k.change < 0;
  const badgeCls = isPos
    ? 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20'
    : isNeg
      ? 'bg-red-500/10 text-red-700 border-red-500/20'
      : 'bg-[#2A2D34]/5 text-[#525660] border-[#2A2D34]/10';

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: i * 0.04, duration: 0.3 }}
      className="card group relative flex flex-col justify-between overflow-hidden border-[#2A2D34]/12 bg-white/95 p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#2A2D34]/35 hover:shadow-lg"
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#2A2D34]/70 via-[#2A2D34]/30 to-transparent opacity-70 transition-opacity group-hover:opacity-100" />
      <div className="flex items-start justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[12.5px] font-medium text-[#525660]">
          {k.label}
          <Tip text={k.definition} />
        </span>
        <Link
          to={k.link}
          aria-label={`Drill into ${k.label}`}
          className="flex h-6 w-6 items-center justify-center rounded-md border border-transparent text-[#6E737E] transition-colors group-hover:border-[#2A2D34]/15 group-hover:bg-[#ECEBE6] group-hover:text-[#2A2D34]"
        >
          <ArrowUpRight size={14} />
        </Link>
      </div>

      <div className="num mt-3 text-[30px] font-semibold leading-none tracking-tight text-[#2A2D34]">
        <CountUp value={k.value} format={k.format} />
      </div>

      <div className="mt-4 flex items-end justify-between gap-2">
        <div className="flex flex-col gap-1">
          {change != null ? (
            <span className={`inline-flex w-fit items-center gap-1 rounded-full border px-2 py-0.5 text-[11.5px] font-medium num ${badgeCls}`}>
              {isPos ? <TrendingUp size={11} /> : isNeg ? <TrendingDown size={11} /> : <Minus size={11} />}
              {change}
            </span>
          ) : (
            <span className="text-[11.5px] text-[#6E737E]">—</span>
          )}
          <span className="text-[11.5px] text-[#6E737E]">{k.comparison}</span>
        </div>

        {k.spark.length > 1 && (
          <ReactECharts
            style={{ height: 32, width: 84 }}
            option={{
              grid: { left: 2, right: 2, top: 4, bottom: 2 },
              xAxis: { type: 'category', show: false },
              yAxis: { type: 'value', show: false, scale: true },
              series: [
                {
                  type: 'line',
                  data: k.spark,
                  smooth: true,
                  symbol: 'none',
                  lineStyle: { color: '#2A2D34', width: 1.75 },
                  areaStyle: {
                    color: {
                      type: 'linear',
                      x: 0,
                      y: 0,
                      x2: 0,
                      y2: 1,
                      colorStops: [
                        { offset: 0, color: 'rgba(42, 45, 52, 0.14)' },
                        { offset: 1, color: 'rgba(42, 45, 52, 0.0)' },
                      ],
                    },
                  },
                },
              ],
              animation: false,
            }}
          />
        )}
      </div>

      <div className="mt-3 border-t border-[#2A2D34]/8 pt-2 text-[11px] text-[#6E737E]">
        Data as of {date(asOf)}
      </div>
    </motion.div>
  );
}
