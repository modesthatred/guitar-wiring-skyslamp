'use client';

import dynamic from 'next/dynamic';
import { Guitar } from 'lucide-react';

const GuitarWiringApp = dynamic(() => import('@/components/guitar-wiring-app'), {
  ssr: false,
  loading: () => (
    <div className="h-screen flex items-center justify-center bg-[#0c1222] text-gray-400">
      <Guitar size={32} className="animate-pulse" />
    </div>
  ),
});

export function GuitarWiringWrapper() {
  return <GuitarWiringApp />;
}
