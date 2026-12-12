"use client";

import { useId } from "react";

interface SparklineProps {
  data: (number | null)[];
  width?: number;
  height?: number;
  color?: string;
}

export function Sparkline({
  data,
  width = 104,
  height = 28,
  color = "#2563eb",
}: SparklineProps) {
  const gradId = useId();

  if (!data || data.length === 0) {
    return (
      <div
        style={{ width, height }}
        className="flex items-center justify-center text-[11px] text-slate-400"
      >
        —
      </div>
    );
  }

  const values = data.length === 1 ? [data[0], data[0]] : data;
  const known = values.filter((v): v is number => v !== null);
  if (!known.length) return <span className="text-slate-400">—</span>;
  const min = Math.min(...known);
  const max = Math.max(...known);
  const range = max - min || 1;
  const pad = 2;
  const linePath = values.map((v, idx) => {
    if (v === null) return "";
    const x = (idx / (values.length - 1)) * (width - pad * 2) + pad;
    const y = height - pad - ((v - min) / range) * (height - pad * 2);
    const command = idx > 0 && values[idx - 1] !== null ? "L" : "M";
    return `${command} ${x.toFixed(1)} ${y.toFixed(1)} l 0.01 0`;
  }).join(" ");

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="overflow-visible shrink-0"
      aria-label="Biểu đồ xu hướng 28 ngày"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.22} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path
        d={linePath}
        fill="none"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
