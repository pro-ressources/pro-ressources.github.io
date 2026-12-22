import { useEffect, useRef } from 'react';

interface AdSenseProps {
  /** Identifiant éditeur AdSense (ca-pub-xxx) */
  client: string;
  /** Identifiant du slot publicitaire */
  slot: string;
  /** Active ou désactive le composant */
  enabled?: boolean;
}

/**
 * Composant AdSense isolé et désactivable.
 * Ne rend rien si `enabled` est false.
 * Encapsulé pour ne pas polluer le reste de l'application.
 */
export default function AdSense({ client, slot, enabled = true }: AdSenseProps) {
  const insRef = useRef<HTMLModElement>(null);

  useEffect(() => {
    if (!enabled || !insRef.current) return;
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ((window as any).adsbygoogle = (window as any).adsbygoogle || []).push({});
    } catch {
      // AdSense non chargé — on ignore silencieusement
    }
  }, [enabled]);

  if (!enabled) return null;

  return (
    <ins
      ref={insRef}
      className="adsbygoogle"
      style={{ display: 'inline-block', width: '160px', height: '600px' }}
      data-ad-client={client}
      data-ad-slot={slot}
    />
  );
}
