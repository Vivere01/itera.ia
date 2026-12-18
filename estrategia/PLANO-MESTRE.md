# ITERA.IA — Plano Mestre de Aquisição e Vendas (90 dias)

> Fonte única de verdade. Atualizado pelo Estrategista-Chefe; executado
> pelo Orquestrador. Premissas marcadas como (premissa) até medição real.

## 1. ICPs (prioridade)

| Pri | Segmento | Fase |
|---|---|---|
| P1 | Tribunais (TRT/TJ/TRF) — FCC/FGV/CEBRASPE | Pós-edital, prova em 30–120d |
| P1 | Bancários (BB/Caixa/BNB) — Cesgranrio/FGV | Edital aberto, 30–90d |
| P1 | PF/PRF e PCs com banca definida (CEBRASPE) | Reta final/revisão |
| P2 | Fiscal/auditor municipal-estadual, carreiras jurídicas | Ciclo longo |
| Excluir do cold | Iniciante sem edital, caçador de material grátis | Negativar "grátis/download" |

## 2. Funil-alvo (compra = pagamento compensado, não InitiateCheckout)

| Etapa | Base D30–60 | Meta D90 |
|---|---:|---:|
| LP → cadastro confirmado | 6% | 10% |
| Cadastro → InitiateCheckout | 25% | 30% |
| Checkout → 1ª compra paga | 35% | 40% |
| **Visita → assinante** | **0,53%** | **1,20%** |
| Retenção M1→M2 | ≥85% | ≥88% |

Alerta: no funil base, CAC ≤ R$ 150 exige CPC ≤ ~R$ 0,80. Ou a LP+VSL
empurra CVR para ≥1%, ou a verba vai para intenção (Search pós-edital,
remarketing) — não cold amplo.

## 3. Unit economics e réguas (decisão do Estrategista-Chefe)

- Receita R$ 39,90/mês; contribuição ≈ **R$ 36/mês** (após Stripe, antes
  de imposto) — premissa a recalibrar com mix Pix/cartão real.
- **Escalar** só com: CAC ≤ **R$ 108** (payback ≤ 3 meses), ≥15 compras
  na janela, M2 ≥ 85%, custo de IA ≤ R$ 3,00/usuário ativo. Escala +20%/sem.
- **Manter** CAC R$ 109–150 (≥10 compras), corrigindo 1 variável/semana.
- **Cortar:** criativo com R$ 300 sem compra morre; CAC > R$ 180–220 com
  amostra (≥15 compras ou spend ≥ R$ 3 mil/14d) pausa e realoca.
- Churn manda no teto: 3%→~R$ 250–300 · 5%→~R$ 180–200 · 8%→R$ 100–120.
- Custo de IA: teto **R$ 4,00/assinante/mês** (~80 resoluções completas).
  Sem log por usuário ainda — P0 é a tabela `ia_uso` + tetos anti-abuso.

## 4. Canais (ordem, não tudo ao mesmo tempo)

1. **Meta Ads (VSL)** — 3 ângulos × tribunais/bancária; kill: CTR <0,8%
   (3 mil imp.), CPC > R$ 3, R$ 300 sem compra. Escala: CAC ≤ R$ 108.
2. **Google Search intenção** — "simulado [banca] [cargo]"; kill: R$ 300
   sem compra no grupo. Escala: CAC ≤ R$ 150 com ≥10 compras.
3. **YouTube** — VSL skippable p/ clusters P1; kill: visita > R$ 2,50 e
   visita→cadastro <4% após R$ 500.
4. **Parcerias/afiliados** — CPA R$ 70–100, 50% M1 + 50% se pagar M2.
5. **Comunidades/Telegram** — orgânico manual, conteúdo útil por banca.
6. **SEO de editais** — 2 páginas/semana, retorno em 60–90d.

Faixas de mídia/mês (premissa): A ≈ R$ 3 mil · **B ≈ R$ 10 mil**
(Meta 5,5k + Search 2k + YouTube 1,5k + testes 1k) · C ≈ R$ 30 mil (gates).

Ângulos de criativo: pós-edital/banca · Autópsia do Erro · certo/errado
CEBRASPE · progressão de erros · reta final · "já tenho cursinho".

## 5. Oferta, VSL e WhatsApp

- Promessa honesta: *"o simulado que mostra por que você errou — e o que
  fazer com esse erro"*. Nunca "passe garantido".
- Mecanismo: Autópsia (atenção / conhecimento / interpretação / tempo) →
  resolução comentada + macete + mini-conceito + fixação 3 níveis.
- Preço: **R$ 1,33/dia**, Pix/cartão/boleto na mesma tela. Nada de preço
  riscado ou escassez falsa.
- VSL: 0–60s dor ("reprova por pouco") → virada → 4 causas → demo real →
  para quem é/não é → oferta → CTA. Thumbnail espelha a dor.
- WhatsApp (+55 22 3190-0615): 1ª resposta ≤2 min em horário comercial;
  qualificação em 3 perguntas; follow-up por evento (cadastrou e não pagou:
  +15m/+2h/D1/D3; abandonou checkout: +10m/+1h/D1), máx. 3–4 toques, só
  com consentimento, sem madrugada nem pressão falsa.
- Depoimentos: só reais e autorizados. Placeholder atual não é prova.

## 6. Metas 30/60/90 (premissa Faixa B ≈ R$ 10 mil/mês)

| Marco | Assinantes ativos líq. | MRR aprox. | Gate |
|---|---:|---:|---|
| 30d | 40–70 | R$ 1,6–2,8 mil | Funil medido por canal/banca; CAPI conferido; custo IA medido |
| 60d | 100–150 | R$ 4,0–6,0 mil | M2 ≥85%; concentrar no cluster vencedor; CAC ≤ R$ 150 |
| 90d | 160–260 | R$ 6,4–10,4 mil | 2 coortes M2 ≥85%; IA ≤ R$ 2,50/MAU; só então Faixa C |

## 7. Ritual semanal (segunda, 45 min)

1. Saúde da medição (CAPI ≥98%, EMQ ≥7) — vermelho congela decisão de mídia
2. Aquisição: CAC 7d/14d vs réguas, CVR por etapa
3. Ativação/retenção: Ativado D7, pendentes >7d, churn projetado
4. Receita/custo: Net New MRR, falhas de pagamento, custo IA/assinante
5. Experimentos: 1–2 ativos (hipótese, dono, prazo) — matar/continuar
6. Orçamento: aplicar corte/escala/manutenção. Registrar em DECISOES.md.
