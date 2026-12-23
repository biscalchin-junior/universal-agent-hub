// Estrutura do banco. Mudanças futuras só ACRESCENTAM (DS7 regra 12): nunca reescreva eventos.
import type { DatabaseSync } from 'node:sqlite';

/** Um passo de atualização (F-20). Roda dentro da transação de src/db/banco.ts: nunca abra nem feche transação aqui. */
export interface Migracao {
  descricao: string;
  aplicar: (db: DatabaseSync) => void;
}

/**
 * Passos em ordem: o primeiro leva da versão 1 para a 2, o segundo da 2 para a 3, e assim por diante. Passo publicado não
 * muda nem sai; mudança nova entra no fim. Não mexa em ESQUEMA_V1 para mudar tabela que já existe: crie um passo.
 * Recriar tabela que outras referenciam ainda não foi provado (docs/auditoria-f08-f19-f20.md, seção 3).
 */
export const MIGRACOES: readonly Migracao[] = [
  {
    // F-36: o que o Claude Code perguntou ou respondeu na janela aberta pelo vigia. Só o "visto" muda.
    descricao: 'retornos do Claude Code',
    aplicar: (db) => db.exec(`
CREATE TABLE retornos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  projeto_id TEXT NOT NULL REFERENCES projetos(id),
  agente_id TEXT NOT NULL REFERENCES agentes(id),
  tarefa_id TEXT REFERENCES tarefas(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('perguntou','terminou','parou','andamento','permissao','erro','fechou')),
  conteudo TEXT NOT NULL,
  criado_em TEXT NOT NULL,
  visto_em TEXT
) STRICT;
CREATE INDEX retornos_projeto ON retornos (projeto_id, id);
CREATE INDEX retornos_tarefa ON retornos (tarefa_id, id);
CREATE TRIGGER retornos_so_visto BEFORE UPDATE ON retornos
WHEN NEW.id <> OLD.id OR NEW.projeto_id <> OLD.projeto_id OR NEW.agente_id <> OLD.agente_id
  OR NEW.tarefa_id IS NOT OLD.tarefa_id OR NEW.tipo <> OLD.tipo OR NEW.conteudo <> OLD.conteudo
  OR NEW.criado_em <> OLD.criado_em OR OLD.visto_em IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'imutavel'); END;
CREATE TRIGGER retornos_sem_delete BEFORE DELETE ON retornos
BEGIN SELECT RAISE(ABORT, 'imutavel'); END;
`),
  },
  {
    // F-36: tipo "respondeu" (o que o dono respondeu na janela). O CHECK só muda recriando a tabela; ninguém a referencia.
    descricao: 'respostas do dono nos retornos',
    aplicar: (db) => {
      const pecas = db.prepare("SELECT type, sql FROM sqlite_schema WHERE tbl_name = 'retornos' AND sql IS NOT NULL").all() as { type: string; sql: string }[];
      const tabela = pecas.find((p) => p.type === 'table')!.sql;
      db.exec(tabela.replace('CREATE TABLE retornos', 'CREATE TABLE retornos_nova').replace("'fechou')", "'fechou','respondeu')"));
      db.exec('INSERT INTO retornos_nova SELECT * FROM retornos; DROP TABLE retornos; ALTER TABLE retornos_nova RENAME TO retornos');
      for (const p of pecas) if (p.type !== 'table') db.exec(p.sql);
    },
  },
  {
    // F-38: sala proposta por um agente. Tabela à parte: as salas e as travas delas não mudam. Só a decisão do dono a altera.
    descricao: 'salas propostas por agentes',
    aplicar: (db) => db.exec(`
CREATE TABLE salas_propostas (
  id TEXT PRIMARY KEY,
  projeto_id TEXT NOT NULL REFERENCES projetos(id),
  agente_id TEXT NOT NULL REFERENCES agentes(id),
  titulo TEXT NOT NULL,
  resumo TEXT NOT NULL,
  estado TEXT NOT NULL CHECK (estado IN ('pendente','aceita','recusada')),
  motivo TEXT,
  sala_id TEXT UNIQUE REFERENCES salas(id),
  criado_em TEXT NOT NULL,
  decidido_em TEXT,
  CHECK ((estado = 'aceita') = (sala_id IS NOT NULL)),
  CHECK ((estado = 'pendente') = (decidido_em IS NULL))
) STRICT;
CREATE INDEX salas_propostas_projeto ON salas_propostas (projeto_id, estado, criado_em);
CREATE TRIGGER salas_propostas_nasce_pendente BEFORE INSERT ON salas_propostas
WHEN NEW.estado <> 'pendente'
BEGIN SELECT RAISE(ABORT, 'proposta_nasce_pendente'); END;
CREATE TRIGGER salas_propostas_so_decisao BEFORE UPDATE ON salas_propostas
WHEN OLD.estado <> 'pendente' OR NEW.id <> OLD.id OR NEW.projeto_id <> OLD.projeto_id OR NEW.agente_id <> OLD.agente_id
  OR NEW.titulo <> OLD.titulo OR NEW.resumo <> OLD.resumo OR NEW.criado_em <> OLD.criado_em
BEGIN SELECT RAISE(ABORT, 'imutavel'); END;
CREATE TRIGGER salas_propostas_sem_delete BEFORE DELETE ON salas_propostas
BEGIN SELECT RAISE(ABORT, 'imutavel'); END;
`),
  },
  {
    // F-36, Etapa 2: o que o dono responde pelo painel. Uma resposta por retorno, entregue uma vez a um só gancho em espera.
    descricao: 'respostas do dono pelo painel',
    aplicar: (db) => db.exec(`
ALTER TABLE retornos ADD COLUMN janela TEXT;
CREATE INDEX retornos_janela ON retornos (janela, id);
CREATE TRIGGER retornos_janela_fixa BEFORE UPDATE ON retornos
WHEN NEW.janela IS NOT OLD.janela
BEGIN SELECT RAISE(ABORT, 'imutavel'); END;
CREATE TABLE respostas_do_dono (
  retorno_id INTEGER PRIMARY KEY REFERENCES retornos(id),
  texto TEXT NOT NULL,
  criado_em TEXT NOT NULL,
  entregue_em TEXT,
  entregue_a TEXT,
  CHECK ((entregue_em IS NULL) = (entregue_a IS NULL))
) STRICT;
CREATE TRIGGER respostas_do_dono_nasce_pendente BEFORE INSERT ON respostas_do_dono
WHEN NEW.entregue_em IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'resposta_nasce_pendente'); END;
CREATE TRIGGER respostas_do_dono_so_entrega BEFORE UPDATE ON respostas_do_dono
WHEN OLD.entregue_em IS NOT NULL OR NEW.retorno_id <> OLD.retorno_id OR NEW.texto <> OLD.texto OR NEW.criado_em <> OLD.criado_em
BEGIN SELECT RAISE(ABORT, 'imutavel'); END;
CREATE TRIGGER respostas_do_dono_sem_delete BEFORE DELETE ON respostas_do_dono
BEGIN SELECT RAISE(ABORT, 'imutavel'); END;
`),
  },
];

