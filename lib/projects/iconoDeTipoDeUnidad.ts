import {
  Armchair,
  ArrowUpDown,
  Box,
  Briefcase,
  Car,
  DoorOpen,
  Footprints,
  House,
  Sun,
  Trees,
  Users,
  Waves,
  type LucideIcon,
} from "lucide-react"
import { normalizeUnitType, type StructureUnitType } from "@/lib/projects/unitTypes"

/** Un ícono por tipo de local, para reconocerlos de un vistazo (por ejemplo en el mapa del edificio). */
const ICONOS: Record<StructureUnitType, LucideIcon> = {
  Departamento: House,
  Oficina: Briefcase,
  Estacionamiento: Car,
  SUM: Users,
  Lobby: DoorOpen,
  Piscina: Waves,
  Patio: Trees,
  Terraza: Sun,
  Ascensor: ArrowUpDown,
  Palier: Footprints,
  Porche: Armchair,
  Otro: Box,
}

export function iconoDeTipoDeUnidad(type: string | null | undefined): LucideIcon {
  const normalizado = normalizeUnitType(type)
  return normalizado ? ICONOS[normalizado] : Box
}
