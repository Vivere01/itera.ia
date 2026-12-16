"use client";

import { Suspense, useEffect, useRef } from "react";
import Script from "next/script";
import { usePathname, useSearchParams } from "next/navigation";
import { META_PIXEL_ID, trackPurchase } from "@/lib/meta-pixel";

/**
 * Pixel global: carrega o fbevents.js, dispara PageView no load e a
 * cada troca de rota (SPA). O PageView inicial vai junto no snippet
 * (como no código padrão da Meta); o efeito abaixo ignora a 1ª rota.
 */
function PageViewTrackerInner() {
  const pathname = usePathname();
  const primeiro = useRef(true);

  useEffect(() => {
    if (primeiro.current) {
      primeiro.current = false;
      return;
    }
    try {
      const w = window as unknown as { fbq?: (...args: unknown[]) => void };
      w.fbq?.("track", "PageView");
    } catch {
      // sem Pixel — segue
    }
  }, [pathname]);

  return null;
}

export function MetaPixel() {
  return (
    <>
      <Script id="meta-pixel" strategy="afterInteractive">
        {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${META_PIXEL_ID}');fbq('track','PageView');`}
      </Script>
      <noscript>
        <img
          height={1}
          width={1}
          style={{ display: "none" }}
          src={`https://www.facebook.com/tr?id=${META_PIXEL_ID}&ev=PageView&noscript=1`}
          alt=""
        />
      </noscript>
      <Suspense fallback={null}>
        <PageViewTrackerInner />
      </Suspense>
    </>
  );
}

/**
 * Purchase pós-checkout: ao voltar do Stripe para /app?session_id=…,
 * valida a sessão no servidor (/api/stripe/verify) e só então dispara
 * o evento Purchase — uma única vez por sessão (sessionStorage + URL
 * limpa). Pix/boleto podem demorar a compensar: tenta por ~2 minutos
 * enquanto a pessoa estiver na tela.
 */
function PurchaseTrackerInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    const sessionId = searchParams.get("session_id");
    if (!sessionId || !pathname.startsWith("/app")) return;

    const chave = `meta-purchase-${sessionId}`;
    const limparUrl = () =>
      window.history.replaceState({}, "", window.location.pathname);

    try {
      if (window.sessionStorage.getItem(chave)) {
        limparUrl();
        return;
      }
    } catch {
      // sessionStorage indisponível — segue com o polling
    }

    let cancelado = false;
    let timer: number | undefined;
    let tentativas = 0;

    const verificar = async () => {
      tentativas++;
      try {
        const res = await fetch(
          `/api/stripe/verify?session_id=${encodeURIComponent(sessionId)}`
        );
        const json = (await res.json().catch(() => ({}))) as {
          paga?: boolean;
          valor?: number;
          moeda?: string;
        };
        if (cancelado) return;
        if (res.ok && json.paga) {
          trackPurchase(
            typeof json.valor === "number" ? json.valor : 39.9,
            json.moeda ?? "BRL",
            `purchase-${sessionId}`
          );
          try {
            window.sessionStorage.setItem(chave, "1");
          } catch {}
          limparUrl();
          return;
        }
      } catch {
        // rede — tenta de novo abaixo
      }
      if (!cancelado && tentativas < 12) {
        timer = window.setTimeout(verificar, 10_000);
      }
    };

    void verificar();
    return () => {
      cancelado = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [pathname, searchParams]);

  return null;
}

export function PurchaseTracker() {
  return (
    <Suspense fallback={null}>
      <PurchaseTrackerInner />
    </Suspense>
  );
}
