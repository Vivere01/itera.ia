# ITERA.IA — Estrutura de agentes e conexão

## Topologia (hub-and-spoke)

```
                 VOCÊ (dono)
        aprova: verba, garantia, depoimentos, preço
                      │
        ┌─────────────┴─────────────┐
        │  ORQUESTRADOR (esta       │
        │  sessão OpenCode/Muse)  │
        │  - distribui tarefas      │
        │  - executa código/deploy  │
        │  - consolida e decide     │
        └──────┬──────────────┬─────┘
               │              │
   subagentes filhos      ESTRATEGISTA (OpenBot,
   (sessões efêmeras,     sessão autônoma, mesmo repo)
    contexto isolado)     - dita plano/aquisição
    · Aquisição           - cobra métricas
    · Vendas/Conversão    - NÃO edita código sem revisão
    · Dados/Operação
```

## Como as sessões se conectam

1. **Este orquestrador ↔ subagentes (aqui):** conexão nativa — disparo em
   paralelo, cada um com contexto isolado; o resultado volta automaticamente
   para esta conversa como `<background-result>`. Eu consolido, resolvo
   conflitos e viro o plano que executo.
2. **Orquestrador ↔ Estrategista (OpenBot):** NÃO há mensageria direta
   sessão-a-sessão entre apps. A ponte é esta pasta versionada no git +
   o mesmo workspace:
   - `PLANO-MESTRE.md` — plano vigente (fonte única da verdade);
   - `DECISOES.md` — log de decisões e pendências do dono;
   - `METRICAS.md` — dashboard semanal, réguas e alertas.
   O Estrategista lê estes arquivos, propõe ajustes registrando em
   `DECISOES.md` (seção "Propostas") e eu reconcilio/executo no código.
3. **Nenhum agente** publica depoimento inventado, escassez falsa ou
   promessa de aprovação. Depoimento só com texto real autorizado.

## Protocolo de trabalho

- Toda tarefa para um agente tem: objetivo, entradas (arquivos/links),
  formato de saída e prazo. Sem hipótese numérica, não há teste/campanha.
- Mudança de preço, garantia ou promessa pública = decisão do dono em
  `DECISOES.md` antes de qualquer copy/código.
- O Estrategista (OpenBot) atua como chefe de aquisição/vendas: cobra
  CAC, funil e M2 toda semana; o Orquestrador (aqui) implementa e mede.
- Divergência entre agentes: vale a réguas mais rigorosa até o dono decidir.

## Prompt de conexão (colar no OpenBot, sessão do Estrategista)

> Você é o Estrategista-Chefe da ITERA.IA. Leia AGENTS.md e a pasta
> estrategia/ (README, PLANO-MESTRE, DECISOES, METRICAS) — essa é a nossa
> fonte única de verdade. Não edite código em src/ sem aprovação do
> orquestrador. Registre propostas e cobranças semanais em DECISOES.md e
> atualize METRICAS.md com os números que eu te passar. Rigor numérico:
> CAC, payback, churn e custo de IA mandam; sem prova social inventada.
