// Limites por agente com janela deslizante (DS4 regra 7). Relógio injetável para testes.
export class LimitadorDeTaxa {
  private registros = new Map<string, number[]>();

  /** Conta uma ocorrência; devolve false se passou do limite (a ocorrência recusada não conta). */
  permitir(chave: string, limite: number, janelaMs: number, agora: number): boolean {
    const lista = (this.registros.get(chave) ?? []).filter((t) => agora - t < janelaMs);
    if (lista.length >= limite) {
      this.registros.set(chave, lista);
      return false;
    }
    lista.push(agora);
    this.registros.set(chave, lista);
    return true;
  }

  limpar(agora: number, janelaMaximaMs: number): void {
    for (const [chave, lista] of this.registros) {
      const vivos = lista.filter((t) => agora - t < janelaMaximaMs);
      if (vivos.length === 0) this.registros.delete(chave);
      else this.registros.set(chave, vivos);
    }
  }
}
