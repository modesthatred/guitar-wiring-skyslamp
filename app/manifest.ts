import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Схема проводки гитары',
    short_name: 'Проводка',
    description: 'Интерактивный редактор и симулятор проводки электрогитары',
    start_url: '/',
    display: 'standalone',
    background_color: '#0c1222',
    theme_color: '#f59e0b',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    ],
  };
}
