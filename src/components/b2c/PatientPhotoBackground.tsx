import Image from "next/image";

/**
 * Foto de fundo da jornada do paciente.
 * Computador: sala ampla. Celular: recorte mais próximo.
 */
export function PatientPhotoBackground() {
  return (
    <div className="pointer-events-none fixed inset-0 z-0" aria-hidden>
      <Image
        src="/paciente-fundo-desktop.jpg"
        alt=""
        fill
        priority
        unoptimized
        sizes="100vw"
        className="hidden object-cover object-[72%_center] md:block"
      />
      <Image
        src="/paciente-fundo-mobile.jpg"
        alt=""
        fill
        priority
        unoptimized
        sizes="100vw"
        className="object-cover object-[68%_center] md:hidden"
      />
      <div className="absolute inset-0 bg-[#0c1222]/42" />
    </div>
  );
}
