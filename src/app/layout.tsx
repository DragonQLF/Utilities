// import { Outfit } from 'next/font/google';
import './globals.css';
import "flatpickr/dist/flatpickr.css";
import { SidebarProvider } from '@/context/SidebarContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { TrayNavigationListener } from '@/components/TrayNavigationListener';
import { PhonePairingHandler } from '@/components/PhonePairingHandler';
import { PWARegister } from '@/components/PWARegister';
import { Suspense } from 'react';
import type { Metadata, Viewport } from 'next';

/* const outfit = Outfit({
  subsets: ["latin"],
}); */

export const metadata: Metadata = {
  title: 'Windows Utility Dashboard',
  description: 'Remote access to your Windows PC utilities, system monitoring, and clipboard',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Utilities',
  },
};

export const viewport: Viewport = {
  themeColor: '#3b82f6',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`dark:bg-gray-900`}>
        <ThemeProvider>
          <SidebarProvider>
            <TrayNavigationListener />
            <PWARegister />
            <Suspense fallback={null}>
              <PhonePairingHandler />
            </Suspense>
            {children}
          </SidebarProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
