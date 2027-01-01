import { useCallback, useEffect, useRef } from "react";
import { useSettings, useUpdateSettings } from "../api/queries";
import { paperSizeSetting, parsePaperSize, type PaperSize } from "../lib/receipt";
import { usePrinter } from "./PrinterProvider";

export const PAPER_SYNC_HELPER_TEXT =
  "Perubahan ukuran kertas tersinkronisasi otomatis antara web dan aplikasi mobile untuk seluruh perangkat bengkel.";

interface PaperSizeCallbacks {
  onSaved?: (size: PaperSize) => void;
  onError?: (message: string) => void;
}

export function useWorkshopPaperSize(callbacks?: PaperSizeCallbacks) {
  const settingsQuery = useSettings();
  const mutation = useUpdateSettings();
  const { state, controller } = usePrinter();
  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;
  const inFlightRef = useRef(false);

  const serverSetting = settingsQuery.data?.receipt_paper_size;
  const paperSize = serverSetting ? parsePaperSize(serverSetting) : state.paperSize;

  useEffect(() => {
    if (!serverSetting) return;
    const nextSize = parsePaperSize(serverSetting);
    let cancelled = false;
    void controller
      .init()
      .then(() => {
        if (cancelled) return;
        if (controller.getSnapshot().paperSize !== nextSize) {
          return controller.setPaperSize(nextSize);
        }
        return undefined;
      })
      .catch(() => {
        // biarkan nilai lokal dipakai bila inisialisasi printer gagal
      });
    return () => {
      cancelled = true;
    };
  }, [serverSetting, controller, state.paperSize]);

  const changePaperSize = useCallback(
    (size: PaperSize) => {
      if (inFlightRef.current || mutation.isPending) return;
      inFlightRef.current = true;
      const previous = controller.getSnapshot().paperSize;
      void controller.setPaperSize(size);
      mutation.mutate(
        { receipt_paper_size: paperSizeSetting(size) },
        {
          onSuccess: () => callbacksRef.current?.onSaved?.(size),
          onError: (error) => {
            void controller.setPaperSize(previous);
            callbacksRef.current?.onError?.(
              error instanceof Error ? error.message : "Gagal menyimpan ukuran kertas struk.",
            );
          },
          onSettled: () => {
            inFlightRef.current = false;
          },
        },
      );
    },
    [controller, mutation],
  );

  return {
    paperSize,
    changePaperSize,
    isLoading: settingsQuery.isLoading,
    isSaving: mutation.isPending,
  };
}
