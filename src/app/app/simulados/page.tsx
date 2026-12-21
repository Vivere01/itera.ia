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

  useEffect(() => {
    fetch("/api/simulados")
      .then((r) => (r.ok ? r.json() : []))
      .then(setSimulados)
      .catch(() => {});
  }, []);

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
              <Link
                href={`/app/simulados/${s.id}`}
                className="btn-ghost w-full sm:w-auto"
              >
                {s.status === "concluido" ? "Ver resultado" : "Iniciar"}
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
