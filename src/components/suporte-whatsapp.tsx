"use client";

import { Suspense } from "react";
import { usePathname } from "next/navigation";

/**
 * Suporte via WhatsApp.
 * - Fora do app (LP/login/cadastro): botão flutuante no canto.
 * - Dentro do app (/app/*): item fixo na barra lateral, abaixo das
 *   outras opções — sem flutuante pulsando durante o simulado.
 * Número no formato internacional: 55 (Brasil) + DDD + número.
 */
const WHATSAPP_NUMERO = "552231900615"; // 55 + 22 + 3190-0615
const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMERO}?text=${encodeURIComponent(
  "Olá! Preciso de ajuda com o ITERA.IA."
)}`;

function IconeTelefone({ className = "" }: { className?: string }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  );
}

/** Item da barra lateral do app (abaixo das outras opções). */
export function SuporteWhatsAppItem() {
  return (
    <a
      href={WHATSAPP_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Suporte pelo WhatsApp"
      title="Suporte pelo WhatsApp"
      className="flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm text-gray-600 transition hover:bg-gray-100 hover:text-gray-900 lg:min-h-0"
    >
      <span className="flex w-4 justify-center text-[#1eb856]">
        <IconeTelefone />
      </span>
      <span>Suporte</span>
    </a>
  );
}

/** Botão flutuante — apenas fora do app (some dentro de /app/*). */
function SuporteWhatsAppFlutuanteInner() {
  const pathname = usePathname();
  if (pathname?.startsWith("/app") || pathname?.startsWith("/quiz") || pathname?.startsWith("/admin")) return null;

  return (
    <a
      href={WHATSAPP_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Suporte pelo WhatsApp"
      title="Suporte pelo WhatsApp"
      className="group fixed bottom-20 right-4 z-50 inline-flex items-center gap-2 rounded-full bg-[#25D366] px-4 py-3 text-sm font-semibold text-white shadow-[0_10px_30px_rgba(37,211,102,0.45)] transition hover:bg-[#1eb856] focus-visible:ring-2 focus-visible:ring-[#25D366] focus-visible:ring-offset-2 sm:bottom-6 sm:right-6"
    >
      <span className="relative flex" aria-hidden>
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white/40" />
        <IconeTelefone className="relative" />
      </span>
      <span className="hidden sm:inline">Suporte</span>
    </a>
  );
}

export function SuporteWhatsAppFlutuante() {
  return (
    <Suspense fallback={null}>
      <SuporteWhatsAppFlutuanteInner />
    </Suspense>
  );
}
