import React from 'react';

export default function ScenarioSlider({
  label,
  value,
  min = 0,
  max = 50000,
  step = 500,
  formattedValue,
  onChange,
  hint,
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-[#172B25] dark:text-slate-200">{label}</span>
        <span className="font-bold text-[#167D5A] dark:text-emerald-400">{formattedValue}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#167D5A] cursor-pointer"
      />
      {hint && <p className="text-[11px] text-[#64748B]">{hint}</p>}
    </div>
  );
}
