/**
 * Pendaran latar ultra-halus berbasis aturan 60-30-10 (tanpa blob neon menyolok),
 * memberi kesan ruang akademik yang tenang dan berfokus pada konten utama.
 */
export function AmbientBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      <div className="absolute inset-x-0 top-0 h-[340px] bg-gradient-to-b from-brand/[0.045] to-transparent dark:from-brand/[0.07]" />
    </div>
  );
}
