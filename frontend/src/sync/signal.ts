/** Aviso mínimo de "algo mudou localmente", para o sincronismo automático reagir. */
const listeners = new Set<() => void>();

export function onLocalChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function emitLocalChange(): void {
  listeners.forEach((l) => l());
}
