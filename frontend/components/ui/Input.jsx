"use client";

import { forwardRef } from "react";
import { clsx } from "clsx";

export const Input = forwardRef(({ className, type = "text", ...props }, ref) => {
  return (
    <input
      ref={ref}
      type={type}
      className={clsx(
        "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-900 placeholder:text-slate-400",
        "focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500",
        "disabled:cursor-not-allowed disabled:opacity-50 disabled:bg-slate-50",
        "transition-colors duration-150",
        className
      )}
      {...props}
    />
  );
});

Input.displayName = "Input";
