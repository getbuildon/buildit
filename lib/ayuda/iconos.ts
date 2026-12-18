import {
  BadgeCheck,
  Building,
  Camera,
  CircleHelp,
  ClipboardList,
  CreditCard,
  Flag,
  HardHat,
  House,
  Settings,
  User,
  Users,
  type LucideIcon,
} from "lucide-react"

/** Íconos para los temas de la ayuda. En la base se guarda el nombre (help_categories.icon). */
export const ICONOS_DE_TEMA: { nombre: string; etiqueta: string; icono: LucideIcon }[] = [
  { nombre: "flag", etiqueta: "Bandera (primeros pasos)", icono: Flag },
  { nombre: "hard-hat", etiqueta: "Casco (obra)", icono: HardHat },
  { nombre: "badge-check", etiqueta: "Sello (certificar)", icono: BadgeCheck },
  { nombre: "clipboard-list", etiqueta: "Planilla (tareas)", icono: ClipboardList },
  { nombre: "camera", etiqueta: "Cámara (fotos)", icono: Camera },
  { nombre: "users", etiqueta: "Personas (equipo)", icono: Users },
  { nombre: "building", etiqueta: "Edificio (clientes)", icono: Building },
  { nombre: "house", etiqueta: "Casa (unidad)", icono: House },
  { nombre: "user", etiqueta: "Persona (cuenta)", icono: User },
  { nombre: "credit-card", etiqueta: "Tarjeta (plan y pagos)", icono: CreditCard },
  { nombre: "settings", etiqueta: "Engranaje (configuración)", icono: Settings },
]

export function iconoDeTema(nombre: string | null | undefined): LucideIcon {
  return ICONOS_DE_TEMA.find((i) => i.nombre === nombre)?.icono ?? CircleHelp
}
