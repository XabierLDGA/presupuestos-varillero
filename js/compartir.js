// Enviar un fichero con el menú de compartir del iPhone (WhatsApp, Mail…).
//
// Particularidades de iOS:
//  - Hay que llamar a navigator.share() dentro del gesto del usuario: nada de
//    `await` entre el toque y la llamada. Por eso el PDF se genera síncrono.
//  - Se comparte SOLO el fichero, sin `text` ni `title`: si se añade texto,
//    WhatsApp a veces manda el texto y descarta el PDF.

export function puedeCompartirFicheros(fichero) {
  return Boolean(navigator.canShare?.({ files: [fichero] }));
}

/** @returns {Promise<'compartido'|'cancelado'|'descargado'>} */
export async function compartirFichero(fichero) {
  if (puedeCompartirFicheros(fichero)) {
    try {
      await navigator.share({ files: [fichero] });
      return 'compartido';
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelado';
      throw err;
    }
  }
  descargar(fichero);
  return 'descargado';
}

/** Alternativa para navegadores sin Web Share con ficheros (p. ej. el ordenador). */
export function descargar(fichero) {
  const url = URL.createObjectURL(fichero);
  const a = Object.assign(document.createElement('a'), { href: url, download: fichero.name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
