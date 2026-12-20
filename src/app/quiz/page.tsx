import type { Metadata } from "next";
import { Suspense } from "react";
import QuizFlow from "@/components/quiz/QuizFlow";

/**
 * /quiz — página isolada de campanha (Meta Ads).
 * Não aparece na LP nem no menu do app; só quem clica no criativo chega
 * aqui. noindex à parte, sem sitemap e sem links internos.
 */
export const metadata: Metadata = {
  title: "Diagnóstico gratuito: por que você erra? — ITERA.IA",
  description:
    "Responda 6 perguntas e descubra a causa natural dos seus erros em concursos: atenção, conhecimento, interpretação ou tempo.",
  robots: { index: false, follow: false },
};

export default function QuizPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 pb-14 pt-10">
          <p className="text-center text-sm text-gray-500">
            Carregando seu diagnóstico…
          </p>
        </main>
      }
    >
      <QuizFlow />
    </Suspense>
  );
}
