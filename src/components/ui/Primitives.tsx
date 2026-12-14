import React from 'react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { AlertTriangle, CheckCircle2, Info, RefreshCw, X } from 'lucide-react';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'outline' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...props
}) => {
  const variantClasses: Record<string, string> = {
    primary: 'bg-[#0D9488] hover:bg-[#0F766E] text-white shadow-xs',
    secondary: 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-xs',
    danger: 'bg-[#DC2626] hover:bg-red-700 text-white shadow-xs',
    outline: 'bg-white dark:bg-[#0d253d] border border-slate-200 dark:border-slate-700 text-[#071B33] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/70',
    ghost: 'bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200',
  };
  const sizeClasses: Record<string, string> = {
    sm: 'px-3 py-1.5 text-xs rounded-xl',
    md: 'px-4 py-2 text-xs sm:text-sm rounded-xl',
    lg: 'px-5 py-3 text-sm rounded-2xl',
  };

  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-2 font-bold transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#0D9488]',
        variantClasses[variant],
        sizeClasses[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
};

export const Card: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className, children, ...props }) => (
  <div
    className={cn(
      'bg-white dark:bg-[#071B33] rounded-2xl border border-slate-200/90 dark:border-slate-700/80 shadow-card transition-colors',
      className
    )}
    {...props}
  >
    {children}
  </div>
);

export const CardHeader: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className, children, ...props }) => (
  <div className={cn('px-5 py-4 border-b border-slate-100 dark:border-slate-700/70', className)} {...props}>
    {children}
  </div>
);

export const CardTitle: React.FC<React.HTMLAttributes<HTMLHeadingElement>> = ({ className, children, ...props }) => (
  <h3 className={cn('text-sm sm:text-base font-bold text-[#071B33] dark:text-white tracking-tight', className)} {...props}>
    {children}
  </h3>
);

export const CardContent: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className, children, ...props }) => (
  <div className={cn('p-5', className)} {...props}>
    {children}
  </div>
);

export const Badge: React.FC<{
  children: React.ReactNode;
  tone?: 'teal' | 'blue' | 'emerald' | 'amber' | 'red' | 'slate' | 'cyan';
  className?: string;
}> = ({ children, tone = 'slate', className }) => {
  const tones: Record<string, string> = {
    teal: 'bg-[#CCFBF1] text-teal-900 dark:bg-teal-900/40 dark:text-teal-200',
    blue: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200',
    emerald: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
    amber: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
    red: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200',
    cyan: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-200',
    slate: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  };
  return (
    <span className={cn('inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold', tones[tone], className)}>
      {children}
    </span>
  );
};

export const Tooltip: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <span className="relative group inline-flex items-center">
    {children}
    <span
      role="tooltip"
      className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2.5 py-1 rounded-lg bg-[#020617] text-white text-[11px] font-medium whitespace-nowrap shadow-lg z-50 border border-slate-700"
    >
      {label}
    </span>
  </span>
);

export const StatusBanner: React.FC<{
  tone?: 'info' | 'success' | 'warning' | 'critical';
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ tone = 'info', title, description, action }) => {
  const styles = {
    info: 'bg-blue-50/90 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800/60 text-blue-950 dark:text-blue-100',
    success: 'bg-emerald-50/90 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-950 dark:text-emerald-100',
    warning: 'bg-amber-50/90 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60 text-amber-950 dark:text-amber-100',
    critical: 'bg-rose-50/90 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60 text-rose-950 dark:text-rose-100',
  };
  const icons = {
    info: <Info className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />,
    success: <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />,
    warning: <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />,
    critical: <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />,
  };

  return (
    <div className={cn('p-3.5 rounded-2xl border flex items-start justify-between gap-3 text-xs', styles[tone])}>
      <div className="flex items-start gap-2.5 min-w-0">
        {icons[tone]}
        <div className="min-w-0">
          <div className="font-bold">{title}</div>
          <p className="opacity-85 mt-0.5 leading-relaxed">{description}</p>
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
};

export const ErrorState: React.FC<{
  title?: string;
  message: string;
  onRetry?: () => void;
}> = ({ title = 'Unable to load section', message, onRetry }) => (
  <div className="rounded-2xl border border-rose-200 dark:border-rose-800/60 bg-rose-50/70 dark:bg-rose-950/20 p-6 text-center space-y-3">
    <AlertTriangle className="w-7 h-7 text-[#DC2626] mx-auto" />
    <div className="text-sm font-bold text-[#071B33] dark:text-white">{title}</div>
    <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto">{message}</p>
    {onRetry && (
      <Button variant="outline" size="sm" onClick={onRetry}>
        <RefreshCw className="w-3.5 h-3.5" />
        <span>Retry</span>
      </Button>
    )}
  </div>
);

export const Dialog: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}> = ({ open, onClose, title, subtitle, children, maxWidth = 'max-w-xl' }) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className={cn('w-full bg-white dark:bg-[#071B33] rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden', maxWidth)}>
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-700 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#071B33] dark:text-white">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 max-h-[80vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};

export interface DataColumn<T> {
  key: string;
  header: string;
  render: (row: T) => React.ReactNode;
  className?: string;
}

export function DataTable<T extends { id?: string | number }>({
  columns,
  rows,
  emptyText = 'No records found.',
}: {
  columns: DataColumn<T>[];
  rows: T[];
  emptyText?: string;
}) {
  if (rows.length === 0) {
    return (
      <div className="p-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 dark:border-slate-700 rounded-2xl">
        {emptyText}
      </div>
    );
  }
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700/80">
      <table className="w-full text-left border-collapse text-xs">
        <thead className="bg-slate-50 dark:bg-[#020617]/70 text-slate-500 dark:text-slate-300 uppercase tracking-wider text-[10px]">
          <tr>
            {columns.map((col) => (
              <th key={col.key} className={cn('px-4 py-3 font-bold', col.className)}>
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-[#071B33]">
          {rows.map((row, idx) => (
            <tr key={String(row.id ?? idx)} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
              {columns.map((col) => (
                <td key={col.key} className={cn('px-4 py-3 align-middle text-slate-700 dark:text-slate-200', col.className)}>
                  {col.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
