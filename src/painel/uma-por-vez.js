// Uma ação do painel por vez. Sem janela de confirmação, um clique duplo repetiria a ação ou aprovaria a tarefa
// seguinte, que sobe na lista. Roda no navegador do painel e nos testes (Node).

/**
 * Devolve executar(chave, titulo, fazer). Clique repetido na MESMA ação (mesma chave) é ignorado; clique em OUTRA
 * enquanto a primeira não termina também não executa, mas avisa: o dono nunca fica achando que foi feita.
 */
export function criarUmaPorVez(avisar, descansoMs = 700) {
  let atual = null; // { chave, titulo }
  return async function executar(chave, titulo, fazer) {
    if (atual) {
      if (atual.chave !== chave) {
        avisar(`"${titulo}" NÃO foi executada: a ação anterior ("${atual.titulo}") ainda não tinha terminado. Espere e clique de novo.`);
      }
      return false;
    }
    atual = { chave, titulo };
    try {
      await fazer();
    } catch (e) {
      atual = null; // falhou: pode tentar de novo na hora
      throw e;
    }
    setTimeout(() => { atual = null; }, descansoMs);
    return true;
  };
}
