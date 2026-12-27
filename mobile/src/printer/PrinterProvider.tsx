import React, { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { printerController, type PrinterController, type PrinterState } from "../lib/printer";

interface PrinterContextValue {
  state: PrinterState;
  controller: PrinterController;
}

const PrinterContext = createContext<PrinterContextValue | null>(null);

export function PrinterProvider({ children }: { children: React.ReactNode }) {
  const state = useSyncExternalStore(printerController.subscribe, printerController.getSnapshot, printerController.getSnapshot);

  useEffect(() => {
    void printerController.init();
  }, []);

  const value = useMemo<PrinterContextValue>(
    () => ({ state, controller: printerController }),
    [state],
  );

  return <PrinterContext.Provider value={value}>{children}</PrinterContext.Provider>;
}

export function usePrinter(): PrinterContextValue {
  const ctx = useContext(PrinterContext);
  if (!ctx) throw new Error("usePrinter harus dipakai di dalam PrinterProvider");
  return ctx;
}
