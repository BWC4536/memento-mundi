import { useReducedMotion } from "framer-motion";
import { useAppPreferences } from "@/lib/app-preferences";

/** «Menos movimiento», lo pida el sistema o el ajuste del perfil. */
export function useCalm() {
  const system = useReducedMotion();
  const { reduceMotion } = useAppPreferences();
  return !!system || reduceMotion;
}