export const ESQUEMA_V1 = `
CREATE TABLE IF NOT EXISTS meta (
  chave TEXT PRIMARY KEY,
  valor TEXT NOT NULL
) STRICT;

-- Histórico só-acréscimo com corrente de impressões digitais (DS6).
CREATE TABLE IF NOT EXISTS eventos (
  seq INTEGER PRIMARY KEY,
  criado_em TEXT NOT NULL,
  ator_tipo TEXT NOT NULL CHECK (ator_tipo IN ('agente','dono','hub','anonimo')),
  ator_id TEXT,
  projeto_id TEXT,
  acao TEXT NOT NULL,
  resultado TEXT NOT NULL CHECK (resultado IN ('ok','recusado','erro')),
  seguranca INTEGER NOT NULL DEFAULT 0 CHECK (seguranca IN (0,1)),
  detalhe TEXT NOT NULL,
  hash_anterior TEXT NOT NULL,
  hash TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS eventos_projeto ON eventos (projeto_id, seq);

CREATE TRIGGER IF NOT EXISTS eventos_sem_update BEFORE UPDATE ON eventos
BEGIN SELECT RAISE(ABORT, 'historico_imutavel'); END;
CREATE TRIGGER IF NOT EXISTS eventos_sem_delete BEFORE DELETE ON eventos
BEGIN SELECT RAISE(ABORT, 'historico_imutavel'); END;
CREATE TRIGGER IF NOT EXISTS eventos_sequencia BEFORE INSERT ON eventos
WHEN NEW.seq <> (SELECT COALESCE(MAX(seq), 0) + 1 FROM eventos)
  OR NEW.hash_anterior <> COALESCE((SELECT hash FROM eventos ORDER BY seq DESC LIMIT 1), '${'0'.repeat(64)}')
BEGIN SELECT RAISE(ABORT, 'corrente_invalida'); END;

-- Reconhecimento assinado de uma quebra da corrente (DS6 regra 7: "aceitar e reancorar").
CREATE TABLE IF NOT EXISTS reancoragens (
  seq_quebra INTEGER PRIMARY KEY,
  hash_encontrado TEXT NOT NULL,
  criado_em TEXT NOT NULL,
  texto_assinado TEXT NOT NULL,
  assinatura TEXT NOT NULL,
  chave_versao INTEGER NOT NULL
) STRICT;
CREATE TRIGGER IF NOT EXISTS reancoragens_sem_update BEFORE UPDATE ON reancoragens
BEGIN SELECT RAISE(ABORT, 'imutavel'); END;
CREATE TRIGGER IF NOT EXISTS reancoragens_sem_delete BEFORE DELETE ON reancoragens
BEGIN SELECT RAISE(ABORT, 'imutavel'); END;

CREATE TABLE IF NOT EXISTS projetos (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  criado_em TEXT NOT NULL,
  arquivado_em TEXT
) STRICT;
CREATE TRIGGER IF NOT EXISTS projetos_sem_delete BEFORE DELETE ON projetos
BEGIN SELECT RAISE(ABORT, 'sem_exclusao'); END;
CREATE TRIGGER IF NOT EXISTS projetos_so_arquiva BEFORE UPDATE ON projetos
WHEN NEW.id <> OLD.id OR NEW.nome <> OLD.nome OR NEW.criado_em <> OLD.criado_em
  OR OLD.arquivado_em IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'projeto_imutavel'); END;

CREATE TABLE IF NOT EXISTS agentes (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  tipo_cliente TEXT NOT NULL,
  criado_em TEXT NOT NULL,
  arquivado_em TEXT
) STRICT;
CREATE TRIGGER IF NOT EXISTS agentes_sem_delete BEFORE DELETE ON agentes
BEGIN SELECT RAISE(ABORT, 'sem_exclusao'); END;
CREATE TRIGGER IF NOT EXISTS agentes_so_arquiva BEFORE UPDATE ON agentes
WHEN NEW.id <> OLD.id OR NEW.nome <> OLD.nome OR NEW.tipo_cliente <> OLD.tipo_cliente
  OR NEW.criado_em <> OLD.criado_em OR OLD.arquivado_em IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'agente_imutavel'); END;

-- Tokens: só o hash (DS4 regra 2; DS5 regra 1).
CREATE TABLE IF NOT EXISTS tokens (
  id TEXT PRIMARY KEY,
  agente_id TEXT NOT NULL REFERENCES agentes(id),
  hash TEXT NOT NULL,
  criado_em TEXT NOT NULL,
  expira_em TEXT NOT NULL,
  antecessor_id TEXT,
  primeiro_uso_em TEXT,
  revogado_em TEXT,
  motivo_revogacao TEXT
) STRICT;
CREATE INDEX IF NOT EXISTS tokens_agente ON tokens (agente_id);
CREATE TRIGGER IF NOT EXISTS tokens_sem_delete BEFORE DELETE ON tokens
BEGIN SELECT RAISE(ABORT, 'sem_exclusao'); END;
CREATE TRIGGER IF NOT EXISTS tokens_imutaveis BEFORE UPDATE ON tokens
WHEN NEW.id <> OLD.id OR NEW.agente_id <> OLD.agente_id OR NEW.hash <> OLD.hash
  OR NEW.criado_em <> OLD.criado_em OR NEW.expira_em > OLD.expira_em
  OR (OLD.revogado_em IS NOT NULL AND (NEW.revogado_em IS NOT OLD.revogado_em))
BEGIN SELECT RAISE(ABORT, 'token_imutavel'); END;

-- Acesso agente x projeto com capacidades fixas (DS4 alternativa B).
CREATE TABLE IF NOT EXISTS acessos (
  agente_id TEXT NOT NULL REFERENCES agentes(id),
  projeto_id TEXT NOT NULL REFERENCES projetos(id),
  ler INTEGER NOT NULL CHECK (ler IN (0,1)),
  enviar_mensagem INTEGER NOT NULL CHECK (enviar_mensagem IN (0,1)),
  pedir_tarefa INTEGER NOT NULL CHECK (pedir_tarefa IN (0,1)),
  executar_tarefa INTEGER NOT NULL CHECK (executar_tarefa IN (0,1)),
  ativo INTEGER NOT NULL CHECK (ativo IN (0,1)),
  atualizado_em TEXT NOT NULL,
  PRIMARY KEY (agente_id, projeto_id)
) STRICT;
CREATE TRIGGER IF NOT EXISTS acessos_sem_delete BEFORE DELETE ON acessos
BEGIN SELECT RAISE(ABORT, 'sem_exclusao'); END;

CREATE TABLE IF NOT EXISTS mensagens (
  id TEXT PRIMARY KEY,
  projeto_id TEXT NOT NULL REFERENCES projetos(id),
  de_agente TEXT NOT NULL REFERENCES agentes(id),
  para_agente TEXT REFERENCES agentes(id),
  tipo TEXT NOT NULL,
  conteudo TEXT NOT NULL,
  resposta_a TEXT,
  criado_em TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS mensagens_projeto ON mensagens (projeto_id, criado_em);
CREATE TRIGGER IF NOT EXISTS mensagens_sem_update BEFORE UPDATE ON mensagens
BEGIN SELECT RAISE(ABORT, 'imutavel'); END;
CREATE TRIGGER IF NOT EXISTS mensagens_sem_delete BEFORE DELETE ON mensagens
BEGIN SELECT RAISE(ABORT, 'imutavel'); END;

CREATE TABLE IF NOT EXISTS leituras (
  mensagem_id TEXT NOT NULL REFERENCES mensagens(id),
  agente_id TEXT NOT NULL REFERENCES agentes(id),
  lida_em TEXT NOT NULL,
  PRIMARY KEY (mensagem_id, agente_id)
) STRICT;
CREATE TRIGGER IF NOT EXISTS leituras_sem_update BEFORE UPDATE ON leituras
BEGIN SELECT RAISE(ABORT, 'imutavel'); END;
CREATE TRIGGER IF NOT EXISTS leituras_sem_delete BEFORE DELETE ON leituras
BEGIN SELECT RAISE(ABORT, 'imutavel'); END;

CREATE TABLE IF NOT EXISTS tarefas (
  id TEXT PRIMARY KEY,
  projeto_id TEXT NOT NULL REFERENCES projetos(id),
  de_agente TEXT NOT NULL REFERENCES agentes(id),
  para_agente TEXT NOT NULL REFERENCES agentes(id),
  titulo TEXT NOT NULL,
  descricao TEXT NOT NULL,
  hash_conteudo TEXT NOT NULL,
  estado TEXT NOT NULL CHECK (estado IN ('proposta','aprovada','recusada','aceita','em_andamento','concluida','bloqueada','cancelada')),
  criado_em TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS tarefas_projeto ON tarefas (projeto_id, criado_em);
CREATE TRIGGER IF NOT EXISTS tarefas_sem_delete BEFORE DELETE ON tarefas
BEGIN SELECT RAISE(ABORT, 'sem_exclusao'); END;
-- Texto congelado (DS3 regra 3): só o estado muda, e só junto com a transição registrada.
CREATE TRIGGER IF NOT EXISTS tarefas_texto_congelado BEFORE UPDATE ON tarefas
WHEN NEW.id <> OLD.id OR NEW.projeto_id <> OLD.projeto_id OR NEW.de_agente <> OLD.de_agente
  OR NEW.para_agente <> OLD.para_agente OR NEW.titulo <> OLD.titulo OR NEW.descricao <> OLD.descricao
  OR NEW.hash_conteudo <> OLD.hash_conteudo OR NEW.criado_em <> OLD.criado_em
BEGIN SELECT RAISE(ABORT, 'tarefa_imutavel'); END;
CREATE TRIGGER IF NOT EXISTS tarefas_estado_com_transicao BEFORE UPDATE OF estado ON tarefas
WHEN NEW.estado <> OLD.estado AND NOT EXISTS (
  SELECT 1 FROM tarefa_transicoes t WHERE t.tarefa_id = NEW.id AND t.de_estado = OLD.estado AND t.para_estado = NEW.estado
    AND t.id = (SELECT MAX(id) FROM tarefa_transicoes WHERE tarefa_id = NEW.id))
BEGIN SELECT RAISE(ABORT, 'estado_sem_transicao'); END;
-- DS3 regra 4: "aprovada" só com registro de aprovação correspondente.
CREATE TRIGGER IF NOT EXISTS tarefas_aprovada_com_aprovacao BEFORE UPDATE OF estado ON tarefas
WHEN NEW.estado = 'aprovada' AND NOT EXISTS (
  SELECT 1 FROM aprovacoes a WHERE a.tarefa_id = NEW.id AND a.decisao = 'aprovar' AND a.hash_conteudo = NEW.hash_conteudo)
BEGIN SELECT RAISE(ABORT, 'aprovacao_ausente'); END;
CREATE TRIGGER IF NOT EXISTS tarefas_nasce_proposta BEFORE INSERT ON tarefas
WHEN NEW.estado <> 'proposta'
BEGIN SELECT RAISE(ABORT, 'tarefa_nasce_proposta'); END;

CREATE TABLE IF NOT EXISTS tarefa_transicoes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tarefa_id TEXT NOT NULL REFERENCES tarefas(id),
  de_estado TEXT NOT NULL,
  para_estado TEXT NOT NULL,
  ator_tipo TEXT NOT NULL CHECK (ator_tipo IN ('agente','dono')),
  ator_id TEXT,
  nota TEXT,
  criado_em TEXT NOT NULL
) STRICT;
CREATE TRIGGER IF NOT EXISTS transicoes_sem_update BEFORE UPDATE ON tarefa_transicoes
BEGIN SELECT RAISE(ABORT, 'imutavel'); END;
CREATE TRIGGER IF NOT EXISTS transicoes_sem_delete BEFORE DELETE ON tarefa_transicoes
BEGIN SELECT RAISE(ABORT, 'imutavel'); END;

CREATE TABLE IF NOT EXISTS aprovacoes (
  id TEXT PRIMARY KEY,
  tarefa_id TEXT NOT NULL REFERENCES tarefas(id),
  decisao TEXT NOT NULL CHECK (decisao IN ('aprovar','recusar')),
  motivo TEXT,
  hash_conteudo TEXT NOT NULL,
  desafio_id TEXT NOT NULL UNIQUE,
  texto_assinado TEXT NOT NULL,
  assinatura TEXT NOT NULL,
  chave_versao INTEGER NOT NULL,
  ponta_seq INTEGER NOT NULL,
  ponta_hash TEXT NOT NULL,
  criado_em TEXT NOT NULL
) STRICT;
CREATE TRIGGER IF NOT EXISTS aprovacoes_sem_update BEFORE UPDATE ON aprovacoes
BEGIN SELECT RAISE(ABORT, 'imutavel'); END;
CREATE TRIGGER IF NOT EXISTS aprovacoes_sem_delete BEFORE DELETE ON aprovacoes
BEGIN SELECT RAISE(ABORT, 'imutavel'); END;

-- Senha que assina (DS3 revista): só a chave pública e o sal. Nunca a senha nem um hash dela.
CREATE TABLE IF NOT EXISTS dono_chaves (
  versao INTEGER PRIMARY KEY,
  chave_publica TEXT NOT NULL,
  sal TEXT NOT NULL,
  iteracoes INTEGER NOT NULL,
  criada_em TEXT NOT NULL,
  substituida_em TEXT
) STRICT;
CREATE TRIGGER IF NOT EXISTS dono_chaves_sem_delete BEFORE DELETE ON dono_chaves
BEGIN SELECT RAISE(ABORT, 'sem_exclusao'); END;
CREATE TRIGGER IF NOT EXISTS dono_chaves_imutaveis BEFORE UPDATE ON dono_chaves
WHEN NEW.chave_publica <> OLD.chave_publica OR NEW.sal <> OLD.sal OR NEW.iteracoes <> OLD.iteracoes
  OR NEW.versao <> OLD.versao OR OLD.substituida_em IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'chave_imutavel'); END;

-- Códigos de recuperação e códigos de acesso: só scrypt (DS5 ajuste 1).
CREATE TABLE IF NOT EXISTS codigos (
  id TEXT PRIMARY KEY,
  tipo TEXT NOT NULL CHECK (tipo IN ('recuperacao','acesso')),
  hash TEXT NOT NULL,
  sal TEXT NOT NULL,
  criado_em TEXT NOT NULL,
  expira_em TEXT,
  usado_em TEXT,
  invalidado_em TEXT
) STRICT;
CREATE TRIGGER IF NOT EXISTS codigos_sem_delete BEFORE DELETE ON codigos
BEGIN SELECT RAISE(ABORT, 'sem_exclusao'); END;

CREATE TABLE IF NOT EXISTS sessoes (
  id_hash TEXT PRIMARY KEY,
  criada_em TEXT NOT NULL,
  ultimo_uso TEXT NOT NULL,
  expira_max TEXT NOT NULL,
  chave_versao INTEGER NOT NULL,
  encerrada_em TEXT
) STRICT;

-- Chave pública de cada sessão do painel (P-6 revista). A senha assina o texto do login, que traz esta chave;
-- a chave da sessão assina as ações. Fica para sempre: as aprovações são reconferidas por esta cadeia.
CREATE TABLE IF NOT EXISTS chaves_sessao (
  id TEXT PRIMARY KEY,
  sessao_hash TEXT NOT NULL UNIQUE,
  chave_publica TEXT NOT NULL,
  texto_login TEXT NOT NULL,
  assinatura_login TEXT NOT NULL,
  chave_versao INTEGER NOT NULL,
  criada_em TEXT NOT NULL
) STRICT;
CREATE TRIGGER IF NOT EXISTS chaves_sessao_sem_update BEFORE UPDATE ON chaves_sessao
BEGIN SELECT RAISE(ABORT, 'imutavel'); END;
CREATE TRIGGER IF NOT EXISTS chaves_sessao_sem_delete BEFORE DELETE ON chaves_sessao
BEGIN SELECT RAISE(ABORT, 'imutavel'); END;

CREATE TABLE IF NOT EXISTS desafios (
  id TEXT PRIMARY KEY,
  tipo TEXT NOT NULL,
  sessao_hash TEXT,
  texto TEXT NOT NULL,
  criado_em TEXT NOT NULL,
  expira_em TEXT NOT NULL,
  usado_em TEXT
) STRICT;

CREATE TABLE IF NOT EXISTS alertas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tipo TEXT NOT NULL,
  texto TEXT NOT NULL,
  criado_em TEXT NOT NULL,
  visto_em TEXT
) STRICT;

CREATE TABLE IF NOT EXISTS chaves_copia (
  id TEXT PRIMARY KEY,
  chave_publica TEXT NOT NULL,
  criada_em TEXT NOT NULL,
  substituida_em TEXT
) STRICT;
CREATE TRIGGER IF NOT EXISTS chaves_copia_sem_delete BEFORE DELETE ON chaves_copia
BEGIN SELECT RAISE(ABORT, 'sem_exclusao'); END;

CREATE TABLE IF NOT EXISTS copias (
  numero INTEGER PRIMARY KEY,
  arquivo TEXT NOT NULL,
  criada_em TEXT NOT NULL,
  impressao_digital TEXT NOT NULL,
  ponta_seq INTEGER NOT NULL,
  ponta_hash TEXT NOT NULL,
  chave_cifra_id TEXT NOT NULL,
  contagens TEXT NOT NULL,
  tamanho INTEGER NOT NULL
) STRICT;
CREATE TRIGGER IF NOT EXISTS copias_sem_update BEFORE UPDATE ON copias
BEGIN SELECT RAISE(ABORT, 'imutavel'); END;
CREATE TRIGGER IF NOT EXISTS copias_sem_delete BEFORE DELETE ON copias
BEGIN SELECT RAISE(ABORT, 'imutavel'); END;

-- Sala de discussão (F-28). Só acrescenta: tabelas novas, nenhuma coluna nova em tabela antiga.
-- A sala muda de estado só junto com a transição registrada; as falas nunca mudam.
CREATE TABLE IF NOT EXISTS salas (
  id TEXT PRIMARY KEY,
  projeto_id TEXT NOT NULL REFERENCES projetos(id),
  titulo TEXT NOT NULL,
  problema TEXT NOT NULL,
  estado TEXT NOT NULL CHECK (estado IN ('discutindo','pausada','sintese_pronta','aguardando_decisao','aprovada','executando','concluida','encerrada','recusada','interrompida','falhou')),
  motivo_estado TEXT,
  max_rodadas INTEGER NOT NULL CHECK (max_rodadas BETWEEN 1 AND 8),
  max_chamadas INTEGER NOT NULL CHECK (max_chamadas >= 1),
  max_caracteres INTEGER NOT NULL CHECK (max_caracteres >= 1),
  chamadas INTEGER NOT NULL DEFAULT 0 CHECK (chamadas >= 0),
  caracteres INTEGER NOT NULL DEFAULT 0 CHECK (caracteres >= 0),
  tarefa_id TEXT REFERENCES tarefas(id),
  criado_em TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS salas_projeto ON salas (projeto_id, criado_em);
CREATE TRIGGER IF NOT EXISTS salas_sem_delete BEFORE DELETE ON salas
BEGIN SELECT RAISE(ABORT, 'sem_exclusao'); END;
CREATE TRIGGER IF NOT EXISTS salas_nasce_discutindo BEFORE INSERT ON salas
WHEN NEW.estado <> 'discutindo'
BEGIN SELECT RAISE(ABORT, 'sala_nasce_discutindo'); END;
CREATE TRIGGER IF NOT EXISTS salas_texto_congelado BEFORE UPDATE ON salas
WHEN NEW.id <> OLD.id OR NEW.projeto_id <> OLD.projeto_id OR NEW.titulo <> OLD.titulo
  OR NEW.problema <> OLD.problema OR NEW.criado_em <> OLD.criado_em
  OR NEW.chamadas < OLD.chamadas OR NEW.caracteres < OLD.caracteres
  OR (OLD.tarefa_id IS NOT NULL AND NEW.tarefa_id IS NOT OLD.tarefa_id)
BEGIN SELECT RAISE(ABORT, 'sala_imutavel'); END;
CREATE TRIGGER IF NOT EXISTS salas_estado_com_transicao BEFORE UPDATE OF estado ON salas
WHEN NEW.estado <> OLD.estado AND NOT EXISTS (
  SELECT 1 FROM sala_transicoes t WHERE t.sala_id = NEW.id AND t.de_estado = OLD.estado AND t.para_estado = NEW.estado
    AND t.id = (SELECT MAX(id) FROM sala_transicoes WHERE sala_id = NEW.id))
BEGIN SELECT RAISE(ABORT, 'estado_sem_transicao'); END;
CREATE TRIGGER IF NOT EXISTS salas_estado_final BEFORE UPDATE OF estado ON salas
WHEN NEW.estado <> OLD.estado AND OLD.estado IN ('encerrada','recusada','concluida','falhou')
BEGIN SELECT RAISE(ABORT, 'sala_finalizada'); END;

CREATE TABLE IF NOT EXISTS sala_transicoes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sala_id TEXT NOT NULL REFERENCES salas(id),
  de_estado TEXT NOT NULL,
  para_estado TEXT NOT NULL,
  ator_tipo TEXT NOT NULL CHECK (ator_tipo IN ('dono','hub')),
  motivo TEXT,
  criado_em TEXT NOT NULL
) STRICT;
CREATE TRIGGER IF NOT EXISTS sala_transicoes_sem_update BEFORE UPDATE ON sala_transicoes
BEGIN SELECT RAISE(ABORT, 'imutavel'); END;
CREATE TRIGGER IF NOT EXISTS sala_transicoes_sem_delete BEFORE DELETE ON sala_transicoes
BEGIN SELECT RAISE(ABORT, 'imutavel'); END;

CREATE TABLE IF NOT EXISTS sala_falas (
  id TEXT PRIMARY KEY,
  sala_id TEXT NOT NULL REFERENCES salas(id),
  ordem INTEGER NOT NULL CHECK (ordem >= 1),
  rodada INTEGER NOT NULL CHECK (rodada >= 0),
  autor TEXT NOT NULL CHECK (autor IN ('openai','claude','dono','sistema')),
  tipo TEXT NOT NULL CHECK (tipo IN ('fala','intervencao','sintese','aviso')),
  posicao TEXT CHECK (posicao IS NULL OR posicao IN ('concorda','concorda_com_ressalvas','discorda','precisa_de_informacao','indefinida')),
  proposta TEXT,
  riscos TEXT NOT NULL DEFAULT '[]',
  conteudo TEXT NOT NULL,
  incompleta INTEGER NOT NULL DEFAULT 0 CHECK (incompleta IN (0,1)),
  modelo TEXT,
  criado_em TEXT NOT NULL,
  UNIQUE (sala_id, ordem)
) STRICT;
CREATE TRIGGER IF NOT EXISTS sala_falas_sem_update BEFORE UPDATE ON sala_falas
BEGIN SELECT RAISE(ABORT, 'imutavel'); END;
CREATE TRIGGER IF NOT EXISTS sala_falas_sem_delete BEFORE DELETE ON sala_falas
BEGIN SELECT RAISE(ABORT, 'imutavel'); END;
`;
