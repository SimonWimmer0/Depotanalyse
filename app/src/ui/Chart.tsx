import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { PieChart, BarChart, TreemapChart } from "echarts/charts";
import { TooltipComponent, GridComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import { formatEur, formatPct } from "../core/format";

echarts.use([PieChart, BarChart, TreemapChart, TooltipComponent, GridComponent, SVGRenderer]);

/** Ruhige, gut unterscheidbare Palette (hell/dunkel lesbar) */
export const PALETTE = ["#2f5d8a", "#c98a3e", "#4f9a8f", "#8a6fb5", "#b8545f", "#6f8fb3", "#9a9a4f", "#5c7a5c", "#a7795a", "#7a8597"];

export function Donut({ data, total, label }: { data: [string, number][]; total: number; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const chart = echarts.init(el, undefined, { renderer: "svg" });
    // Farben erst nach dem Umschalten des Farbschemas lesen (das passiert im Effekt der App)
    const raf = requestAnimationFrame(() => draw());
    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(el);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); chart.dispose(); };
    function draw() {
    const css = getComputedStyle(document.documentElement);
    chart.setOption({
      color: PALETTE,
      tooltip: {
        trigger: "item",
        formatter: (p: any) => `${p.name}<br><b>${formatPct(p.value)}</b> · ${formatEur(p.value * total, 0)}`
      },
      series: [{
        type: "pie",
        radius: ["58%", "82%"],
        avoidLabelOverlap: true,
        label: { show: true, position: "center", formatter: () => label, color: css.getPropertyValue("--text").trim(), fontSize: 13, fontWeight: 600 },
        labelLine: { show: false },
        itemStyle: { borderColor: css.getPropertyValue("--surface").trim(), borderWidth: 2 },
        emphasis: { scale: false, label: { show: true } },
        data: data.map(([name, value]) => ({ name, value }))
      }]
    });
    }
  }, [data, total, label]);
  return <div ref={ref} className="chart" role="img" aria-label={label} />;
}
