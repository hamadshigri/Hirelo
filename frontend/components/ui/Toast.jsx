"use client";

import { useState, useEffect, createContext, useContext } from "react";
import { X } from "lucide-react";
import { clsx } from "clsx";

const ToastContext = createContext();

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);

  const addToast = (type, message) => {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  };

  return (
    <ToastContext.Provider value={{ addToast }}>
      {children}
      <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-2">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={clsx(
              "flex items-center gap-3 w-full max-w-sm px-4 py-3 rounded-lg shadow-lg border animate-slide-in",
              {
                "bg-emerald-50 border-emerald-200 text-emerald-800": toast.type === "success",
                "bg-red-50 border-red-200 text-red-800": toast.type === "error",
                "bg-blue-50 border-blue-200 text-blue-800": toast.type === "info",
                "bg-amber-50 border-amber-200 text-amber-800": toast.type === "warning",
              }
            )}
          >
            <span className="flex-1 text-sm">{toast.message}</span>
            <button
              onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
              className="p-1 hover:bg-black/10 rounded transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
};