import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Check } from "lucide-react";

/** «Añadir al kit», que confirma un momento sin cambiar de tamaño. El aviso hablado lo da la página. */
export default function AddButton({ name, onAdd }: { name: string; onAdd: (event: MouseEvent<HTMLButtonElement>) => void }) {
  const [added, setAdded] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <button
      type="button"
      className="store-button store-add"
      data-added={added || undefined}
      aria-label={`Añadir ${name} al kit`}
      onClick={(event) => {
        onAdd(event);
        setAdded(true);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setAdded(false), 1500);
      }}
    >
      <span>Añadir al kit</span>
      <span aria-hidden><Check size={20} strokeWidth={3} />Añadido</span>
    </button>
  );
}
