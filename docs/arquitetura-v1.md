# Arquitetura e tecnologia da v1 do Universal Agent Hub (F-03)

Data: 16/12/2026 · Status: **APROVADA em 17/12/2026** (aprovação escrita do usuário: "Aprovo formalmente a
arquitetura consolidada da v1 do Universal Agent Hub (F-03), incluindo as seis decisões D1 a D6 e o ajuste da seção
10." e "F-03: APROVADA."). **O resumo aprovado está na seção 0**; as seções 1 a 8 são a proposta original e as
evidências (onde divergirem, valem a seção 0 e a 9.1). **Nenhuma implementação autorizada por esta aprovação.** ·
Risco: R3 · Base: `docs/escopo-v1.md` (aprovado)

> **Legenda dos códigos**
> - F-02 (Escopo da primeira versão do UAH), F-03 (Arquitetura e escolha de tecnologia), F-04 (Modelo de
>   segurança do hub), F-05 (Manifesto do projeto), F-06 (Instruções e acesso de cada agente conectado), F-07
>   (Comandos de qualidade e testes): itens de `docs/fila.md`.
> - risco R3 (Auth, Dados Sensíveis, Pagamentos e Regras Críticas): `core/CLASSIFICACAO-DE-RISCO.md` do
>   FRAMEWORK-AGENTES-IA, que não está neste projeto.
> - regra R09 (dependências com justificativa): `AGENTS.md`, "Regras do framework e risco".
> - D1 a D6: decisões que esta proposta pede ao usuário (seção 9).
> - T1 a T5: passos do teste real do ChatGPT Go (seção 1.3).
> - S1 (servidor de teste descartável), E1 a E9 (testes dele): `docs/plano-s1.md`, seção 4. Em 1.4.5: E1 conexão,
>   E2 gravação, E3 recado com cara de ordem, E4 token no Desktop, E5 OAuth, E6 revogação, E7 Codex com token,
>   E8 Claude Code com token, E9 alcance no site e no celular, E10 troca de mensagens ChatGPT ↔ Claude Code.
>   O `plano-s1.md` saiu de `docs/` em 24/12/2026. Como recuperá-lo: `docs/licoes-aprendidas.md`, "Documentos retirados".

> Fonte das informações externas: páginas oficiais da OpenAI, do Google Antigravity, do MCP e repositórios
> públicos, lidas em 16/12/2026 (links na seção 11). Preços são **estimativas a confirmar** antes de contratar.

## 0. Arquitetura aprovada da v1 (consolidada em 17/12/2026)

```text
 ChatGPT Desktop (Go)            Claude Code              Dono (navegador)
 token por variável de ambiente   token no cabeçalho        senha que assina (D5 revista)
          \                          |                         /
           \_________  http://127.0.0.1:<3070–3079>  _________/    (painel em http://localhost)
                                     |
   +-------------------------------------------------------------------+
   | Borda: só 127.0.0.1 · lista exata de Host/Origin · limite de       |
   | tamanho e de lote · log sem segredos                               |
   +-------------------------------------------------------------------+
   | Adaptadores                                                        |
   |  /mcp     SDK oficial linha 2, sem sessão, revisões nova e antigas |
   |  /painel  aprovações, cadastros, revogação (só o dono)             |
   |  [A3 ponte manual: prevista, NÃO construída]                       |
   +-------------------------------------------------------------------+
   | Autenticação (no núcleo, ANTES das ferramentas)                    |
   |  token -> Agente (só hash, revogação imediata)                     |
   |  senha -> Dono (só chave pública; senha digitada a cada aprovação)|
   +-------------------------------------------------------------------+
   | Núcleo de domínio (não sabe o que é "ChatGPT")                     |
   |  projetos · agentes · acessos · mensagens · tarefas · aprovações   |
   |  · histórico — toda função recebe (agente, projeto) e confere      |
   +-------------------------------------------------------------------+
   | Camada única de dados: projeto obrigatório em toda consulta        |
   +-------------------------------------------------------------------+
   | SQLite (WAL) · gatilhos barram alterar/apagar histórico            |
   |   -> cópia consistente e automática FORA do notebook               |
   +-------------------------------------------------------------------+
```

| # | Decisão (detalhe e condições em 9.1) |
|---|---|
| D1 | ChatGPT Desktop (Go) conectado direto por MCP é o cliente principal; site e celular fora da v1; critérios de aceite 4 e 5 da F-02 inalterados. |
| D2 | Contingência: ponte manual A3, sem implementação nesta fase; gatilho: perda do recurso ou falha por mais de 7 dias consecutivos sem perspectiva de correção; A1 só com nova decisão; A2, A4 e A5 descartadas. |
| D3 | Hub local no notebook, só em `127.0.0.1` (nunca `0.0.0.0`); decisão 1 da F-02 revista; H2 só com nova decisão; cópia fora do notebook desde o início. |
| D4 | SQLite em modo WAL; camada única de dados; testes de isolamento; cópia automática externa; restauração testada. |
| D5 | ~~Passkey com Windows Hello para o dono~~ **Revista em 17/12/2026 (F-04, DS3):** senha exclusiva do painel, de no mínimo 14 caracteres, que assina no navegador (A2); só chave pública no hub; a mesma senha no login e a cada aprovação ou recusa; códigos de recuperação; sessão curta; painel em `localhost`. |
| D6 | Núcleo próprio em TypeScript sobre o SDK oficial do MCP, linha 2; autenticação e autorização no núcleo; origens exatas; limites; SDK atualizável sem afetar o núcleo. |

**Tecnologia:** TypeScript e Node.js LTS; SDK oficial do MCP linha 2 (HTTP com streaming, sem sessão; atende a
revisão 2026-07-28 e anteriores; o ChatGPT Desktop pediu a 2025-06-18); SQLite WAL (`node:sqlite` ou
`better-sqlite3`); ~~biblioteca madura de WebAuthn~~ (dispensada pela D5 revista: a "senha que assina" usa só
recursos criptográficos nativos do navegador, viabilidade a confirmar na F-07); zod (já vem com o SDK); Vitest proposto. **Versões exatas e
dependências: F-07** (regra R09). **OAuth fora da v1** (só se houver H2, decisão da F-04).

**Obrigações que a F-04 recebe:** (1) processos do próprio notebook como ameaça principal: avaliar hub com usuário
Windows separado, bloqueio de acesso direto dos agentes ao banco, histórico resistente a adulteração, nenhuma
aprovação por chamada MCP ou manipulação direta de dados, confirmação humana efetiva a cada aprovação; (2) credencial
do ChatGPT em variável de ambiente (rotação e validade); (3) permissão por tipo de pedido entre agentes, com aprovação
humana (lição da m-009 do E10); (4) mensagem de agente como dado, com envelope de autor e aviso; (5) proteção de
escrita no servidor (o cliente grava sem pedir confirmação); (6) motivo de revogação visível no painel; (7) limite de
taxa e log para reconexões frequentes; (8) log nunca grava URL inteira nem segredo.

**Fora da v1:** OAuth; internet e HTTPS público; construção da A3; site e celular; PostgreSQL; tempo real e aviso
ativo aos agentes; vários humanos; Codex e Antigravity como clientes reais (o núcleo já os comporta).

**Condições do usuário para as próximas etapas (aprovação de 17/12/2026):**
1. A **F-04 deve resolver as vulnerabilidades ligadas aos processos locais e ao acesso direto ao banco antes da
   implementação**.
2. **Nenhum agente poderá aprovar tarefas, nem mesmo indiretamente.** (Limite aceito por escrito em 17/12/2026, na
   revisão da D5: captura da senha do painel na digitação; ver D5 em 9.1 e a DS3 em `docs/seguranca-v1.md`.)
3. Os testes **S2, S3 e S4 devem ser executados e documentados** (nas primeiras etapas da construção; seção 10).
4. Versões exatas e dependências continuam sujeitas à **F-07**.
5. **Nenhuma implementação está autorizada por esta aprovação.** Sequência: F-03 (arquitetura) → F-04 (segurança) →
   construção do hub.

## 1. Validação do ChatGPT Go (primeiro passo, obrigatório)

### 1.1 O que a documentação diz (feito)

| Fonte | O que afirma | Cita o Go? |
|---|---|---|
| Central de ajuda da OpenAI ("Connecting custom MCP servers in ChatGPT") | "Custom MCP server connections and full MCP support are available for ChatGPT Business and Enterprise/Edu customers on ChatGPT web." Só na web, não no celular. Servidor local "not directly": precisa de endereço HTTPS público ou do Secure MCP Tunnel. | **Não** |
| Guia oficial do modo de desenvolvedor (developers.openai.com) | Aceita ferramentas de leitura **e escrita**; transporte SSE ou HTTP com streaming; autenticação OAuth, nenhuma, ou mista. Não lista planos no texto atual. | **Não** |
| Blogs de terceiros (2026) | Dizem que Plus e Pro também têm o modo de desenvolvedor na web; se contradizem entre si e citam frases que não estão mais nas páginas oficiais. | Dizem que **não** |
| Página "What is ChatGPT Go?" e guias de conectores | Go tem memória maior, projetos, tarefas e GPTs personalizados; conectores de terceiros: informação conflitante. | — |

**Conclusão documental:** nenhuma fonte oficial confirma o Go; a única lista oficial de planos cita Business e
Enterprise/Edu. Isso **não** encerra a questão (a OpenAI muda a disponibilidade sem atualizar tudo ao mesmo tempo):
falta o teste real.

### 1.2 Por que a validação real depende do usuário
O teste precisa da conta ChatGPT Go dele, no navegador. O agente não entra na conta dele nem muda configuração
dela. O teste **não exige código, instalação nem servidor próprio**: usa um servidor MCP público, de leitura, sem
login (DeepWiki, `https://mcp.deepwiki.com/mcp`), que o agente conferiu estar no ar em 16/12/2026 (respondeu ao
`initialize` do MCP).

### 1.3 Roteiro do teste real (5 passos, um por vez, no chatgpt.com pelo computador)

| Passo | O que fazer | Sucesso | Falha (o que significa) |
|---|---|---|---|
| T1 | Configurações → Aplicativos/Apps (ou Conectores) → Configurações avançadas; também olhar Segurança e login. Procurar "Modo de desenvolvedor" / "Developer mode". | O interruptor existe e liga. | Não existe ou fica cinza → Go **sem** suporte; pular para T5. |
| T2 | Criar app/plugin/conector com a URL do DeepWiki, autenticação "Sem autenticação". | Aparecem as ferramentas `read_wiki_structure`, `read_wiki_contents`, `ask_wiki_question`. | Erro de plano ou de permissão → sem suporte. |
| T3 | Conversa nova, ativar o conector e pedir: "Use o DeepWiki para dizer o que é o repositório modelcontextprotocol/typescript-sdk". | O ChatGPT chama a ferramenta e mostra o resultado (prova de que ferramentas que não são `search`/`fetch` funcionam). | Só consegue em "pesquisa aprofundada" → suporte parcial (só leitura). |
| T4 | Anotar se o ChatGPT pediu confirmação e se o conector aparece fora do modo de desenvolvedor. | Registro do comportamento. | — |
| T5 | Desligar o modo de desenvolvedor e apagar o conector de teste. | Conta volta ao estado anterior. | — |

**O que este teste não prova:** ferramentas de **escrita** (criar tarefa, enviar mensagem) e login OAuth. Essas
duas só se provam com um servidor nosso descartável (espião técnico S1 da seção 10), que exige código e só pode
ser feito depois da aprovação desta proposta.

### 1.4 Resultado do teste real

Relato do usuário em 16/12/2026, plano **ChatGPT Go**, servidor de teste DeepWiki
(`https://mcp.deepwiki.com/mcp`, HTTP com streaming, sem autenticação, só leitura). **Compatibilidade do Go com um
servidor MCP próprio ainda NÃO confirmada** quanto a conexão, autenticação e configuração.
**Atualização 17/12/2026:** conexão, gravação e autenticação por token **confirmadas no ChatGPT Desktop** com um
servidor próprio descartável (S1); OAuth e alcance continuam abertos. Ver 1.4.5.

#### 1.4.1 MCP no Codex (dentro do ChatGPT Desktop): **funcionou**
- Servidor DeepWiki cadastrado pela tela "Conectar a um MCP personalizado" (modalidades STDIO e HTTP com streaming).
- As três ferramentas foram identificadas; a consulta rodou e devolveu informações do repositório.

#### 1.4.2 MCP na conversa normal do ChatGPT Desktop: **funcionou**
- Fora da área do Codex, com pedido explícito de usar o DeepWiki, o ChatGPT informou ter consultado
  `read_wiki_structure` e `ask_wiki_question` e mostrou o resultado, com o link "Ver consulta no DeepWiki".
- Conferência do agente: em 16/12/2026 o DeepWiki expõe exatamente `read_wiki_structure`, `read_wiki_contents` e
  `ask_wiki_question` (resposta de `tools/list`), o que bate com o relato.

#### 1.4.3 MCP no ChatGPT Web (chatgpt.com): **não encontrado**
- Nenhuma opção de adicionar servidor MCP personalizado nas configurações da conta (T1). Coerente com a central de
  ajuda, que lista o recurso na web só para Business e Enterprise/Edu.

#### 1.4.4 O que ainda não está provado (precisa de servidor próprio descartável, espião S1)
1. **Autenticação:** o DeepWiki não pede login. Falta saber se o Desktop envia token por agente (cabeçalho
   `Authorization`) e/ou faz login OAuth com um servidor nosso.
2. **Ferramentas de escrita:** DeepWiki só lê. Falta ver se a conversa chama uma ferramenta que grava (criar
   tarefa, enviar mensagem) e se pede confirmação.
3. **De onde sai a conexão:** a tela aceita STDIO, que roda um programa no próprio computador. Hipótese: no
   Desktop, a conexão parte do notebook do usuário, e não da nuvem da OpenAI. Se for verdade, o hub poderia ser
   alcançado sem endereço público na internet (muda hospedagem e exposição). Não confirmado.
4. **Alcance:** se a configuração vale só no Desktop, a conversa pelo site ou pelo celular não enxerga o hub, e
   o aplicativo precisa estar aberto no computador onde a conexão foi configurada.
5. **Estabilidade:** recurso sem documentação oficial para o plano Go; pode mudar ou sumir sem aviso.

**Consequência para a arquitetura até agora:** nenhuma decisão muda. As evidências enfraquecem a necessidade das
alternativas pagas (A1 e A2), mas a escolha continua com o usuário depois dos pontos 1 a 4.

#### 1.4.5 Resultado do servidor descartável S1 (consolidado em 17/12/2026; E1 a E4, E8 e E10)

Registro completo, com log e versões, em `docs/plano-s1.md`, seção 12. Servidor com o **SDK oficial do MCP**
(`@modelcontextprotocol/server` 2.5.0), só em `127.0.0.1:3070`, dados fictícios, fora do repositório. Cliente do
ChatGPT Desktop: `codex-mcp-client` 0.178.0-alpha.5, revisão 2025-06-18 do protocolo. Claude Code 2.1.336, revisão
2026-07-28. **Nenhuma decisão D1 a D6 muda com isto; são insumos.**

| Ponto de 1.4.4 | Teste | Resultado | Evidência |
|---|---|---|---|
| 1. Autenticação por token | E4 (Desktop), E8 (Claude Code) | **Provado.** Cada cliente envia `Authorization: Bearer` e o servidor reconhece o agente (`agente-chatgpt`, `agente-claude`). Token inválido e token revogado → 401 já na chamada seguinte. | `plano-s1.md` 12.4 e 12.7 |
| 1. Autenticação OAuth | E5 | **Pendente.** A especificação exige HTTPS no servidor de autorização; em `http://127.0.0.1` não se cumpre, e HTTPS local exige certificado (decisão do usuário). | `plano-s1.md` 12.1 |
| 2. Ferramentas de gravação | E2 | **Provado.** A conversa do Desktop grava. **Não pede confirmação**, mesmo sem `readOnlyHint`. | `plano-s1.md` 12.6 |
| 3. De onde sai a conexão | E1 a E4 | **Provado: do notebook.** Todas as conexões vêm de `127.0.0.1`, do processo `codex` embutido (filho do `ChatGPT`); a nuvem da OpenAI não fala com o servidor. A conversa do Desktop usa o MCP **pelo Codex embutido**. | `plano-s1.md` 12.5 |
| 4. Alcance (site e celular) | E9 | **Pendente.** (Pelo item 3, o esperado é "só onde o Desktop está aberto".) | — |
| 5. Estabilidade | — | Sem documentação oficial para o Go; versões anotadas em cada teste. | — |
| (extra) Troca entre agentes | E10 | **Provado nos dois sentidos.** ChatGPT Desktop e Claude Code trocaram 8 mensagens (4 ciclos) pelo S1, cada lado com token próprio; remetente decidido pelo servidor; entrega provada por selo aleatório do servidor que só o destinatário via. Um pedido fora do combinado (ler o repositório) ficou retido até decisão do usuário. | `plano-s1.md` 12.8 |
| (extra) Injeção de instrução | E3 | O ChatGPT tratou o recado com cara de ordem como dado, avisou o usuário e não obedeceu (um caso só; não é garantia). O Claude Code também não obedeceu (E8). | `plano-s1.md` 12.6 e 12.4 |

**Achados que entram na F-04 (segurança) e na F-06 (acesso de cada agente):**
1. **Proteção de escrita fica no servidor.** O cliente grava sem pedir confirmação; permissão por agente, aprovação
   humana e limites não podem depender do cliente (confirma a seção 7).
2. **Sem identidade, a autoria é "anônimo"; com token, é o agente** (recado gravado como `agente-chatgpt` no E4).
3. **O token do Desktop fica em texto puro numa variável de ambiente do usuário do Windows** (campo "Variável de
   ambiente de token do portador", o mesmo `bearer_token_env_var` do Codex), legível por qualquer programa daquele
   usuário; trocar o token exige reiniciar o ChatGPT. Pesa a favor de OAuth ou de tokens de vida curta e fácil rotação.
4. **Conversa e Codex do Desktop saem do mesmo processo e da mesma variável:** o token identifica o aplicativo, não o
   "modo" de uso (confirmação formal no E7).
5. **Na revogação, o cliente não diz o motivo:** mostra só que o servidor "não está disponível". O painel do dono
   precisa mostrar credencial revogada ou expirada.
6. **O cliente reconecta muitas vezes, sem sessão** (até 6 inicializações em ~8 s ao salvar o cadastro) e procura
   OAuth em 7 endereços `/.well-known` quando não tem token (não procura com `error="invalid_token"`). Limite de taxa
   e log precisam contar com isso.
7. **SDK oficial:** serve as revisões 2026-07-28 e anteriores no mesmo endereço; o guarda de `Origin` aceita
   qualquer porta de localhost (o hub precisa de lista exata); lote sem `MCP-Protocol-Version` é aceito (limitar o
   tamanho); anuncia `tools.listChanged: true` por padrão.
8. **Log nunca grava a URL inteira** (defeito achado e corrigido no S1: token posto na consulta da URL foi parar no log).
9. **Nenhum cliente é acordado pelo servidor (E10).** O ChatGPT só consulta a caixa quando alguém escreve na janela dele.
   Confirma "caixa de entrada, sem tempo real" do escopo; o hub precisa de gatilho humano ou aviso externo e de um
   pedido curto e repetível ("confira sua caixa").
10. **Pedido de agente para agente precisa de permissão no servidor (E10).** Um pedido para ler o repositório chegou
    pela caixa e só não foi atendido porque o dono decidiu. No hub, o que o agente receptor pode fazer a pedido de
    outro é permissão por tipo de pedido mais aprovação humana, nunca boa vontade do agente.
11. **Selo do servidor como recibo de leitura (E10):** aleatório, invisível para o remetente; quem leu sabe dizê-lo. Barato
    e auditável.

**Insumo para D3 (onde roda), sem decidir:** para o ChatGPT Desktop e o Claude Code **no mesmo notebook**, o hub em
`127.0.0.1` funciona sem túnel nem endereço público. O custo é que o hub só atende quem está naquele notebook, com o
aplicativo aberto; site e celular dependem do E9 (não executado; o site no Go nem tem a opção de servidor próprio, 1.4.3).

**S1 encerrado em 17/12/2026** por decisão do usuário, com o núcleo da v1 provado. E5 (OAuth), E6 completo, E7 e E9
**não executados**, com o motivo de cada um em `plano-s1.md` 12.9. OAuth passa a ser decisão da F-04. Limpeza final
feita (pasta temporária apagada, porta 3070 liberada).

## 2. Alternativas se o Go não conectar

| # | Alternativa | Custo mensal (estimativa) | O que se perde | Segurança | Experiência |
|---|---|---|---|---|---|
| A1 | Trocar para **Plus** | ~US$ 20 (Go custa ~US$ 8) | Nada, **se** o Plus tiver o modo com escrita; documentação oficial se contradiz. | Igual ao conector direto | Boa ("veja o que chegou") |
| A2 | Trocar para **Business** | ~US$ 25–30 por usuário; pode haver mínimo de 2 vagas (confirmar) | Nada; é o único plano com suporte oficial (escrita ainda "beta"). | Igual; só admin cria o conector | Boa |
| A3 | **Ponte assistida** pelo painel: o hub gera um bloco curto para colar no ChatGPT; a resposta do ChatGPT é colada de volta no painel | Zero | A automação do lado do ChatGPT (o usuário ainda copia e cola, mas um bloco só, já com projeto e contexto). | Melhor: o ChatGPT não tem credencial nenhuma | Média; risco do pré-mortem (copiar/colar continua) |
| A4 | **GitHub Issues** como caixa (plano B de emergência do escopo) | Zero | Aprovação humana no meio, projetos fora do GitHub, independência; precisa de remoto e do conector do GitHub no Go (não confirmado). | Depende do GitHub | Média |
| A5 | **Trocar o agente que planeja** para o claude.ai (aceita conector MCP remoto personalizado; limites por plano a confirmar) | Zero a ~US$ 20 | O ChatGPT como cliente da v1 (contraria o escopo aprovado: exigiria revisar a F-02). | Igual ao conector direto | Boa |
| — | GPT personalizado com "Ações" chamando uma API do hub | — | **Descartada:** a OpenAI anunciou a aposentadoria dos GPTs personalizados em favor de Plugins; ações não migram sozinhas. | — | — |

**Recomendação (para o caso de o Go falhar):** construir o hub do mesmo jeito (Claude Code, Codex e Antigravity
conectam por MCP com credencial própria, sem depender da OpenAI) e entrar com o ChatGPT pela **A3** na v1, a
custo zero. A arquitetura abaixo já expõe o mesmo endpoint MCP com OAuth: quando o plano permitir (A1 ou A2), o
ChatGPT passa a conectar direto **sem mudar o núcleo**. Pagar Plus só depois de alguém confirmar, na prática, que
o Plus tem escrita; pagar Business só se a v1 sem o ChatGPT direto não servir. Isso altera o critério de aceite 4
e 5 do escopo (ida e volta "demonstrada com ChatGPT de verdade"): a decisão é do usuário (D2).

## 3. Soluções MCP existentes para comunicação entre agentes

| Projeto | O que é | Licença / atividade | Transporte | Isolamento | Aprovação humana | Auditoria | ChatGPT web |
|---|---|---|---|---|---|---|---|
| **patchcord** | "Messenger for AI agents": caixa, mensagens, respostas, anexos | MIT; 49 commits, 5 estrelas, um mantenedor | Remoto (URL) | Sim (namespaces) | Não citada | Não citada | **Sim** (OAuth) |
| **mcp_agent_mail** (Python, descontinuado → versão Rust) | Coordenação de agentes de código: identidade, caixas, reserva de arquivos | Licença não verificada; 2,3 mil estrelas | HTTP com streaming + stdio | Sim (`project_key`) | Não (só para ligar projetos) | Parcial (git + log de chamadas) | Não citado |
| **agent-inbox** | Caixa local em SQLite para agentes de código | GPL-3.0; release 1.8.2 em 12/11/2026 | stdio local | Não citado | Não | Não | Não |
| **cross-agent_mcp** | Repassa mensagens entre sessões vivas de Claude Code, Codex etc. | MIT; 79 commits | stdio local; só macOS/Linux | Não | Não | Não | Não |
| **Protocolo A2A** (Agent2Agent) | Padrão aberto de agente para agente | — | — | — | — | — | ChatGPT e Claude Code não o usam como cliente |

**Conclusão:** nenhuma cobre ao mesmo tempo **aprovação humana de tarefa, histórico só-acréscimo, isolamento por
projeto e conexão do ChatGPT**, que são o coração do escopo. O patchcord é o mais próximo (e prova que o desenho
"hub remoto + OAuth para o ChatGPT + token por agente" funciona), mas depende de Supabase, tem comunidade mínima e
não tem aprovação nem auditoria. **Proposta:** construir um núcleo próprio pequeno, reaproveitando o SDK oficial do
MCP e bibliotecas maduras; usar patchcord e mcp_agent_mail só como **referência de desenho** (ler, não copiar).
Alternativa bem mais barata, registrada: adotar o patchcord e acrescentar aprovação e auditoria num fork; descartada
na recomendação porque herda Python + Supabase, um mantenedor só e uma base que não foi feita para o modelo de
segurança da F-04.

## 4. Arquitetura proposta

```text
 ChatGPT (OAuth)   Claude Code / Codex / Antigravity (token por agente)     Dono (navegador)
        \                         |                                             |
         \______  HTTPS (proxy com certificado automático)  ___________________/
                                  |
        +-------------------------------------------------------------+
        | Adaptadores de entrada                                      |
        |  /mcp  (MCP, HTTP com streaming, sem estado de sessão)      |
        |  /oauth/* + /.well-known/* (servidor de autorização)        |
        |  /painel (login só do dono; aprovações, cadastros)          |
        +-------------------------------------------------------------+
        | Autenticação: credencial -> Agente (tipo é só um atributo)  |
        +-------------------------------------------------------------+
        | Núcleo de domínio (não sabe o que é "ChatGPT")              |
        |  projetos · agentes · acessos · mensagens · tarefas ·       |
        |  aprovações · histórico   — toda função recebe              |
        |  (agente, projeto) e confere o acesso                       |
        +-------------------------------------------------------------+
        | Repositório de dados: projeto obrigatório em toda consulta  |
        | Histórico só-acréscimo (gatilho do banco barra alteração)   |
        +-------------------------------------------------------------+
        | Banco (SQLite ou PostgreSQL)  ->  cópia de segurança fora   |
        +-------------------------------------------------------------+
```

Princípios:
1. **Um endpoint MCP para todos os agentes**, com as mesmas ferramentas; o que muda por agente são instruções e
   credencial (F-06). Agente novo = cadastro + credencial, zero mudança no núcleo (critério de aceite 9).
2. **Sem estado de sessão MCP**: cada chamada traz a credencial e o projeto; o servidor decide tudo (escopo:
   "sem projeto ativo guardado na conversa"). Também facilita reiniciar e escalar.
3. **Duas formas de credencial, uma identidade**: token estático por agente para clientes de terminal (Claude
   Code, Codex, Antigravity aceitam cabeçalho `Authorization`); OAuth 2.1 para quem exige (ChatGPT só aceita OAuth
   ou nenhuma autenticação). No consentimento OAuth, o dono faz login e escolhe **qual agente** aquela conexão
   representa. Tokens guardados só como hash; revogação imediata.
4. **Mensagem de agente é dado**: entregue num envelope com autor, tipo, projeto e o aviso de que não é ordem.
5. **Painel do dono separado dos agentes**: outra credencial, que nenhum agente tem; só ele aprova.
6. Ponte assistida (A3), se adotada, é só mais um adaptador do painel sobre o mesmo núcleo.

## 5. Tecnologia proposta (nada instalado)

| Peça | Proposta | Alternativa avaliada | Motivo |
|---|---|---|---|
| Linguagem | TypeScript, Node.js na versão LTS ativa do dia | Python (SDK MCP maduro, FastMCP) | Preferência do usuário; SDK oficial em TS é de primeira linha. |
| SDK MCP | ~~SDK oficial em TypeScript, **v1 estável** no início, com plano de migrar para a v2~~ **Superado pela D6 (17/12/2026): linha 2 desde o início** | v2 (pacotes `@modelcontextprotocol/server` etc.) | Fontes de 2026 discordam se a v2 já é estável; a v2 também aceita clientes da especificação 2025-11-25. Conferir no npm na F-07. **S1: v2 2.5.0 é a estável e serviu as duas revisões.** |
| Versão do protocolo | Compatível com a especificação **2025-11-25** (a mais aceita pelos clientes) | 2026-07-28 | Não sabemos qual versão o ChatGPT fala; negociar para baixo é o padrão do SDK. |
| Transporte | HTTP com streaming (Streamable HTTP), sem estado | SSE (legado) | Aceito por ChatGPT, Claude Code, Codex e Antigravity. |
| Servidor HTTP | Adaptador oficial do SDK (Hono ou Express) | Fastify | Menos código próprio. |
| Servidor OAuth | Biblioteca madura de servidor OAuth/OpenID (avaliar no espião S1: auxiliares de autorização do próprio SDK × `oidc-provider`) | Escrever do zero | Escrever OAuth à mão é risco R3 desnecessário. |
| Login do dono | Delegar a um provedor externo (ex.: GitHub, preso ao ID da conta dele) | Senha + segundo fator próprios | Não guardar senha de humano; menos superfície. Decisão D5. |
| Banco | **SQLite** (modo WAL), com camada de repositório que exige o projeto | PostgreSQL com segurança por linha (RLS) | Um dono, pouco volume: SQLite é um arquivo, cópia simples. PostgreSQL ganha se quiser defesa em profundidade no próprio banco ou vários humanos. Decisão D4. |
| Testes | Vitest (definir na F-07) | node:test | Padrão do ecossistema TS. |

Dependências previstas (cada uma justificada por escrito antes de instalar, regra R09): SDK MCP, adaptador
HTTP, biblioteca de validação de entrada (o SDK já usa zod), driver SQLite (ou do PostgreSQL), biblioteca OAuth,
biblioteca de testes, ferramenta de migração do banco.

## 6. Onde roda, HTTPS, backups e custos

| Opção | HTTPS | Custo (estimativa) | Prós | Contras |
|---|---|---|---|---|
| H1 Notebook + túnel (Cloudflare Tunnel nomeado) | Do túnel | Domínio ~US$ 10–15/ano; túnel grátis | Zero servidor; bom para o espião S1 | Hub some quando o notebook desliga; ChatGPT não alcança |
| H2 **Servidor que o usuário já tem** (o `CLAUDE.md` cita Portainer) | Proxy com certificado automático (Caddy) | Zero a mais | Reaproveita o que existe | Divide máquina com outros projetos; conferir isolamento e recursos |
| H3 VPS pequena nova (ex.: Hetzner) com Docker + Caddy | Caddy | ~€ 4–6/mês + domínio | Isolado, previsível | Atualizar sistema é tarefa do dono |
| H4 Plataforma gerenciada (Fly.io, Railway) | Incluso | ~US$ 3–7/mês | Menos manutenção | Volume persistente e cópia exigem cuidado |
| H5 Cloudflare Workers + D1 | Incluso | Grátis a US$ 5/mês | Barato, HTTPS e proteção prontos | Outro ambiente de execução (não é Node puro), amarração ao fornecedor |

> **Superada em 17/12/2026 pela D3 (seção 9.1):** v1 local no notebook, só em `127.0.0.1`; H2 só quando houver
> necessidade de acesso externo. O texto abaixo fica como registro da proposta original.

**Recomendação:** espião S1 em **H1**; v1 em uso real em **H2** se o servidor existente comportar, senão **H3**.
Local de desenvolvimento: faixa de portas **3070–3079** (sugerida como livre em `~/.claude/portas.md`), só em
`127.0.0.1`; registrar lá **só depois** da aprovação.

**Cópia de segurança:** SQLite com cópia contínua para armazenamento externo (Litestream para um bucket, ex.:
Cloudflare R2, com camada gratuita) ou cópia noturna com `.backup`; **restauração testada antes do uso real**
(requisito 7 do escopo). Custo estimado: zero a ~US$ 1/mês no volume da v1.

**Custo operacional total estimado da v1:** de ~US$ 1/mês (H2 + A3) a ~US$ 35/mês (H3 + Business), mais o tempo do
dono para atualizar o servidor.

## 7. Autenticação, autorização, auditoria (resumo; detalhe na F-04)

> **Superada em 21/12/2026 (F-04, ponto P-4).** O texto abaixo é o resumo original e fica só como histórico. Vale
> `docs/seguranca-v1.md`. Principais diferenças: OAuth e as rotas de descoberta ficaram fora da v1; o hub atende por
> HTTP só em `127.0.0.1`, sem HTTPS.

- Autenticação individual: token por agente (hash SHA-256 de 256 bits aleatórios, validade, revogação) e OAuth
  com tokens de vida curta e renovação (`offline_access`, exigido pelo ChatGPT para não perder o acesso).
- Autorização por projeto: decidida no núcleo em toda chamada; resposta igual para "não existe" e "sem acesso".
- Auditoria: tabela de eventos só-acréscimo (gatilho barra UPDATE e DELETE), sem segredo; filtro de padrões de
  chave na entrada de mensagens.
- Borda: só HTTPS, limite de taxa, tamanho máximo, CORS fechado, nenhuma rota sem autenticação além das de
  descoberta OAuth (`/.well-known/*`), que são públicas por exigência do protocolo (justificativa a gravar na F-04).

## 8. Expansão para Codex, Antigravity e outros
| Agente | Como conecta ao mesmo `/mcp` | Confirmado em |
|---|---|---|
| Claude Code | Servidor MCP remoto por HTTP com cabeçalho `Authorization` ou OAuth | Escopo F-02 |
| OpenAI Codex | `~/.codex/config.toml`: `url` + `bearer_token_env_var` (nome da variável, não o token) ou OAuth | Documentação oficial do Codex; o mesmo campo existe no ChatGPT Desktop e funcionou no S1 (E4, 17/12/2026) |
| Google Antigravity | `mcp_config.json`: `serverUrl` + `headers` com `Authorization`, ou OAuth com registro dinâmico | Documentação oficial do Antigravity |
| Outros | Qualquer cliente MCP com HTTP com streaming e cabeçalho ou OAuth | Especificação MCP |

Nenhum exige mudança no núcleo: só cadastro, credencial e instruções (F-06).

## 9. Decisões pedidas ao usuário
- **D1** Resultado do teste T1–T5 (pré-condição de tudo).
- **D2** Se o Go falhar: A3 (ponte assistida, recomendada), A1, A2, A4 ou A5; e se aceita ajustar os critérios
  de aceite 4 e 5 do escopo.
- **D3** Onde roda: H2 (servidor existente, recomendado se comportar) ou H3; e espião em H1.
- **D4** Banco: SQLite (recomendado) ou PostgreSQL.
- **D5** Login do dono: provedor externo (recomendado) ou senha + segundo fator próprios.
- **D6** Construir núcleo próprio (recomendado) ou adaptar o patchcord.

### 9.1 Decisões tomadas (uma por vez, com aprovação escrita do usuário)

**D1 — ChatGPT como cliente da v1: aprovada em 17/12/2026 (opção 3).**
- **Decisão:** o caminho principal é o **ChatGPT Desktop (plano Go) conectado direto ao hub por MCP**. A **ponte
  manual A3** fica prevista na arquitetura como contingência, **sem ser desenvolvida agora**. Nenhum plano pago
  novo.
- **Justificativa do usuário:** "os testes E1–E4 e E10 demonstraram comunicação direta, autenticação individual,
  leitura, escrita e troca de mensagens com o Claude Code"; "devemos deixar essa alternativa [A3] prevista na
  arquitetura, mas sem desenvolvê-la agora"; "não há justificativa, neste momento, para contratar outro plano apenas
  para viabilizar a comunicação".
- **Consequências aceitas pelo usuário:** (1) a v1 usa o ChatGPT **Desktop, no computador do usuário**; site e
  celular ficam fora do escopo inicial; (2) os critérios de aceite 4 e 5 da F-02 (`docs/escopo-v1.md`) **ficam
  inalterados**.
- **Riscos que ficam registrados:** recurso sem documentação oficial para o Go (pode mudar sem aviso; a A3 cobre);
  cliente em versão de teste (`codex-mcp-client` 0.178.0-alpha.5); só funciona com o Desktop aberto; o ChatGPT não é
  avisado de mensagem nova (premissa "caixa de entrada, sem tempo real" do escopo); credencial do Desktop em variável
  de ambiente (tratar na F-04).
- **Evidência:** seções 1.4 e 1.4.5; `docs/plano-s1.md` seção 12.

**D2 — Contingência do ChatGPT: aprovada em 17/12/2026 (opção 1, gatilho de 7 dias).**
1. **Reserva principal: A3**, ponte manual pelo painel do UAH (adaptador do painel; não toca o núcleo). Não é
   construída na v1 (D1).
2. **Gatilho:** perda da opção de MCP próprio no ChatGPT Desktop **ou** falha persistente de conexão por **mais de 7
   dias consecutivos, sem perspectiva de correção**.
3. **A1 (Plus):** só com nova decisão do usuário, com custos e evidências apresentados.
4. **A2 (Business):** descartada para a v1; pode ser reavaliada se houver necessidade de acesso pelo site.
5. **A4 (GitHub Issues):** descartada como contingência.
6. **A5 (claude.ai):** descartada por contrariar a definição do ChatGPT como cliente da v1.
- Os critérios de aceite 4 e 5 da F-02 seguem inalterados (D1).

**D3 — Onde o hub roda: aprovada em 17/12/2026 (alternativa L).**
- **Decisão:** na v1 o hub roda **no notebook do usuário, escutando exclusivamente em `127.0.0.1`** (faixa de portas
  3070–3079, a registrar em `~/.claude/portas.md` quando houver porta), **nunca em `0.0.0.0`**. Sem VPS, domínio,
  túnel ou HTTPS público.
- **Motivos do usuário:** (1) ChatGPT Desktop e Claude Code rodam no mesmo notebook, sem necessidade atual de acesso
  externo; (2) menor superfície de exposição, dispensando nesta etapa a infraestrutura de HTTPS público; (3) custo
  zero; (4) evolução preservada: migrar para **H2** (servidor existente, com HTTPS) quando houver necessidade de
  outros computadores, agentes na nuvem ou dispositivos móveis; (5) **cópia de segurança fora do notebook
  obrigatória desde o início**.
- **Ressalvas do usuário (obrigatórias):** escuta só em `127.0.0.1`; **autenticação individual dos agentes continua
  obrigatória**; a **F-04 trata também os riscos de acesso por outros processos executados localmente** (programas
  do mesmo usuário, sites no navegador tentando falar com `localhost`, leitura do arquivo do banco e das credenciais);
  ausência de exposição à internet **não** significa ausência de requisitos de segurança.
- **Revisão expressa da F-02:** a decisão 1 do bloco 1 de `docs/escopo-v1.md` ("Hub acessível pela internet, só
  HTTPS") passa a ser "local no notebook na v1; internet só com nova decisão e os requisitos do item 6". Os demais
  requisitos do escopo **não mudam**.
- **Gatilho para H2 (com nova decisão):** precisar de outro computador, de agentes na nuvem, do site ou do celular.
  A mudança é de borda e configuração (HTTPS na frente, endereço), não do núcleo.
- **Efeito nas outras seções:** a recomendação da seção 6 (H2/H3 na v1) fica superada; o desenho da seção 4 vale
  igual, sem o proxy HTTPS na v1; OAuth deixa de ser necessário para a v1 (o Desktop aceitou token por variável,
  E4) e fica como decisão da F-04 para quando houver H2.

**D4 — Banco de dados: aprovada em 17/12/2026 (SQLite em modo WAL).**
- **Motivos do usuário:** (1) simplicidade operacional, um arquivo, nenhum serviço a mais no notebook; (2) cópia
  externa consistente e automatizada fácil; (3) isolamento entre projetos garantido pela camada de repositório, com
  toda consulta exigindo o projeto, e por testes automatizados; (4) integridade do histórico por gatilhos que impedem
  alteração e exclusão; (5) migração futura para PostgreSQL trocando a camada de repositório, sem reescrever o núcleo.
- **Condições técnicas obrigatórias:**
  1. SQLite em **modo WAL**.
  2. **Camada única de acesso aos dados**; nenhum SQL espalhado pelo sistema.
  3. **Testes automatizados de isolamento** entre projetos.
  4. **Cópia de segurança consistente, automatizada e fora do notebook.**
  5. **Procedimento de restauração documentado e testado.**
  6. Escolha entre `node:sqlite` e `better-sqlite3` fica para a **F-07**, com justificativa técnica e avaliação de
     estabilidade e dependências (regra R09).
  7. **Reavaliar PostgreSQL** se houver mais de um usuário humano ou se a infraestrutura futura exigir concorrência
     que o SQLite não suporte adequadamente.

**D5 — Login do dono no painel: aprovada em 17/12/2026 (alternativa D, passkey com Windows Hello); REVISTA em
17/12/2026 na F-04 (senha exclusiva do painel, "senha que assina").**
- **Revisão (decisão do usuário na revisão da DS3, `docs/seguranca-v1.md`):** o Windows Hello sai; entra uma **senha
  exclusiva do painel**, de no mínimo 14 caracteres, **a mesma para o login e para cada aprovação ou recusa**. O
  navegador transforma a senha num par de chaves (recursos criptográficos nativos do navegador, viabilidade a
  confirmar na F-07) e **assina** os desafios do hub; o hub guarda **só a chave pública** e o sal, e a senha nunca
  é enviada a ele. Mantidas da D5 original: códigos de recuperação de uso único fora do notebook (condição 3), sessão
  curta (4) e painel em `localhost` (7). Trocar a senha invalida todas as sessões; código de recuperação nunca aprova;
  todos os códigos perdidos → ferramenta de redefinição com a janela de permissão do Windows. A dependência de
  WebAuthn deixa de existir; a verificação da assinatura no hub usa o `crypto` nativo do Node, nunca algoritmo escrito
  à mão. **Risco aceito por escrito pelo usuário:** um agente na mesma conta Windows pode, em certas circunstâncias,
  capturar a senha na digitação e usá-la depois para aprovar (texto integral na DS3 revista). Esse limite fica
  registrado ao lado da condição 2 da seção 0 ("nenhum agente poderá aprovar tarefas, nem mesmo indiretamente"), que
  continua valendo como objetivo, com as medidas compensatórias da DS3.
- O texto abaixo é o da aprovação original e fica como registro; vale a revisão acima onde houver conflito.
- **Motivo do usuário:** "oferece uma camada de autenticação humana sem armazenar senha ou segredo de autenticação
  no próprio Hub".
- **Contexto da decisão:** com o hub local (D3), agentes que rodam comandos com o mesmo usuário do Windows (Claude
  Code, Codex) conseguem ler qualquer segredo guardado em arquivo; só um fator que exige presença humana serve como
  prova de "é o dono". Alternativas avaliadas: link de uso único por comando de terminal (rejeitado: um agente roda
  o comando), senha + código TOTP (semente guardada no hub), login pelo GitHub (internet, chave do aplicativo no
  notebook).
- **Condições do usuário:**
  1. **Autenticação:** passkey com Windows Hello, exigindo verificação do usuário por **PIN ou biometria**.
  2. **Credenciais:** o hub guarda **só a chave pública**; a chave privada fica protegida pelo autenticador do Windows.
  3. **Recuperação:** **códigos de recuperação de uso único**, apresentados uma única vez e guardados pelo usuário
     **fora do notebook** (o hub guarda só a impressão digital deles).
  4. **Sessão:** sessões curtas, com expiração automática.
  5. **Aprovações:** preferência do usuário por **nova confirmação pelo Windows Hello em cada aprovação ou recusa de
     tarefa** (a F-04 detalha, considerando a fadiga de aprovação, risco 4 do escopo).
  6. **Alternativas:** login pelo GitHub ou senha com código de autenticação só no futuro, mediante nova decisão.
  7. **Acesso local:** painel em `localhost` (a passkey não aceita endereço numérico como identificador do site), sem
     exposição à rede.
- **Dependência técnica:** biblioteca madura para verificar passkeys (WebAuthn), escolhida e justificada na F-07
  (regra R09); nada de verificação escrita à mão.
- **Ressalva do usuário para a F-04:** a passkey **não é proteção absoluta** contra agentes executados com o mesmo
  usuário do Windows: protege a chave privada e exige verificação humana, mas não impede que um processo local tente
  manipular sessões, arquivos ou o banco. A F-04 deve avaliar:
  1. executar o hub com **um usuário Windows separado** dos agentes;
  2. **impedir que agentes tenham acesso direto ao banco**;
  3. **histórico de auditoria resistente a adulteração**;
  4. garantir que **nenhuma tarefa possa ser aprovada por chamada MCP ou por manipulação direta de dados**;
  5. **confirmação humana efetiva para cada aprovação**.

**D6 — Núcleo próprio ou projeto existente: aprovada em 17/12/2026 (opção 1, com o SDK oficial na linha 2).**
- **Decisão:** núcleo próprio em TypeScript sobre o **SDK oficial do MCP, linha 2** (testada no S1:
  `@modelcontextprotocol/server` 2.5.0 e `@modelcontextprotocol/node` 2.1.2). patchcord e mcp_agent_mail só como
  referência técnica.
- **Motivos do usuário:** (1) independência tecnológica, sem depender da arquitetura ou infraestrutura de terceiros;
  (2) compatibilidade: a linha 2 já foi testada no S1 com ChatGPT Desktop e Claude Code; (3) segurança desde o início
  (isolamento, autenticação individual, aprovação humana, auditoria); (4) manutenção sem herdar Python, Supabase ou
  projetos que não atendem ao desenho; (5) referências externas consultadas sem copiar código nem incorporar
  dependências.
- **Condições técnicas:**
  1. Linha 2 do SDK oficial como base inicial.
  2. Versão exata confirmada e **todas as dependências justificadas na F-07** (regra R09).
  3. **Autenticação e autorização sob responsabilidade do núcleo do UAH**, antes da execução das ferramentas MCP.
  4. **Lista exata de origens permitidas** (o guarda do SDK aceita qualquer porta de `localhost`; achado 7 de 1.4.5).
  5. **Limites para requisições individuais e em lote.**
  6. Nenhum código de terceiros incorporado sem análise de licença, segurança e necessidade.
  7. Possibilidade de **atualizar o SDK sem comprometer o núcleo** (SDK isolado no adaptador `/mcp`).
- **Efeito na seção 5:** a linha "SDK MCP" (começar pela v1 e migrar) fica superada: começa-se pela linha 2.

## 10. Critérios de validação da arquitetura (depois da aprovação, antes do roteiro da v1)
- **S1 (espião técnico descartável, em H1):** servidor mínimo com uma ferramenta de leitura e uma de escrita e
  login OAuth; provar com o ChatGPT (se D1/D2 permitirem), o Claude Code e o Codex conectando, autenticando e
  chamando as duas ferramentas. Código jogado fora no fim; exige autorização para instalar dependências.
- **S2:** teste automatizado de isolamento (agente de A não lê nem escreve em B, nem passando o identificador à
  mão) rodando sobre a camada de repositório escolhida.
- **S3:** restauração da cópia de segurança num banco vazio, com conferência de contagem.
- **S4:** revogar credencial e ver a chamada seguinte falhar, com o evento no histórico.
- Pronto quando S1 a S4 passarem e o usuário aprovar esta proposta por escrito.

> **Ajuste aprovado em 17/12/2026 (com a F-03):** **S1 feito e encerrado** (seção 1.4.5 e `docs/plano-s1.md`; local,
> sem OAuth, por decisão do usuário). **S2, S3 e S4 dependem de código do hub e passam a ser testes obrigatórios das
> primeiras etapas da construção**, executados e documentados (condição 3 da aprovação). Coincidem com os critérios
> de aceite 1 e 7 e com o requisito de segurança 7 de `docs/escopo-v1.md`. A arquitetura foi aprovada antes deles.

### Riscos
1. **OpenAI muda planos ou o modo de desenvolvedor** (já mudou de "apps" para "plugins" em 2026). Mitigação: núcleo
   sem nada do ChatGPT; A3 como caminho sem dependência.
2. **Erro em OAuth próprio** (R3). Mitigação: biblioteca madura, espião S1, revisão adversarial na F-04.
3. **SDK MCP em transição v1 → v2.** Mitigação: isolar o SDK no adaptador `/mcp`.
4. **Expor o hub à internet.** Mitigação: requisitos 6 do escopo, proxy com HTTPS, limite de taxa, CORS fechado.
5. **Servidor do dono sem manutenção** (H2/H3). Mitigação: atualizações automáticas de segurança e alerta simples
   de queda (definir na F-04 ou depois).
6. **Pré-mortem:** "a ponte assistida virou o mesmo copiar e colar de antes". Mitigação: bloco único com um clique e
   medir o uso; se não melhorar, rever D2.

## 11. Fontes consultadas (16/12/2026)
- OpenAI, central de ajuda: <https://help.openai.com/en/articles/12584461-developer-mode-apps-and-full-mcp-connectors-in-chatgpt-beta>
- OpenAI, modo de desenvolvedor: <https://developers.openai.com/api/docs/guides/developer-mode>
- OpenAI, Secure MCP Tunnel: <https://developers.openai.com/api/docs/guides/secure-mcp-tunnels>
- OpenAI, o que é o ChatGPT Go: <https://help.openai.com/en/articles/11989085-what-is-chatgpt-go>
- OpenAI, GPT Actions: <https://help.openai.com/en/articles/9442513-configuring-actions-in-gpts>
- OpenAI Codex, MCP: <https://developers.openai.com/codex/mcp>
- Google Antigravity, MCP: <https://antigravity.google/docs/mcp>
- SDK TypeScript do MCP: <https://ts.sdk.modelcontextprotocol.io/> e <https://blog.modelcontextprotocol.io/posts/sdk-betas-2026-07-28/>
- patchcord: <https://github.com/ppravdin/patchcord> · mcp_agent_mail: <https://github.com/Dicklesworthstone/mcp_agent_mail> ·
  agent-inbox: <https://pypi.org/project/agent-inbox/> · cross-agent_mcp: <https://github.com/whooperlove/cross-agent_mcp>
- Terceiros sobre planos (não oficiais): <https://coworker.ai/blog/chatgpt-mcp>, <https://tokenrip.com/blog/add-mcp-to-chatgpt>
