"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Simulado = {
  id: string;
  titulo: string;
  tempo_min: number;
  status: string;
  qtd_questoes: number;
  melhor_nota: number | null;
};

export default function SimuladosPage() {
  const [simulados, setSimulados] = useState<Simulado[]>([]);
  const [confirmandoId, setConfirmandoId] = useState<string | null>(null);
  const [excluindoId, setExcluindoId] = useState<string | null>(null);
  const [erroExclusao, setErroExclusao] = useState("");

  useEffect(() => {
    fetch("/api/simulados")
      .then((r) => (r.ok ? r.json() : []))
      .then(setSimulados)
      .catch(() => {});
  }, []);

  async function excluir(simulado: Simulado) {
    setExcluindoId(simulado.id);
    setErroExclusao("");
    try {
      const res = await fetch(`/api/simulados?id=${encodeURIComponent(simulado.id)}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.erro ?? "Não foi possível excluir o simulado.");
      }
      setSimulados((lista) => lista.filter((s) => s.id !== simulado.id));
      setConfirmandoId(null);
    } catch (e) {
      setErroExclusao(
        e instanceof Error ? e.message : "Não foi possível excluir o simulado."
      );
      setConfirmandoId(null);
    } finally {
      setExcluindoId(null);
    }
  }

  return (
    <div className="space-y-8 animate-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Simulados</h1>
          <p className="mt-1 text-sm text-gray-500">
            Gere provas com o número de questões por matéria e cronômetro que
            quiser.
          </p>
        </div>
        <Link href="/app/simulados/novo" className="btn-primary w-full sm:w-auto">
          + Novo simulado
        </Link>
      </div>

      {erroExclusao && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600" role="alert">
          {erroExclusao}
        </p>
      )}

      {simulados.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="text-sm text-gray-500">
            Nenhum simulado ainda. Precisa de questões no banco primeiro?
          </p>
          <div className="mt-4 flex justify-center gap-3">
            <Link href="/app/simulados/novo" className="btn-primary">
              Criar simulado
            </Link>
            <Link href="/app/banco" className="btn-ghost">
              Banco de questões
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {simulados.map((s) => (
            <div
              key={s.id}
              className="card flex flex-wrap items-center justify-between gap-3 p-4"
            >
              <div>
                <p className="font-medium">{s.titulo}</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <span className="chip">{s.qtd_questoes} questões</span>
                  <span className="chip">⏱ {s.tempo_min} min</span>
                  <span
                    className={`chip ${
                      s.status === "concluido"
                        ? "border-emerald-200 text-emerald-700"
                        : "border-amber-200 text-amber-700"
                    }`}
                  >
                    {s.status === "concluido" ? "concluído" : "pendente"}
                  </span>
                  {s.melhor_nota != null && (
                    <span className="chip border-violet-200 text-violet-700">
                      {Number(s.melhor_nota).toFixed(1)}/100
                    </span>
                  )}
                </div>
              </div>
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                <Link
                  href={`/app/simulados/${s.id}`}
                  className="btn-ghost w-full sm:w-auto"
                >
                  {s.status === "concluido" ? "Ver resultado" : "Iniciar"}
                </Link>
                {confirmandoId === s.id ? (
                  <>
                    <span className="text-xs font-medium text-red-700">
                      Excluir este simulado e seu histórico?
                    </span>
                    <button
                      type="button"
                      className="inline-flex min-h-11 items-center justify-center rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
                      onClick={() => excluir(s)}
                      disabled={excluindoId === s.id}
                    >
                      {excluindoId === s.id ? "Excluindo…" : "Sim, excluir"}
                    </button>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => setConfirmandoId(null)}
                      disabled={excluindoId === s.id}
                    >
                      Voltar
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="inline-flex min-h-11 items-center justify-center rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-50"
                    onClick={() => {
                      setErroExclusao("");
                      setConfirmandoId(s.id);
                    }}
                    aria-label={`Excluir simulado ${s.titulo}`}
                  >
                    Excluir
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
