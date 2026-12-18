# ITERA.IA — Métricas semanais (dashboard mínimo)

> Congelar segunda 09h, janela = semana civil anterior. Quem atualiza:
> Orquestrador (aqui) preenche com dados reais; Estrategista cobra.

## Aquisição

| Métrica | Definição | Meta |
|---|---|---|
| Gasto / CPC / CTR (Meta) | Ads Manager | CTR ≥1% |
| PageView → cadastro confirmado | DB `users.criado_em` (verdade é o DB) | ≥6% |
| Cadastro → InitiateCheckout | Pixel browser (só browser, por design) | ≥25% |
| Checkout → compra paga | Stripe (compensada) / sessões criadas | ≥35% |
| **CAC** | gasto 7d ÷ compras pagas 7d | escala ≤ R$ 108 |

## Ativação e retenção (assinantes PRO)

| Métrica | Definição | Meta |
|---|---|---|
| Ativado D7 | % dos PRO novos com ≥1 simulado entregue **e** ≥1 autópsia classificada em ≤7d | ≥60% |
| WAU-PRO | ativos com tentativa entregue na semana ÷ ativos médios | acompanhar |
| Pendentes >48h | erros/brancos sem causa confirmada há >48h | zerar na semana |
| Churn mensal | cancelamentos efetivos ÷ assinantes no início do mês (por coorte) | <4% |
| M2 | % da coorte M1 que paga o 2º mês | ≥85% p/ escalar |

## Receita e custo

| Métrica | Definição | Meta |
|---|---|---|
| MRR | assinaturas active/trialing × R$ 39,90 (canceladas no fim entram até o fim) | Net New MRR > 0 |
| Falha de pagamento | `invoice.payment_failed` ÷ faturas; recuperação em 7d | recuperação ≥40% |
| Custo IA/assinante | (autópsias novas × US$0,0016 + resoluções não-cache × US$0,01 + gerações) ÷ ativos médios — até o log `ia_uso` existir, é estimativa | ≤ R$ 4,00/mês |
| Heavy users IA | top 1% por custo; qualquer usuário > R$ 20/mês em IA | investigar |

## Qualidade da medição (Pixel × CAPI)

| Métrica | Definição | Meta | Alerta |
|---|---|---|---|
| Cobertura CAPI | Purchase server ÷ compras pagas no Stripe (±1d) | ≥98% | <95% c/ compras = congelar decisão de mídia |
| EMQ Purchase | nota Meta 0–10 | ≥7,0 | queda ≥1,0 pt/sem = investigar |
| Dedupe | browser×server mesmo `event_id` marcados deduplicated | divergência de valor/moeda = 0 | qualquer divergência |

Nota: Purchase de navegador em Pix/boleto frequentemente não dispara
(polling de ~2 min no retorno) — esperado. A fonte de verdade de
compra é a **CAPI/Stripe**, nunca o navegador sozinho.

## Alertas (ordem de prioridade)

1. **Medição quebrada** (EMQ/cobertura) → corrigir antes de mexer em mídia.
2. **CAC > R$ 180** (7d e 14d, com ≥15 compras) → cortar 30%; 2ª semana → pausar.
3. **Custo IA projetado > R$ 4/assinante** → apertar tetos e priorizar correção.
4. **Ativado D7 caindo >10pp** (coorte ≥20) → prioridade nº1 da reunião.
5. **Churn projetado >4%** → acionar dunning + salvamento no cancelamento.
