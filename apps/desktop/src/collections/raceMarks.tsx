/**
 * Los dibujos de las barras diagonales: la bandera del emblema y la marca de Steam. Son trazos propios, en la tinta de
 * quien los pone. La marca de Steam es un dibujo simplificado, no el archivo oficial.
 */
/** La bandera a cuadros del emblema, inclinada como las barras. */
export function RaceFlag() {
  return <svg viewBox="0 0 60 24" aria-hidden="true" fill="currentColor">
    <path d="M8 0h12l-3 8H5zM32 0h12l-3 8H29zM17 8h12l-3 8H14zM41 8h12l-3 8H38zM2 16h12l-3 8H0zM26 16h12l-3 8H23z" />
  </svg>;
}

export function SteamMark({ label }: { label: string }) {
  return <svg viewBox="0 0 24 24" role="img" aria-label={label} fill="none" stroke="currentColor">
    <title>{label}</title>
    <circle cx="12" cy="12" r="11" strokeWidth="1.6" />
    <circle cx="15.5" cy="9" r="3.6" strokeWidth="1.6" />
    <circle cx="15.5" cy="9" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="8.6" cy="16" r="2.7" strokeWidth="1.6" />
    <path d="m1.8 13.2 5.8 2.4M10.2 13.9l2.6-2.5" strokeWidth="2.4" />
  </svg>;
}
