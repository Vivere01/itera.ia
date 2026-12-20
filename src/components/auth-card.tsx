"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import {
  trackCompleteRegistration,
  trackInitiateCheckout,
  trackMeta,
} from "@/lib/meta-pixel";

/**
 * Card de autenticação ITERA.IA — fiel ao mockup:
 * fundo claro, card branco com borda tracejada violeta, logo,
 * abas Entrar / Criar conta, olho na senha, botão preto.
 * (Sem login social por enquanto.)
 */
export function AuthCard({ abaInicial = "entrar" }: { abaInicial?: "entrar" | "criar" }) {
  const router = useRouter();
  const [aba, setAba] = useState<"entrar" | "criar">(abaInicial);

  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [verSenha, setVerSenha] = useState(false);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [naoConfirmado, setNaoConfirmado] = useState(false);
  const [confirmacaoEnviada, setConfirmacaoEnviada] = useState(false);
  const [reenviando, setReenviando] = useState(false);
  const [aviso, setAviso] = useState("");

  async function reenviar() {
    if (!email) {
      setErro("Digite seu e-mail acima primeiro.");
      return;
    }
    setReenviando(true);
    setAviso("");
    setErro("");
    try {
      const r = await fetch("/api/auth/reenviar-confirmacao", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (r.ok) {
        setAviso(
          `Se este e-mail ainda não foi confirmado, enviamos um novo link para ${email}.`
        );
      } else {
        setErro("Não consegui reenviar agora. Tente de novo.");
      }
    } catch {
      setErro("Falha de conexão. Tente de novo.");
    } finally {
      setReenviando(false);
    }
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setNaoConfirmado(false);
    setAviso("");

    if (aba === "criar" && senha !== confirmar) {
      setErro("As senhas não conferem.");
      return;
    }

    setCarregando(true);
    try {
      const rota = aba === "entrar" ? "/api/auth/login" : "/api/auth/register";
      const res = await fetch(rota, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, senha }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErro(json.erro ?? "Falha. Tente novamente.");
        if (json.naoConfirmado) setNaoConfirmado(true);
        setCarregando(false);
        return;
      }

      // Cadastro com confirmação de e-mail: não abre sessão nem checkout
      // até o link do e-mail ser confirmado.
      if (aba === "criar" && json.requerConfirmacao) {
        setConfirmacaoEnviada(true);
        setCarregando(false);
        return;
      }

      try {
        const emailQuiz = window.sessionStorage.getItem("quiz-email");
        if (emailQuiz && emailQuiz.toLowerCase() === email.trim().toLowerCase()) {
          window.sessionStorage.removeItem("quiz-email");
          trackMeta("Lead", { content_name: "Lead qualificado pelo quiz" });
        }
      } catch {
        // sessionStorage indisponível — sem reforço de atribuição
      }

      // Plataforma não tem plano grátis: quem cria conta vai direto para o
      // Checkout do Stripe e só depois cai na Home (/app).
      if (aba === "criar") {
        try {
          const emailQuiz = window.sessionStorage.getItem("quiz-email");
          if (emailQuiz && emailQuiz.toLowerCase() === email.trim().toLowerCase()) {
            window.sessionStorage.removeItem("quiz-email");
            trackMeta("Lead", { content_name: "Lead qualificado pelo quiz" });
          }
        } catch {
          // sessionStorage indisponível — sem reforço de atribuição
        }
        trackCompleteRegistration();
        try {
          const r = await fetch("/api/stripe/checkout", { method: "POST" });
          const j = await r.json();
          if (r.ok && j?.url) {
            trackInitiateCheckout();
            window.location.href = j.url; // sai da página (mantém "Abrindo...")
            return;
          }
        } catch {
          // sem checkout disponível → entra no app e assina pelo Perfil
        }
        router.push("/app");
        router.refresh();
        return;
      }

      router.push("/app");
      router.refresh();
    } catch {
      setErro("Falha de conexão. Tente novamente.");
      setCarregando(false);
    }
  }

  return (
    <main className="flex flex-1 items-center justify-center bg-[#f4f4f6] px-4 py-10">
      <div className="w-full max-w-[420px] animate-fade-up">
        {/* Card principal */}
        <div className="rounded-2xl border-2 border-dashed border-violet-400/60 bg-white p-8 shadow-[0_4px_24px_rgba(0,0,0,0.06)]">
          {/* Logo */}
          <div className="flex flex-col items-center text-center">
            <div className="flex items-center gap-2.5">
              <Image
                src="/logo-itera.png"
                alt="Itera.IA"
                width={40}
                height={40}
                className="rounded-xl"
                priority
              />
              <span className="text-2xl font-bold tracking-tight text-[#1e2530]">
                Itera.IA
              </span>
            </div>
            <p className="mt-3 max-w-[300px] text-[13px] leading-relaxed text-gray-500">
              Inteligência adaptativa em editais, bancas e simulados para o seu
              concurso alvo.
            </p>
          </div>

          {/* Abas */}
          <div className="mt-6 grid grid-cols-2 gap-1 rounded-xl bg-gray-100 p-1">
            {(["entrar", "criar"] as const).map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => {
                  setAba(a);
                  setErro("");
                  setNaoConfirmado(false);
                  setConfirmacaoEnviada(false);
                  setAviso("");
                }}
                className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                  aba === a
                    ? "bg-white text-gray-900 shadow-sm"
                    : "text-gray-500 hover:text-gray-700"
                }`}
              >
                {a === "entrar" ? "Entrar" : "Criar conta"}
              </button>
            ))}
          </div>

          {confirmacaoEnviada ? (
            <div className="mt-6 space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-violet-100 text-xl font-bold text-violet-700">
                ✓
              </div>
              <h2 className="text-lg font-semibold text-[#1e2530]">
                Quase lá — confirme seu e-mail
              </h2>
              <p className="text-sm leading-relaxed text-gray-600">
                Enviamos um link de confirmação para{" "}
                <strong className="text-gray-900">{email}</strong>. Abra sua
                caixa de entrada (vale olhar o spam também) e toque em{" "}
                <strong className="text-gray-900">
                  “Confirmar meu e-mail”
                </strong>{" "}
                para ativar a conta e assinar.
              </p>
              {aviso && (
                <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                  {aviso}
                </p>
              )}
              <button
                type="button"
                className="btn-ghost w-full"
                onClick={reenviar}
                disabled={reenviando}
              >
                {reenviando
                  ? "Reenviando…"
                  : "Reenviar e-mail de confirmação"}
              </button>
              <button
                type="button"
                className="text-sm text-gray-500 underline underline-offset-2 hover:text-gray-700"
                onClick={() => {
                  setConfirmacaoEnviada(false);
                  setAba("entrar");
                  setAviso("");
                }}
              >
                Já confirmei — ir para o login
              </button>
            </div>
          ) : (
          <form onSubmit={enviar} className="mt-6 space-y-4">
            {/* E-mail */}
            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-gray-700">
                E-mail
              </label>
              <input
                id="email"
                type="email"
                className="w-full rounded-lg border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                placeholder="nome@exemplo.com.br"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>

            {/* Senha */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="senha" className="text-sm font-medium text-gray-700">
                  Senha
                </label>
                <Link
                  href="/recuperar-senha"
                  className="text-xs text-gray-400 underline underline-offset-2 hover:text-gray-600"
                >
                  Esqueci minha senha
                </Link>
              </div>
              <div className="relative">
                <input
                  id="senha"
                  type={verSenha ? "text" : "password"}
                  className="w-full rounded-lg border border-gray-200 bg-white px-3.5 py-2.5 pr-11 text-sm text-gray-900 placeholder:text-gray-400 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                  placeholder="Digite sua senha"
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  required
                  minLength={6}
                  autoComplete={aba === "entrar" ? "current-password" : "new-password"}
                />
                <button
                  type="button"
                  onClick={() => setVerSenha((v) => !v)}
                  aria-label={verSenha ? "Ocultar senha" : "Ver senha"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 transition hover:text-gray-600"
                >
                  {verSenha ? (
                    /* olho riscado */
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 3l18 18M10.6 10.6a3 3 0 004.2 4.2M9.9 4.2A9.6 9.6 0 0112 4c5.5 0 9 5 9 8a10.9 10.9 0 01-2.4 3.6M6.2 6.2C3.9 7.7 3 10 3 12c0 3 3.5 8 9 8a9.7 9.7 0 004-.8" />
                    </svg>
                  ) : (
                    /* olho aberto */
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 12s3.5-7 9-7 9 7 9 7-3.5 7-9 7-9-7-9-7z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            {/* Confirmar (só no cadastro) */}
            {aba === "criar" && (
              <div>
                <label htmlFor="confirmar" className="mb-1.5 block text-sm font-medium text-gray-700">
                  Confirmar senha
                </label>
                <input
                  id="confirmar"
                  type={verSenha ? "text" : "password"}
                  className="w-full rounded-lg border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                  placeholder="Repita sua senha"
                  value={confirmar}
                  onChange={(e) => setConfirmar(e.target.value)}
                  required
                  autoComplete="new-password"
                />
              </div>
            )}

            {erro && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
                {erro}
              </p>
            )}

            {naoConfirmado && (
              <button
                type="button"
                onClick={reenviar}
                disabled={reenviando}
                className="w-full rounded-lg border border-violet-300 bg-violet-50 px-3 py-2 text-sm font-medium text-violet-700 transition hover:bg-violet-100 disabled:opacity-60"
              >
                {reenviando
                  ? "Reenviando…"
                  : "Reenviar e-mail de confirmação"}
              </button>
            )}

            {aviso && (
              <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                {aviso}
              </p>
            )}

            <button
              type="submit"
              disabled={carregando}
              className="w-full rounded-lg bg-[#1e2530] px-4 py-3 text-sm font-semibold text-white transition hover:bg-black disabled:opacity-60"
            >
              {carregando
                ? aba === "criar"
                  ? "Abrindo o pagamento..."
                  : "Aguarde..."
                : aba === "entrar"
                  ? "Entrar no Itera.IA"
                  : "Criar conta e assinar"}
            </button>
          </form>
          )}
        </div>

        {/* Rodapé com termos */}
        <div className="mx-auto mt-4 max-w-[420px] rounded-xl border border-dashed border-violet-400/60 bg-white px-5 py-3 text-center">
          <p className="text-[11px] leading-relaxed text-gray-500">
            Ao acessar você concorda com os{" "}
            <a href="#" className="underline underline-offset-2 hover:text-gray-700">
              Termos de Uso
            </a>{" "}
            e a{" "}
            <a href="#" className="underline underline-offset-2 hover:text-gray-700">
              Política de Privacidade
            </a>{" "}
            do Itera.IA.
          </p>
        </div>
      </div>
    </main>
  );
}
