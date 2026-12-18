# ITERA.IA — Decisões (log)

## Vigentes

- **Sem plano grátis.** Assinatura única PRO de R$ 39,90/mês
  (Pix/cartão/boleto via Stripe). Acesso liberado após pagamento
  confirmado (webhook).
- **Cancelamento self-service** no Perfil: cancel_at_period_end
  (acesso até o fim do período pago, sem nova cobrança) + reativar.
- **Tracking de vendas:** Pixel (PageView, CompleteRegistration,
  InitiateCheckout, Purchase browser validado) + Conversions API
  server-side no webhook, mesmo `event_id` (dedupe). Purchase cobre a
  **1ª compra**; renovações (invoice.paid) fora por decisão atual.
- **Réguas financeiras:** escala só com CAC ≤ R$ 108 (payback ≤3m),
  M2 ≥85% e IA ≤ R$ 3/usuário; teto de IA R$ 4/assinante/mês.
  Ver `PLANO-MESTRE.md` §3.
- **Ética de marketing:** sem depoimento inventado, sem escassez/
  contagem regressiva falsa, sem promessa de aprovação. A seção de
  depoimentos da LP usa textos-exemplo até existirem reais autorizados.

## Pendentes (precisam do dono)

- [ ] **Faixa de verba mensal de mídia:** A ≈ R$ 3 mil / B ≈ R$ 10 mil /
      C ≈ R$ 30 mil? (As metas de 90d assumem a B.)
- [ ] **Depoimentos reais:** enviar nome + concurso/cargo + texto
      (foto opcional) ou autorizar remover a seção até tê-los.
- [ ] **Garantia comercial:** oferecer garantia (ex.: 7 dias) ou não?
      Só publicar copy depois da decisão.
- [ ] **Revisão da VSL atual** contra o roteiro de 60s do plano (§5) —
      decidir ajustes de hook/thumbnail com o Estrategista.

## Backlog priorizado pelo Estrategista

1. Log `ia_uso` + tetos de geração/regeneração (P0 de custo).
2. Dunning completo (retries Stripe + e-mails D0/D+2/D+5).
3. Fluxo de cancelamento com motivo + oferta de pausa 1 mês.
4. Onboarding "1º simulado em <10 min" (checklist D0–D7).
5. Resumo semanal por e-mail (progressão por causa, teto 2/semana).
6. CAPI para InitiateCheckout/CompleteRegistration (com dedupe testado).

## Propostas do Estrategista (OpenBot)

_Escreva aqui, com data, hipótese, custo e métrica. O Orquestrador
reconcilia com o PLANO-MESTRE antes de executar._
