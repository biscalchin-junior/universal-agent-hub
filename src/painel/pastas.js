// Textos e contas da tela "Conectar uma pasta" (F-24). Sem DOM, para os testes importarem.

export const SITUACOES_DA_PASTA = {
  livre: 'não conectada',
  conectada: 'conectada',
  incompleta: 'conexão pela metade: conecte de novo',
  repetida: 'aponta para o projeto de outra pasta: apague o uah-projeto.json da cópia',
  projeto_arquivado: 'o projeto dela está arquivado',
  nao_encontrada: 'não encontrada: foi movida ou apagada',
};

export const MOTIVOS_DA_CONEXAO = {
  pasta_ausente: 'A pasta não está mais lá. Ela foi movida ou renomeada?',
  pasta_de_outro_projeto: 'A pasta já tem um uah-projeto.json de outro projeto. Nada foi alterado.',
  projeto_em_outra_pasta: 'Este projeto já está ligado a outra pasta. Use outro identificador.',
  manifesto_com_defeito: 'O uah-projeto.json da pasta está com defeito. Conserte ou apague o arquivo e conecte de novo.',
  mcp_com_defeito: 'O .mcp.json da pasta está com defeito e não foi mexido. Conserte o arquivo e conecte de novo.',
  uah_diferente: 'O .mcp.json da pasta já tem uma conexão "uah" diferente e não foi mexido. Apague só o trecho "uah" e conecte de novo.',
  falha_ao_gravar: 'Não consegui gravar na pasta. Confira se ela aceita arquivos novos e tente de novo.',
  pasta_proibida: 'A raiz do disco, a sua pasta de usuário do Windows e pastas de rede não podem ser conectadas.',
  vigia_desligado: 'O vigia não respondeu. Confira a janela dele e conecte de novo.',
  recusada_pelo_hub: 'O hub recusou: uma IA ou o projeto foi arquivado no meio do caminho. Os arquivos ficaram na pasta, sem acesso nenhum.',
};

/** Por que a escolha pela janela do Windows não valeu. */
export const MOTIVOS_DA_ESCOLHA = {
  pasta_ausente: 'A pasta não foi encontrada.',
  pasta_de_rede: 'Pasta de rede não pode ser usada.',
  raiz_do_disco: 'A raiz do disco não pode ser um projeto.',
  pasta_do_usuario: 'A sua pasta de usuário do Windows não pode ser um projeto.',
  nome_repetido: 'Já há outra pasta com este mesmo nome. Renomeie uma delas e escolha de novo.',
  nao_e_esta_pasta: 'Esta não é a pasta que sumiu: o uah-projeto.json dela não é o do projeto.',
  janela_ja_aberta: 'Já há uma janela de pasta aberta. Termine nela primeiro.',
  janela_nao_abriu: 'A janela do Windows não abriu. A pasta dos projetos também pode ser definida em "pastaProjetos", na configuração.',
  vigia_desligado: 'O vigia parou de responder. Confira a janela dele e tente de novo.',
};

export const AVISOS_DA_CONEXAO = {
  copia_do_mcp: 'A pasta já tinha um .mcp.json: guardei uma cópia (.mcp.json.antes-do-uah) e acrescentei só o uah.',
  mcp_no_git: 'ATENÇÃO: o .mcp.json desta pasta já está no git. O próximo commit leva a mudança junto.',
  manifesto_no_git: 'ATENÇÃO: o uah-projeto.json desta pasta já está no git.',
  sem_git: 'A pasta não usa git: não havia o que proteger.',
};

/** Identificador de projeto a partir do nome da pasta: minúsculas, números e hífen. */
export function sugerirProjeto(pasta) {
  return pasta.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+/, '').slice(0, 48).replace(/-+$/, '');
}

/** IAs que podem ser escolhidas, e quais já vêm com permissão total (ChatGPT e Claude Code). */
export function agentesDaConexao(agentes) {
  return agentes.filter((a) => !a.arquivado_em && !['sistema', 'vigia-sala'].includes(a.tipo_cliente))
    .map((a) => ({ id: a.id, tipo: a.tipo_cliente, marcado: /chatgpt|claude/i.test(`${a.id} ${a.tipo_cliente}`) }));
}
