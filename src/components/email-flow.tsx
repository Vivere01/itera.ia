"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  trackCompleteRegistration,
  trackInitiateCheckout,
} from "@/lib/meta-pixel";

/**
 * Telas do fluxo de e-mail: recuperar senha, redefinir senha e
 * confirmar e-mail. Mesmo visual claro do card de autenticação.
 */

const INPUT =
  "w-full rounded-lg border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100";

function Shell({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <main className="flex flex-1 items-center justify-center bg-[#f4f4f6] px-4 py-10">
      <div className="w-full max-w-[420px] animate-fade-up rounded-2xl border-2 border-dashed border-violet-400/60 bg-white p-8 shadow-[0_4px_24px_rgba(0,0,0,0.06)]">
        <p className="text-center text-2xl font-bold tracking-tight text-[#1e2530]">
          Itera.IA
        </p>
        <h1 className="mt-4 text-center text-lg font-semibold text-gray-900">
          {titulo}
        </h1>
        <div className="mt-6">{children}</div>
      </div>
    </main>
  );
}

function tokenDaUrl(): string {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("token") ?? "";
}

// ── Esqueci minha senha ─────────────────────────────────────────────

export function RecuperarSenhaCard() {
  const [email, setEmail] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setCarregando(true);
    try {
      const res = await fetch("/api/auth/esqueci-senha", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.erro ?? "Tente novamente.");
      setEnviado(true);
    } catch (err) {
      setErro(
        err instanceof Error
          ? err.message
          : "Falha de conexão. Tente novamente."
      );
    } finally {
      setCarregando(false);
    }
  }

  return (
    <Shell titulo="Recuperar senha">
      {enviado ? (
        <div className="space-y-4 text-center">
          <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
            Se este e-mail tiver conta, enviamos um link para redefinir a
            senha. Verifique sua caixa de entrada (e o spam) — o link vale
            por 1 hora.
          </p>
          <Link href="/login" className="btn-ghost inline-block">
            Voltar ao login
          </Link>
        </div>
      ) : (
        <form onSubmit={enviar} className="space-y-4">
          <p className="text-sm leading-relaxed text-gray-600">
            Informe o e-mail da sua conta e enviaremos um link para você
            criar uma nova senha.
          </p>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nome@exemplo.com.br"
            autoComplete="email"
            className={INPUT}
          />
          {erro && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
              {erro}
            </p>
          )}
          <button
            type="submit"
            disabled={carregando}
            className="w-full rounded-lg bg-[#1e2530] px-4 py-3 text-sm font-semibold text-white transition hover:bg-black disabled:opacity-60"
          >
            {carregando ? "Enviando…" : "Enviar link de recuperação"}
          </button>
          <p className="text-center text-sm">
            <Link
              href="/login"
              className="text-gray-500 underline underline-offset-2 hover:text-gray-700"
            >
              Voltar ao login
            </Link>
          </p>
        </form>
      )}
    </Shell>
  );
}

// ── Redefinir senha (link do e-mail) ────────────────────────────────

