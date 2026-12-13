import React from 'react';
import { ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { TiltCard3D } from './TiltCard3D';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  trend?: {
    value: string;
    isPositive: boolean;
  };
  icon: React.ReactNode;
  iconBgColor?: string;
  badge?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  trend,
  icon,
  iconBgColor = 'bg-teal-50 text-[#0D9488]',
  badge,
}) => {
  return (
    <TiltCard3D maxTilt={3.5} scale={1.008} className="rounded-2xl h-full">
      <div className="h-full bg-white dark:bg-[#0d253d] p-4 sm:p-5 rounded-2xl border border-slate-200/90 dark:border-slate-700/80 shadow-card hover:shadow-elevated transition-all duration-200 flex flex-col justify-between gap-3">
        <div className="flex items-start justify-between gap-3 min-w-0">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
                {title}
              </span>
              {badge && (
                <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-teal-50 text-[#0D9488] border border-teal-200 shrink-0">
                  {badge}
                </span>
              )}
            </div>
            <div
              className="text-xl sm:text-2xl font-extrabold text-[#071A2B] dark:text-white mt-1.5 tracking-tight tabular-nums truncate"
              title={String(value)}
            >
              {value}
            </div>
          </div>

          <div className={`p-2.5 sm:p-3 rounded-xl border border-slate-100 dark:border-slate-700/60 shrink-0 ${iconBgColor}`}>
            {icon}
          </div>
        </div>

        {(subtitle || trend) && (
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-2.5 border-t border-slate-100 dark:border-slate-700/70 min-w-0">
            {subtitle && <span className="truncate">{subtitle}</span>}
            {trend && (
              <span
                className={`inline-flex items-center font-bold shrink-0 ${
                  trend.isPositive ? 'text-[#10B981]' : 'text-[#DC2626]'
                }`}
              >
                {trend.isPositive ? (
                  <ArrowUpRight className="w-3.5 h-3.5 mr-0.5" />
                ) : (
                  <ArrowDownRight className="w-3.5 h-3.5 mr-0.5" />
                )}
                {trend.value}
              </span>
            )}
          </div>
        )}
      </div>
    </TiltCard3D>
  );
};
