import React, { useId, useState } from 'react';

interface IconTooltipProps {
  description: string;
  label: string;
  position?: 'top' | 'bottom';
  align?: 'left' | 'center' | 'right';
  children: React.ReactNode;
  className?: string;
}

export const IconTooltip: React.FC<IconTooltipProps> = ({
  description,
  label,
  position = 'top',
  align = 'center',
  children,
  className = '',
}) => {
  const [visible, setVisible] = useState(false);
  const tooltipId = useId();

  const horizontalClass =
    align === 'right'
      ? 'right-0'
      : align === 'left'
        ? 'left-0'
        : 'left-1/2 -translate-x-1/2';

  return (
    <span
      className={`relative inline-flex items-center justify-center ${className}`}
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
    >
      <button
        type="button"
        aria-label={label}
        aria-describedby={visible ? tooltipId : undefined}
        onFocus={() => setVisible(true)}
        onBlur={() => setVisible(false)}
        className="w-7 h-7 rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-[#1BE32C] hover:bg-lime-50 hover:text-[#15803D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16A34A] inline-flex items-center justify-center transition-colors cursor-help shrink-0"
      >
        {children}
      </button>

      {visible && (
        <span
          id={tooltipId}
          role="tooltip"
          className={`pointer-events-none absolute z-50 w-56 rounded-lg bg-slate-900 text-white text-[11px] leading-snug px-3 py-2 shadow-lg border border-[#1BE32C]/60 whitespace-normal text-left ${
            position === 'bottom' ? 'top-full mt-2' : 'bottom-full mb-2'
          } ${horizontalClass}`}
        >
          {description}
        </span>
      )}
    </span>
  );
};
