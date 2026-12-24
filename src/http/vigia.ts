// Rotas do vigia da sala (F-28): buscar a próxima fala, avisar que continua, entregar ou informar a falha; e o uso das
// assinaturas (F-32): perguntar se é hora de consultar e entregar os números; e a conexão de pastas (F-24): buscar o pedido
// que o dono assinou, entregar a lista e dizer como foi. Só isso. Quem chega aqui já passou pela conferência de Host, Origin
// e credencial em servidor.ts.
import { evento, motivoSomenteLeitura, type Contexto } from '../dominio/contexto.ts';
import { ErroUAH, MSG } from '../dominio/erros.ts';
import type { FilaDeFalas } from '../dominio/fila-de-falas.ts';
import type { Conducao } from '../dominio/acoes.ts';

export function atenderVigia(ctx: Contexto, fila: FilaDeFalas, { uso, conexoes }: Conducao, vigiaId: string, rota: string, corpo: unknown): Record<string, unknown> {
  if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) throw new ErroUAH('entrada', 'Pedido inválido.');
  const c = corpo as Record<string, unknown>;
  const campo = (nome: string): string => {
    const v = c[nome];
    if (typeof v !== 'string' || !v) throw new ErroUAH('entrada', `Campo "${nome}" ausente.`);
    return v;
  };
  switch (rota) {
    case 'buscar': {
      if (motivoSomenteLeitura(ctx)) throw new ErroUAH('somente_leitura', MSG.somenteLeitura, 423);
      const pedido = fila.buscar(vigiaId);
      // Só a busca que leva uma fala vai ao histórico: a pergunta vazia se repete a cada poucos segundos.
      if (pedido) {
        evento(ctx, { atorTipo: 'agente', atorId: vigiaId, acao: 'vigia_buscou_fala', resultado: 'ok',
          detalhe: { pedido: pedido.id, programa: pedido.programa, papel: pedido.papel } });
      }
      return { pedido };
    }
    case 'continua':
      return { continua: fila.continua(vigiaId, campo('id')) };
    case 'entregar':
      if (c.modelo !== undefined && typeof c.modelo !== 'string') throw new ErroUAH('entrada', 'Campo "modelo" inválido.');
      fila.entregar(vigiaId, campo('id'), campo('texto'), c.modelo);
      return { ok: true };
    case 'falha':
      fila.informarFalha(vigiaId, campo('id'), campo('motivo'));
      return { ok: true };
    // O uso não passa pelo histórico: fica só na memória.
    case 'uso-buscar':
      return { consultar: uso.buscar(vigiaId) };
    case 'uso-entregar':
      uso.entregar(vigiaId, c.programas);
      return { ok: true };
    case 'pastas-buscar':
      return conexoes.buscar(vigiaId);
    case 'pastas-entregar':
      conexoes.entregarLista(c.pastas, c.cortado, c);
      return { ok: true };
    case 'pastas-escolhida':
      conexoes.escolhida(vigiaId, campo('id'), c);
      return { ok: true };
    case 'pastas-resultado':
      conexoes.resultado(vigiaId, campo('id'), c);
      return { ok: true };
    default:
      throw new ErroUAH('nao_encontrado', MSG.naoEncontrado, 404);
  }
}
