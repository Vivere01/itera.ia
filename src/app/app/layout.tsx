import Link from "next/link";
import { Suspense } from "react";
import { exigirSessao } from "@/lib/auth";
import { ehAdmin } from "@/lib/admin";
import { LogoutButton } from "./logout-button";
import { SuporteWhatsAppItem } from "@/components/suporte-whatsapp";

const NAV = [
  { href: "/app", titulo: "Início", icone: "⌂" },
  { href: "/app/concursos", titulo: "Concursos", icone: "◎" },
  { href: "/app/banco", titulo: "Banco de questões", icone: "▤" },
  { href: "/app/simulados", titulo: "Simulados", icone: "◷" },
  { href: "/app/autopsia", titulo: "Autópsia de Erros", icone: "⌕" },
  { href: "/app/cerebro", titulo: "Seu Cérebro", icone: "✦" },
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
      {/* Topo mobile/tablet */}
      <header className="border-b border-gray-200 bg-white px-3 py-3 sm:px-4 lg:hidden">
        <div className="flex items-center justify-between gap-3">
          <Link href="/" className="shrink-0 text-lg font-bold">
            <span className="text-gray-900">ITERA.IA</span>
          </Link>
          <span className="min-w-0 truncate text-xs text-gray-500">
            <Suspense fallback={null}>
              <EmailSessao />
            </Suspense>
          </span>
        </div>
      </header>

      {/* Sidebar (desktop) */}
      <aside className="hidden w-60 flex-col border-gray-200 bg-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:border-r lg:px-4 lg:py-6">
        <Link href="/" className="text-lg font-bold">
          <span className="text-gray-900">
            ITERA.IA
          </span>
        </Link>

        <nav className="flex flex-col gap-1 lg:mt-8">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm text-gray-600 transition hover:bg-gray-100 hover:text-gray-900"
            >
              <span className="w-4 text-center text-lg leading-none text-violet-600">{item.icone}</span>
              <span>{item.titulo}</span>
            </Link>
          ))}
          <SuporteWhatsAppItem />
          <Suspense fallback={null}>
            <AdminNavItem />
          </Suspense>
        </nav>

        <div className="mt-6 flex flex-col gap-2 lg:mt-auto">
          <Suspense
            fallback={<span className="block text-xs text-gray-400">…</span>}
          >
            <EmailSessao />
          </Suspense>
          <Suspense fallback={null}>
            <LogoutButton />
          </Suspense>
        </div>
      </aside>

      {/* Conteúdo — bloqueado até a sessão confirmar (redireciona se anônimo) */}
      <main className="min-w-0 flex-1 px-3 pb-24 pt-5 sm:px-5 lg:px-10 lg:pb-10 lg:pt-10">
        <div className="mx-auto w-full max-w-5xl">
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

      {/* Navegação inferior mobile/tablet */}
      <nav
        aria-label="Navegação principal"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white/95 backdrop-blur lg:hidden"
      >
        <div className="mx-auto grid max-w-2xl grid-cols-8 px-1 pb-[env(safe-area-inset-bottom)]">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 text-center text-gray-600 transition hover:bg-gray-100 hover:text-gray-900"
            >
              <span className="text-base leading-none text-violet-600">{item.icone}</span>
              <span className="w-full truncate text-[9px] font-medium leading-tight">
                {item.titulo}
              </span>
            </Link>
          ))}
          <a
            href="https://wa.me/552231900615?text=Ol%C3%A1!%20Preciso%20de%20ajuda%20com%20o%20ITERA.IA."
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Suporte pelo WhatsApp"
            className="flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 text-center text-gray-600 transition hover:bg-gray-100 hover:text-gray-900"
          >
            <span className="text-base leading-none text-[#1eb856]" aria-hidden>
              ●
            </span>
            <span className="w-full truncate text-[9px] font-medium leading-tight">
              Suporte
            </span>
          </a>
        </div>
      </nav>
    </div>
  );
}

/** Redireciona para /login quando não há sessão válida. */
async function Guard({ children }: { children: React.ReactNode }) {
  await exigirSessao();
  return <>{children}</>;
}

async function AdminNavItem() {
  const sessao = await exigirSessao();
  if (!(await ehAdmin(sessao.userId, sessao.email))) return null;
  return (
    <Link
      href="/admin"
      className="flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-violet-700 transition hover:bg-violet-50 hover:text-violet-900"
    >
      <span className="w-4 text-center text-lg leading-none text-violet-600">⬣</span>
      <span>Admin</span>
    </Link>
  );
}

async function EmailSessao() {
  const sessao = await exigirSessao();
  return (
    <span className="block truncate text-xs text-gray-500">
      {sessao.email}
    </span>
  );
}
