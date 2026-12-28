-- ITERA.IA — schema Neon (Postgres)
-- Executar: npm run db:migrate

CREATE TABLE IF NOT EXISTS users (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email       text NOT NULL UNIQUE,
  senha_hash  text NOT NULL,
  nome        text,
  criado_em   timestamptz NOT NULL DEFAULT now()
);

-- Assinatura Stripe (plano PRO) — idempotente para já existir
ALTER TABLE users ADD COLUMN IF NOT EXISTS stripe_customer_id text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS plano text NOT NULL DEFAULT 'free';
ALTER TABLE users ADD COLUMN IF NOT EXISTS assinatura_status text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS assinatura_expira_em timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS cancelar_no_fim boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin boolean NOT NULL DEFAULT false;

-- Concursos alvo do usuário
CREATE TABLE IF NOT EXISTS concursos (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  nome           text NOT NULL,
  banca          text,
  orgao          text,
  cargo          text,
  tempo_prova_min integer,
  edital_text    text,
  criado_em      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_concursos_user ON concursos(user_id);

-- Matérias do concurso (com peso/quantidade de questões no edital)
CREATE TABLE IF NOT EXISTS materias (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  concurso_id uuid NOT NULL REFERENCES concursos(id) ON DELETE CASCADE,
  nome        text NOT NULL,
  peso_pct    numeric(5,2),
  qtd_questoes integer,
  UNIQUE (concurso_id, nome)
);
CREATE INDEX IF NOT EXISTS idx_materias_concurso ON materias(concurso_id);

-- Formato de resposta da questão: múltipla escolha A-E ou certo/errado C-E.
-- No certo/errado, alt_a="Certo" e alt_b="Errado" por convenção.
ALTER TABLE questoes ADD COLUMN IF NOT EXISTS formato text NOT NULL DEFAULT 'multipla';
ALTER TABLE questoes DROP CONSTRAINT IF EXISTS questoes_gabarito_check;
ALTER TABLE questoes ADD CONSTRAINT questoes_gabarito_check
  CHECK (gabarito IN ('A','B','C','D','E','X'));
ALTER TABLE questoes DROP CONSTRAINT IF EXISTS questoes_formato_check;
ALTER TABLE questoes ADD CONSTRAINT questoes_formato_check
  CHECK (formato IN ('multipla', 'certo_errado'));

-- Banco de questões (upload de provas antigas + cadastro manual)
CREATE TABLE IF NOT EXISTS questoes (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  concurso_id uuid REFERENCES concursos(id) ON DELETE SET NULL,
  materia     text NOT NULL DEFAULT 'Geral',
  enunciado   text NOT NULL,
  alt_a       text NOT NULL,
  alt_b       text NOT NULL,
  alt_c       text,
  alt_d       text,
  alt_e       text,
  gabarito    char(1) NOT NULL CHECK (gabarito IN ('A','B','C','D','E','X')),
  formato     text NOT NULL DEFAULT 'multipla' CHECK (formato IN ('multipla', 'certo_errado')),
  comentario  text,
  fonte       text,               -- ex.: "TRT-SP 2022 - Q12"
  criado_em   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_questoes_user ON questoes(user_id);
CREATE INDEX IF NOT EXISTS idx_questoes_materia ON questoes(user_id, materia);

-- Simulados gerados
CREATE TABLE IF NOT EXISTS simulados (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  concurso_id uuid REFERENCES concursos(id) ON DELETE SET NULL,
  titulo      text NOT NULL,
  tempo_min   integer NOT NULL DEFAULT 60,
  status      text NOT NULL DEFAULT 'pendente', -- pendente | em_andamento | concluido
  criado_em   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_simulados_user ON simulados(user_id);

CREATE TABLE IF NOT EXISTS simulado_questoes (
  simulado_id uuid NOT NULL REFERENCES simulados(id) ON DELETE CASCADE,
  questao_id  uuid NOT NULL REFERENCES questoes(id) ON DELETE CASCADE,
  ordem       integer NOT NULL,
  PRIMARY KEY (simulado_id, questao_id)
);

-- Tentativas (correção automática gera o resultado)
CREATE TABLE IF NOT EXISTS tentativas (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  simulado_id  uuid NOT NULL REFERENCES simulados(id) ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  iniciada_em  timestamptz NOT NULL DEFAULT now(),
  entregue_em  timestamptz,
  acertos      integer NOT NULL DEFAULT 0,
  erros        integer NOT NULL DEFAULT 0,
  brancos      integer NOT NULL DEFAULT 0,
  nota         numeric(5,2) NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_tentativas_user ON tentativas(user_id);

CREATE TABLE IF NOT EXISTS tentativa_respostas (
  tentativa_id uuid NOT NULL REFERENCES tentativas(id) ON DELETE CASCADE,
  questao_id   uuid NOT NULL REFERENCES questoes(id) ON DELETE CASCADE,
  resposta     char(1),          -- NULL = em branco
  correta      boolean NOT NULL,
  PRIMARY KEY (tentativa_id, questao_id)
);

-- Revisão espaçada (Fase 3 — preparado desde já)
CREATE TABLE IF NOT EXISTS revisoes (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  questao_id   uuid NOT NULL REFERENCES questoes(id) ON DELETE CASCADE,
  proxima_em   timestamptz NOT NULL DEFAULT now(),
  intervalo_dias integer NOT NULL DEFAULT 0,
  UNIQUE (user_id, questao_id)
);
CREATE INDEX IF NOT EXISTS idx_revisoes_user ON revisoes(user_id, proxima_em);

-- Tempo gasto em cada questão (alimenta a Autópsia do Erro)
ALTER TABLE tentativa_respostas ADD COLUMN IF NOT EXISTS tempo_segundos integer;

-- Autópsia do Erro: causa do erro classificada com o usuário.
-- categoria = escolha final do usuário (NULL até confirmar);
-- sugestao_ia/justificativa = diagnóstico automático prévio.
CREATE TABLE IF NOT EXISTS autopsias_erro (
  tentativa_id  uuid NOT NULL REFERENCES tentativas(id) ON DELETE CASCADE,
  questao_id    uuid NOT NULL REFERENCES questoes(id) ON DELETE CASCADE,
  categoria     text CHECK (categoria IN ('atencao', 'conhecimento', 'interpretacao', 'tempo')),
  sugestao_ia   text CHECK (sugestao_ia IN ('atencao', 'conhecimento', 'interpretacao', 'tempo')),
  justificativa text,
  -- Autorrelato estruturado do aluno (diferenciação da causa):
  -- sabia o conteúdo? percebeu o comando? estava corrido? (NULL = não respondeu)
  sabia_conteudo   boolean,
  percebeu_comando boolean,
  estava_corrido   boolean,
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tentativa_id, questao_id)
);
ALTER TABLE autopsias_erro ADD COLUMN IF NOT EXISTS sabia_conteudo boolean;
ALTER TABLE autopsias_erro ADD COLUMN IF NOT EXISTS percebeu_comando boolean;
ALTER TABLE autopsias_erro ADD COLUMN IF NOT EXISTS estava_corrido boolean;
CREATE INDEX IF NOT EXISTS idx_autopsias_tentativa ON autopsias_erro(tentativa_id);

-- Resolução comentada + direção de estudo geradas por IA (cache por
-- questão/tentativa; categoria = causa da autópsia usada na geração).
CREATE TABLE IF NOT EXISTS resolucoes (
  tentativa_id  uuid NOT NULL REFERENCES tentativas(id) ON DELETE CASCADE,
  questao_id    uuid NOT NULL REFERENCES questoes(id) ON DELETE CASCADE,
  categoria     text CHECK (categoria IN ('atencao', 'conhecimento', 'interpretacao', 'tempo')),
  conteudo      jsonb NOT NULL,
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tentativa_id, questao_id)
);
CREATE INDEX IF NOT EXISTS idx_resolucoes_tentativa ON resolucoes(tentativa_id);

-- Confirmação de e-mail: NULL = ainda não confirmou. (Contas existentes
-- na migração inicial foram marcadas como confirmadas uma única vez.)
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_confirmado_em timestamptz;

-- Tokens de e-mail (confirmação/recuperação) — guardamos só o hash.
CREATE TABLE IF NOT EXISTS email_tokens (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tipo        text NOT NULL CHECK (tipo IN ('confirmacao', 'recuperacao')),
  token_hash  text NOT NULL,
  expira_em   timestamptz NOT NULL,
  usado_em    timestamptz,
  criado_em   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_email_tokens_hash ON email_tokens(token_hash, tipo);
CREATE INDEX IF NOT EXISTS idx_email_tokens_user ON email_tokens(user_id, tipo, criado_em DESC);

-- Leads do quiz de campanha (/quiz, tráfego Meta Ads) — captura fora do
-- produto: nome/WhatsApp + diagnóstico (autópsia) + UTMs.
-- O e-mail é legado de formulários antigos e não é mais coletado.
-- Não cria conta: só vira usuário se a pessoa se cadastrar depois.
CREATE TABLE IF NOT EXISTS leads_quiz (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome              text NOT NULL,
  email             text,
  whatsapp          text,
  celular_normalizado text,
  perfil            text NOT NULL DEFAULT '',
  grupo_concurso    text NOT NULL DEFAULT '',
  causa_dominante   text NOT NULL DEFAULT '',
  causa_secundaria  text,
  placar            jsonb NOT NULL DEFAULT '{}'::jsonb,
  respostas         jsonb NOT NULL DEFAULT '{}'::jsonb,
  utm_source        text NOT NULL DEFAULT '',
  utm_medium        text NOT NULL DEFAULT '',
  utm_campaign      text NOT NULL DEFAULT '',
  utm_content       text NOT NULL DEFAULT '',
  utm_term          text NOT NULL DEFAULT '',
  fbclid            text NOT NULL DEFAULT '',
  origem            text NOT NULL DEFAULT 'quiz',
  consentimento     boolean NOT NULL DEFAULT false,
  criado_em         timestamptz NOT NULL DEFAULT now(),
  atualizado_em     timestamptz NOT NULL DEFAULT now()
);
-- O WhatsApp normalizado é a chave atual do lead. E-mails antigos ficam
-- apenas como compatibilidade e não participam mais da captura/upsert.
ALTER TABLE leads_quiz ALTER COLUMN email DROP NOT NULL;
DELETE FROM leads_quiz a
USING leads_quiz b
WHERE a.celular_normalizado IS NOT NULL
  AND a.celular_normalizado <> ''
  AND a.celular_normalizado = b.celular_normalizado
  AND a.id <> b.id
  AND (a.atualizado_em, a.id) < (b.atualizado_em, b.id);
DROP INDEX IF EXISTS idx_leads_quiz_email;
CREATE UNIQUE INDEX IF NOT EXISTS idx_leads_quiz_email_legado
  ON leads_quiz (lower(email))
  WHERE email IS NOT NULL AND email <> '';
CREATE UNIQUE INDEX IF NOT EXISTS idx_leads_quiz_celular
  ON leads_quiz (celular_normalizado)
  WHERE celular_normalizado IS NOT NULL AND celular_normalizado <> '';
CREATE INDEX IF NOT EXISTS idx_leads_quiz_criado ON leads_quiz (criado_em DESC);
CREATE INDEX IF NOT EXISTS idx_leads_quiz_causa ON leads_quiz (causa_dominante);

-- Qualificação do quiz: prova/concurso alvo informado pelo lead,
-- dificuldade auto-relatada e número de tentativas naquele concurso.
ALTER TABLE leads_quiz ADD COLUMN IF NOT EXISTS concurso_alvo text NOT NULL DEFAULT '';
ALTER TABLE leads_quiz ADD COLUMN IF NOT EXISTS dificuldade text NOT NULL DEFAULT '';
ALTER TABLE leads_quiz ADD COLUMN IF NOT EXISTS tentativas text NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_leads_quiz_concurso ON leads_quiz (concurso_alvo);

-- Uso de IA por usuário (Admin /admin): uma linha por chamada ao provedor.
-- Registra tokens de entrada/saída, modelo, endpoint, cache e custo estimado.
CREATE TABLE IF NOT EXISTS ia_uso (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid REFERENCES users(id) ON DELETE SET NULL,
  simulado_id       uuid REFERENCES simulados(id) ON DELETE SET NULL,
  tentativa_id      uuid REFERENCES tentativas(id) ON DELETE SET NULL,
  questao_id        uuid REFERENCES questoes(id) ON DELETE SET NULL,
  endpoint          text NOT NULL CHECK (endpoint IN ('geracao_questoes', 'autopsia', 'resolucao', 'edital', 'importacao', 'outro')),
  modelo            text,
  tokens_entrada    integer NOT NULL DEFAULT 0 CHECK (tokens_entrada >= 0),
  tokens_saida      integer NOT NULL DEFAULT 0 CHECK (tokens_saida >= 0),
  tokens_total      integer NOT NULL DEFAULT 0 CHECK (tokens_total >= 0),
  custo_usd         numeric(12, 6) NOT NULL DEFAULT 0,
  cache_hit         boolean NOT NULL DEFAULT false,
  sucesso           boolean NOT NULL DEFAULT true,
  materia           text,
  criado_em         timestamptz NOT NULL DEFAULT now()
);
-- Endpoint 'importacao' (extração via IA na importação de provas) — idempotente
ALTER TABLE ia_uso DROP CONSTRAINT IF EXISTS ia_uso_endpoint_check;
ALTER TABLE ia_uso ADD CONSTRAINT ia_uso_endpoint_check
  CHECK (endpoint IN ('geracao_questoes', 'autopsia', 'resolucao', 'edital', 'importacao', 'outro'));
-- Upload fatiado de provas grandes (PDF > limite de ~4,5 MB da plataforma):
-- o cliente manda pedaços base64, o servidor remonta, extrai e apaga.
CREATE TABLE IF NOT EXISTS uploads_temp (
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  upload_id   text NOT NULL,
  parte       integer NOT NULL,
  total       integer NOT NULL,
  dados       text NOT NULL,
  criado_em   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, upload_id, parte)
);
CREATE INDEX IF NOT EXISTS idx_uploads_temp_criado ON uploads_temp (criado_em);
CREATE INDEX IF NOT EXISTS idx_ia_uso_user_criado ON ia_uso (user_id, criado_em DESC);
CREATE INDEX IF NOT EXISTS idx_ia_uso_criado ON ia_uso (criado_em DESC);
CREATE INDEX IF NOT EXISTS idx_ia_uso_endpoint_criado ON ia_uso (endpoint, criado_em DESC);
