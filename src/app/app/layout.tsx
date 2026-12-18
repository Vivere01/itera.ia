import Link from "next/link";
import { Suspense } from "react";
import { exigirSessao } from "@/lib/auth";
import { LogoutButton } from "./logout-button";
import { SuporteWhatsAppItem } from "@/components/suporte-whatsapp";

const NAV = [
  { href: "/app", titulo: "Início", icone: "⌂" },
  { href: "/app/concursos", titulo: "Concursos", icone: "◎" },
  { href: "/app/banco", titulo: "Banco de questões", icone: "▤" },
  { href: "/app/simulados", titulo: "Simulados", icone: "◷" },
  { href: "/app/autopsia", titulo: "Autópsia de Erros", icone: "⌕" },
  { href: "/app/cerebro", titulo: "Cérebro", icone: "✦" },
  { href: "/app/perfil", titulo: "Perfil", icone: "⚙" },
];

/**
 * Área autenticada. Com Cache Components, a leitura de `cookies()` precisa
 * ficar atrás de `<Suspense>`: o shell estático (sidebar) carrega na hora e
 * a sessão entra em streaming, redirecionando para /login se não houver.
 */
export default function AppLayout({ children }: LayoutProps<"/app">) {
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="flex w-full flex-row items-center justify-between border-b border-gray-200 bg-white px-4 py-3 lg:min-h-dvh lg:w-60 lg:flex-col lg:items-stretch lg:justify-start lg:border-b-0 lg:border-r lg:px-4 lg:py-6">
        <Link href="/" className="text-lg font-bold">
          <span className="text-gray-900">
            ITERA.IA
          </span>
        </Link>

        <nav className="flex flex-row gap-1 lg:mt-8 lg:flex-col">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-gray-600 transition hover:bg-gray-100 hover:text-gray-900"
            >
              <span className="w-4 text-center text-violet-600">{item.icone}</span>
              <span className="hidden sm:inline">{item.titulo}</span>
            </Link>
          ))}
          <SuporteWhatsAppItem />
        </nav>

        <div className="flex flex-col items-end gap-2 lg:mt-auto lg:items-stretch">
          <Suspense
            fallback={<span className="hidden text-xs text-gray-400 lg:block">…</span>}
          >
            <EmailSessao />
          </Suspense>
          <Suspense fallback={null}>
            <LogoutButton />
          </Suspense>
        </div>
      </aside>

      {/* Conteúdo — bloqueado até a sessão confirmar (redireciona se anônimo) */}
      <main className="flex-1 px-4 py-6 lg:px-10 lg:py-10">
        <div className="mx-auto max-w-5xl">
          <Suspense
            fallback={
              <div className="flex min-h-40 items-center justify-center text-sm text-gray-500">
                Carregando…
              </div>
            }
          >
            <Guard>{children}</Guard>
          </Suspense>
        </div>
      </main>
    </div>
  );
}

/** Redireciona para /login quando não há sessão válida. */
async function Guard({ children }: { children: React.ReactNode }) {
  await exigirSessao();
  return <>{children}</>;
}

async function EmailSessao() {
  const sessao = await exigirSessao();
  return (
    <span className="hidden truncate text-xs text-gray-500 lg:block">
      {sessao.email}
    </span>
  );
}
