"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { trackInitiateCheckout } from "@/lib/meta-pixel";

export default function PerfilPage() {
  return (
    <Suspense fallback={null}>
      <PerfilInner />
    </Suspense>
  );
}

function PerfilInner() {
  const [email, setEmail] = useState("");
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [verSenha, setVerSenha] = useState(false);
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [salvando, setSalvando] = useState(false);

  // Assinatura Stripe
  const [plano, setPlano] = useState<string>("free");
  const [expira, setExpira] = useState<string | null>(null);
  const [abrindoCheckout, setAbrindoCheckout] = useState(false);
  const [msgCheckout, setMsgCheckout] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [cancelarNoFim, setCancelarNoFim] = useState(false);
  const [confirmandoCancelamento, setConfirmandoCancelamento] = useState(false);
  const [processandoAssinatura, setProcessandoAssinatura] = useState(false);

  // Retorno do Stripe Checkout (?assinar=ok | ?assinar=cancel)
  // ou bloqueio por plano (?assinar=necessario) — derivado da URL.
  const a = useSearchParams().get("assinar");
  const avisoAssinatura =
    a === "ok" || a === "cancel" || a === "necessario" ? a : null;

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.email) setEmail(j.email);
        if (j?.plano) setPlano(j.plano);
        if (j?.assinaturaExpiraEm) setExpira(j.assinaturaExpiraEm);
        if (typeof j?.cancelarNoFim === "boolean") setCancelarNoFim(j.cancelarNoFim);
      })
      .catch(() => {});
  }, []);

  // Limpa o ?assinar= da URL depois de ler o aviso (o banner continua
  // vindo dos searchParams até a próxima navegação).
  useEffect(() => {
    if (avisoAssinatura) {
      window.history.replaceState({}, "", "/app/perfil");
    }
  }, [avisoAssinatura]);

  async function assinar() {
    setAbrindoCheckout(true);
    setMsgCheckout(null);
    try {
      const res = await fetch("/api/stripe/checkout", { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.url) {
        throw new Error(json.erro ?? "Falha ao abrir o checkout.");
      }
      trackInitiateCheckout();
      window.location.href = json.url;
      return; // navega para o Stripe
    } catch (e) {
      setMsgCheckout({
        tipo: "erro",
        texto: e instanceof Error ? e.message : "Falha ao abrir o checkout.",
      });
    }
    setAbrindoCheckout(false);
  }

  async function controlarAssinatura(acao: "cancelar" | "reativar") {
    setProcessandoAssinatura(true);
    setMsgCheckout(null);
    try {
      const res = await fetch("/api/stripe/assinatura", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.erro ?? "Falha ao atualizar a assinatura.");
      }
      if (json.expiraEm) setExpira(json.expiraEm);
      if (typeof json.cancelarNoFim === "boolean") {
        setCancelarNoFim(json.cancelarNoFim);
      }
      setConfirmandoCancelamento(false);
      setMsgCheckout({
        tipo: "ok",
        texto:
          acao === "cancelar"
            ? "Assinatura será encerrada ao fim do período. Você mantém o acesso até lá — nenhuma nova cobrança será feita."
            : "Assinatura reativada. A renovação automática voltou.",
      });
    } catch (e) {
      setMsgCheckout({
        tipo: "erro",
        texto:
          e instanceof Error
            ? e.message
            : "Falha ao atualizar a assinatura.",
      });
    } finally {
      setProcessandoAssinatura(false);
    }
  }

  async function trocar(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);

    if (nova !== confirmar) {
      setMsg({ tipo: "erro", texto: "As senhas não conferem." });
      return;
    }
    if (nova.length < 6) {
      setMsg({ tipo: "erro", texto: "A nova senha precisa de ao menos 6 caracteres." });
      return;
    }

    setSalvando(true);
    try {
      const res = await fetch("/api/auth/me", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ atual, nova }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ tipo: "erro", texto: json.erro ?? "Erro ao trocar a senha." });
        return;
      }
      setMsg({ tipo: "ok", texto: "Senha alterada com sucesso!" });
      setAtual("");
      setNova("");
      setConfirmar("");
    } finally {
      setSalvando(false);
    }
  }

  const dataExpira = expira
    ? new Date(expira).toLocaleDateString("pt-BR")
    : null;

  return (
    <div className="w-full max-w-lg space-y-6 sm:space-y-8 animate-fade-up">
      <div>
        <h1 className="text-2xl font-bold">Perfil</h1>
        <p className="mt-1 text-sm text-gray-500">Sua conta e segurança.</p>
      </div>

      {avisoAssinatura && (
        <p
          className={`rounded-lg border px-3 py-2 text-sm ${
            avisoAssinatura === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-amber-200 bg-amber-50 text-amber-800"
          }`}
        >
          {avisoAssinatura === "ok"
            ? "Pagamento confirmado! Seu plano PRO será ativado em instantes."
            : avisoAssinatura === "necessario"
              ? "A ITERA.IA não tem plano grátis — assine o PRO para liberar a plataforma."
              : "Checkout cancelado — nenhum valor foi cobrado."}
        </p>
      )}

      <div className="card p-5">
        <p className="text-xs uppercase tracking-wide text-gray-500">E-mail</p>
        <p className="mt-1 font-medium">{email || "—"}</p>
      </div>

      {/* Plano / assinatura Stripe */}
      <div className="card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wide text-gray-500">
              Plano atual
            </p>
            <p className="mt-1 font-medium">
              {plano === "pro" ? (
                cancelarNoFim ? (
                  <>
                    ITERA.IA PRO{" "}
                    <span className="text-amber-600">
                      ✓ ativo até {dataExpira ?? "o fim do período"}
                    </span>
                    <span className="block text-sm font-normal text-gray-500">
                      Cancelamento agendado — nenhuma nova cobrança.
                    </span>
                  </>
                ) : (
                  <>
                    ITERA.IA PRO{" "}
                    <span className="text-emerald-600">✓ ativo</span>
                    {dataExpira && (
                      <span className="text-sm font-normal text-gray-500">
                        {" "}
                        — renova em {dataExpira}
                      </span>
                    )}
                  </>
                )
              ) : (
                "Nenhum plano ativo"
              )}
            </p>
          </div>
          {plano !== "pro" && (
            <button
              className="btn-primary"
              onClick={assinar}
              disabled={abrindoCheckout}
            >
              {abrindoCheckout ? "Abrindo…" : "Assinar ITERA.IA PRO"}
            </button>
          )}
        </div>
        {plano === "pro" && (
          <div className="mt-5 border-t border-gray-100 pt-4">
            {cancelarNoFim ? (
              <>
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  Seu acesso continua até{" "}
                  <strong>{dataExpira ?? "o fim do período atual"}</strong>.
                  Depois disso, o plano encerra automaticamente.
                </p>
                <button
                  className="btn-primary mt-3"
                  onClick={() => controlarAssinatura("reativar")}
                  disabled={processandoAssinatura}
                >
                  {processandoAssinatura
                    ? "Reativando…"
                    : "Reativar assinatura"}
                </button>
              </>
            ) : confirmandoCancelamento ? (
              <>
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  Tem certeza? Você mantém o acesso até{" "}
                  <strong>{dataExpira ?? "o fim do período atual"}</strong> e
                  nenhuma renovação será cobrada depois disso.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    className="inline-flex items-center justify-center rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
                    onClick={() => controlarAssinatura("cancelar")}
                    disabled={processandoAssinatura}
                  >
                    {processandoAssinatura
                      ? "Cancelando…"
                      : "Sim, cancelar assinatura"}
                  </button>
                  <button
                    className="btn-ghost"
                    onClick={() => setConfirmandoCancelamento(false)}
                    disabled={processandoAssinatura}
                  >
                    Voltar
                  </button>
                </div>
              </>
            ) : (
              <button
                className="inline-flex items-center justify-center rounded-xl border border-red-300 bg-white px-4 py-2.5 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                onClick={() => setConfirmandoCancelamento(true)}
              >
                Cancelar assinatura
              </button>
            )}
          </div>
        )}
        {msgCheckout && (
          <p
            className={`mt-3 rounded-lg px-3 py-2 text-sm ${
              msgCheckout.tipo === "ok"
                ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border border-red-200 bg-red-50 text-red-600"
            }`}
          >
            {msgCheckout.texto}
          </p>
        )}
        {plano !== "pro" && (
          <p className="mt-3 text-xs text-gray-500">
            Assinatura recorrente via Stripe — cancele quando quiser.
          </p>
        )}
      </div>

      <form onSubmit={trocar} className="card space-y-4 p-4 sm:p-6">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
          Trocar senha
        </h2>

        <Campo
          id="atual"
          label="Senha atual"
          tipo={verSenha ? "text" : "password"}
          valor={atual}
          onChange={setAtual}
        />
        <Campo
          id="nova"
          label="Nova senha"
          tipo={verSenha ? "text" : "password"}
          valor={nova}
          onChange={setNova}
        />
        <Campo
          id="confirmar"
          label="Confirmar nova senha"
          tipo={verSenha ? "text" : "password"}
          valor={confirmar}
          onChange={setConfirmar}
        />

        <button
          type="button"
          onClick={() => setVerSenha((v) => !v)}
          className="text-xs text-gray-500 underline underline-offset-2 hover:text-gray-700"
        >
          {verSenha ? "Ocultar senhas" : "Ver senhas"}
        </button>

        {msg && (
          <p
            className={`rounded-lg px-3 py-2 text-sm ${
              msg.tipo === "ok"
                ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border border-red-200 bg-red-50 text-red-600"
            }`}
          >
            {msg.texto}
          </p>
        )}

        <button type="submit" className="btn-primary w-full sm:w-auto" disabled={salvando}>
          {salvando ? "Salvando..." : "Alterar senha"}
        </button>
      </form>
    </div>
  );
}

function Campo({
  id,
  label,
  tipo,
  valor,
  onChange,
}: {
  id: string;
  label: string;
  tipo: string;
  valor: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <input
        id={id}
        type={tipo}
        className="input"
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        required
        minLength={6}
        autoComplete="off"
      />
    </div>
  );
}
