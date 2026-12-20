// Erro com mensagem pública (sem detalhe interno nem segredo) e motivo interno para o histórico.
export class ErroUAH extends Error {
  readonly codigo: string;
  readonly publico: string;
  readonly status: number;

  constructor(codigo: string, publico: string, status = 400) {
    super(publico);
    this.codigo = codigo;
    this.publico = publico;
    this.status = status;
  }
}

export const MSG = {
  projeto: 'Projeto não encontrado ou sem acesso.',
  naoEncontrado: 'Não encontrado.',
  somenteLeitura: 'Hub em modo somente leitura: verifique o painel do hub.',
  semPermissao: 'Sem permissão para esta ação neste projeto.',
  limite: 'Limite de uso atingido. Tente mais tarde.',
  segredo: 'Conteúdo recusado: parece conter uma credencial ou chave. Nunca envie segredos pelo hub.',
} as const;
