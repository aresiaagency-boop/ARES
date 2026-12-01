import type { Metadata, Viewport } from 'next';
import './globals.css';
import Liquido from '@/components/Liquido';

export const metadata: Metadata = {
  title: { default: 'A.R.E.S. · Consola', template: '%s · A.R.E.S.' },
  description: 'Consola de agentes de A.R.E.S.: ARES, HERMES, CRM, Presupuestos, Facturas y Estudio Viral.',
  robots: { index: false, follow: false },
  icons: { icon: [{ url: '/favicon.ico', sizes: '48x48' }, { url: '/icon-192.png', type: 'image/png', sizes: '192x192' }], apple: '/apple-touch-icon.png' },
};

export const viewport: Viewport = { themeColor: '#020805', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Syne:wght@600;700;800&family=Onest:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet" />
      </head>
      <body>
        <div className="fondo" aria-hidden="true" />
        <Liquido />
        {children}
      </body>
    </html>
  );
}
