/** El aviso cuando se muestra lo guardado porque no se pudo actualizar. */
export function avisoDeCopia(error: { status: number } | null | undefined): string {
  return error?.status === 0
    ? "Sin conexión. Estás viendo lo último que se guardó en este dispositivo."
    : "No pudimos actualizar los datos. Estás viendo lo último guardado."
}
