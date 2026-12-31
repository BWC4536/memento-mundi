import { useEffect, useState } from "react";
import type { CompositionSync } from "@/lib/composition-sync";

/**
 * Cuando la nube no responde: dice que lo pendiente está a salvo, solo si de verdad hay copia en el dispositivo.
 * Con `id` mira solo ese álbum.
 */
export default function PendingCopyNote({ sync, id }: { sync: CompositionSync; id?: string }) {
  const [safe, setSafe] = useState(false);
  useEffect(() => {
    let ignore = false;
    sync.pendingIds().then((ids) => !ignore && setSafe(id ? ids.includes(id) : ids.length > 0));
    return () => {
      ignore = true;
    };
  }, [id, sync]);
  return safe ? <p className="max-w-sm text-base font-bold leading-snug">Lo que tenías pendiente está a salvo en este dispositivo. Lo verás en cuanto vuelva la conexión.</p> : null;
}
