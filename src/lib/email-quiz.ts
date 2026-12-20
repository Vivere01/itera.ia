/**
 * E-mail do lead do quiz — entrega o diagnóstico da Autópsia de Erros.
 * Sem Resend configurado, vira no-op silencioso (o lead já foi gravado
 * e a tela já mostrou o resultado).
 */
import { titleCaseNome } from "@/lib/nome";
import { enviarEmail } from "./email";

export async function enviarEmailDiagnosticoQuiz(opts: {
  nome: string;
  email: string;
  tituloCausa: string;
  textoCausa: string;
  proximoPasso: string;
  origem: string;
  dashboardUrl?: string;
}): Promise<boolean> {
  const primeiro = titleCaseNome(opts.nome).split(" ")[0] || "concurseiro";
  const urlDashboard = opts.dashboardUrl ?? opts.origem;
  const intro = `Olá, ${primeiro}! Seu diagnóstico rápido da ITERA.IA ficou pronto — e ele aponta uma causa dominante para os pontos que você perde.`;

  const html = `<!doctype html>
<html lang="pt-BR"><body style="margin:0;background:#f4f4f6;font-family:Arial,Helvetica,sans-serif;color:#1e2530">
  <div style="max-width:560px;margin:24px auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;padding:32px">
    <p style="font-size:20px;font-weight:bold;margin:0 0 8px">ITERA.IA</p>
    <h1 style="font-size:18px;margin:12px 0">Seu diagnóstico: ${opts.tituloCausa}</h1>
    <p style="font-size:14px;line-height:1.6;color:#4b5563">${intro}</p>
    <p style="font-size:14px;line-height:1.6;color:#4b5563">${opts.textoCausa}</p>
    <p style="font-size:14px;line-height:1.6;color:#4b5563">${opts.proximoPasso}</p>
    <p style="text-align:center;margin:28px 0">
      <a href="${urlDashboard}" style="background:#7c3aed;color:#ffffff;text-decoration:none;font-size:14px;font-weight:bold;padding:12px 24px;border-radius:8px;display:inline-block">Ativar meu plano de estudo</a>
    </p>
    <p style="font-size:12px;color:#9ca3af;line-height:1.6">Este diagnóstico é uma leitura rápida inicial. Dentro da plataforma, cada simulado seu ganha autópsia questão a questão. Se você não fez este quiz, ignore este e-mail.</p>
  </div>
</body></html>`;

  const texto = [
    `ITERA.IA — Seu diagnóstico: ${opts.tituloCausa}`,
    "",
    intro,
    "",
    opts.textoCausa,
    "",
    opts.proximoPasso,
    "",
    `Ativar meu plano de estudo: ${urlDashboard}`,
    "",
    "Este diagnóstico é uma leitura rápida inicial. Dentro da plataforma, cada simulado seu ganha autópsia questão a questão. Se você não fez este quiz, ignore este e-mail.",
  ].join("\n");

  return enviarEmail({
    para: opts.email,
    assunto: "Seu diagnóstico da ITERA.IA está pronto",
    html,
    texto,
  });
}
