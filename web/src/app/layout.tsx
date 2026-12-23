import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";
import { AppFrame } from "@/components/layout/app-frame";

export const metadata: Metadata = {
  title: {
    default: "AutoPOS — Back-Office Bengkel Mobil",
    template: "%s · AutoPOS",
  },
  description: "Aplikasi kasir dan back-office bengkel mobil AutoPOS.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning>
      <body>
        <Providers>
          <AppFrame>{children}</AppFrame>
        </Providers>
      </body>
    </html>
  );
}