export function RedefinirSenhaCard() {
  const [token, setToken] = useState("");
  const [senha, setSenha] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [erro, setErro] = useState("");
  const [feito, setFeito] = useState(false);
  const [carregando, setCarregando] = useState(false);

  useEffect(() => {
    setToken(tokenDaUrl());
  }, []);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    if (senha !== confirmar) {
      setErro("As senhas não conferem.");
      return;
    }
    setCarregando(true);
    try {
      const res = await fetch("/api/auth/redefinir-senha", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, senha }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.erro ?? "Tente novamente.");
      setFeito(true);
    } catch (err) {
      setErro(
        err instanceof Error
          ? err.message
          : "Falha de conexão. Tente novamente."
      );
    } finally {
      setCarregando(false);
    }
  }

  return (
    <Shell titulo="Criar nova senha">
      {feito ? (
        <div className="space-y-4 text-center">
          <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
            Senha redefinida com sucesso. Entre com a nova senha.
          </p>
          <Link
            href="/login"
            className="inline-block w-full rounded-lg bg-[#1e2530] px-4 py-3 text-sm font-semibold text-white transition hover:bg-black"
          >
            Entrar no Itera.IA
          </Link>
        </div>
      ) : (
        <form onSubmit={enviar} className="space-y-4">
          <p className="text-sm leading-relaxed text-gray-600">
            Escolha a nova senha da sua conta (ao menos 6 caracteres).
          </p>
          <input
            type="password"
            required
            minLength={6}
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            placeholder="Nova senha"
            autoComplete="new-password"
            className={INPUT}
          />
          <input
            type="password"
            required
            value={confirmar}
            onChange={(e) => setConfirmar(e.target.value)}
            placeholder="Repita a nova senha"
            autoComplete="new-password"
            className={INPUT}
          />
          {erro && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
              {erro}
            </p>
          )}
          <button
            type="submit"
            disabled={carregando}
            className="w-full rounded-lg bg-[#1e2530] px-4 py-3 text-sm font-semibold text-white transition hover:bg-black disabled:opacity-60"
          >
            {carregando ? "Salvando…" : "Salvar nova senha"}
          </button>
          <p className="text-center text-sm">
            <Link
              href="/recuperar-senha"
              className="text-gray-500 underline underline-offset-2 hover:text-gray-700"
            >
              Link expirado? Pedir um novo
            </Link>
          </p>
        </form>
      )}
    </Shell>
  );
}

// ── Confirmar e-mail (link do e-mail) ───────────────────────────────

export function ConfirmarEmailCard() {
  const router = useRouter();
  const [estado, setEstado] = useState<"carregando" | "ok" | "erro">(
    "carregando"
  );
  const [msg, setMsg] = useState("");
  const [continuando, setContinuando] = useState(false);
  const jaFoi = useRef(false);

  useEffect(() => {
    if (jaFoi.current) return;
    jaFoi.current = true;
    const token = tokenDaUrl();
    if (!token) {
      setEstado("erro");
      setMsg("Link de confirmação inválido.");
      return;
    }
    (async () => {
      try {
        const res = await fetch("/api/auth/confirmar-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json?.erro ?? "Tente novamente.");
        trackCompleteRegistration();
        setEstado("ok");
      } catch (err) {
        setEstado("erro");
        setMsg(
          err instanceof Error
            ? err.message
            : "Não foi possível confirmar agora."
        );
      }
    })();
  }, []);

  async function continuarEAssinar() {
    setContinuando(true);
    try {
      const r = await fetch("/api/stripe/checkout", { method: "POST" });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j?.url) {
        trackInitiateCheckout();
        window.location.href = j.url;
        return;
      }
    } catch {
      // sem checkout → assina pelo Perfil
    }
    router.push("/app/perfil?assinar=necessario");
    router.refresh();
  }

  return (
    <Shell titulo="Confirmar e-mail">
      {estado === "carregando" && (
        <p className="text-center text-sm text-gray-600">
          Confirmando seu e-mail…
        </p>
      )}
      {estado === "erro" && (
        <div className="space-y-4 text-center">
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
            {msg}
          </p>
          <Link href="/login" className="btn-ghost inline-block">
            Ir para o login
          </Link>
          <p className="text-xs text-gray-500">
            Na tela de login, use “Reenviar e-mail de confirmação” (ele
            aparece quando a senha confere).
          </p>
        </div>
      )}
      {estado === "ok" && (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-violet-100 text-xl font-bold text-violet-700">
            ✓
          </div>
          <p className="text-sm leading-relaxed text-gray-600">
            E-mail confirmado e conta ativada. Você já está dentro — falta
            só assinar para liberar o app.
          </p>
          <button
            type="button"
            onClick={continuarEAssinar}
            disabled={continuando}
            className="w-full rounded-lg bg-[#1e2530] px-4 py-3 text-sm font-semibold text-white transition hover:bg-black disabled:opacity-60"
          >
            {continuando ? "Abrindo o pagamento…" : "Continuar e assinar"}
          </button>
        </div>
      )}
    </Shell>
  );
}
