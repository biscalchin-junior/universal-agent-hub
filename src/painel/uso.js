// Uso das assinaturas (F-32): transforma a resposta da rota "uso" no que o canto do topo e a aba Sala escrevem. Só textos, sem
// tocar na página, para os testes usarem igual. Cor, idade e avisos já vêm decididos pelo hub.

const PROGRAMAS = [['claude', 'Claude'], ['codex', 'ChatGPT']];
const MOTIVOS = {
  programa_ausente: 'programa não encontrado', login_vencido: 'entre de novo na conta', cota_esgotada: 'cota esgotada',
  resposta_desconhecida: 'resposta não reconhecida', consulta_bloqueada: 'consulta parada; feche e abra o vigia', interrompido: 'não respondeu',
};

const porcento = (n) => `${n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;

/** "hoje 22:00" ou "24/12 05:00". */
export function diaEHora(iso, agora) {
  const d = new Date(iso);
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const hoje = d.toDateString() === new Date(agora).toDateString();
  return `${hoje ? 'hoje' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${hora}`;
}

/** Uma linha por programa: { nome, partes: [{ texto, nivel }] }. */
export function linhasDoUso(d, agora) {
  return PROGRAMAS.map(([id, nome]) => {
    const p = d[id];
    if (p.situacao === 'sem_leitura') return { nome, partes: [{ texto: d.vigia_ligado ? 'lendo…' : 'sem leitura', nivel: 'mudo' }] };
    if (p.situacao !== 'ok') return { nome, partes: [{ texto: `não disponível (${MOTIVOS[p.motivo] ?? 'motivo desconhecido'})`, nivel: 'mudo' }] };
    return { nome, partes: p.janelas.map((j) => (j.renovada
      ? { texto: `${j.nome}: renovou ${diaEHora(j.renova_em, agora)}`, nivel: 'mudo' }
      : { texto: `${j.nome} ${porcento(j.usado)}${j.renova_em ? ` (renova ${diaEHora(j.renova_em, agora)})` : ''}`, nivel: j.nivel })) };
  });
}

/** Hora da leitura, sempre à vista, e o que impede uma nova. */
export function rodapeDoUso(d, agora) {
  const leitura = d.lido_em ? `lido ${diaEHora(d.lido_em, agora)}${d.antiga ? ', leitura antiga' : ''}` : '';
  const vigia = d.vigia_ligado ? '' : 'vigia desligado: ligue o vigia';
  return { texto: [leitura, vigia].filter(Boolean).join(' · '), atencao: !d.vigia_ligado || d.antiga };
}

export function avisoDoLogin(d) {
  if (!d.claude.login_vencendo) return '';
  const dia = new Date(d.claude.login_vence_em).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  return `O login do Claude Code vence até ${dia}, talvez alguns dias antes. Num terminal, rode: claude auth login`;
}

/** Só as cotas perto do fim, para a aba Sala. Avisa, não impede nada. */
export function avisosDeCota(d) {
  return PROGRAMAS.flatMap(([id, nome]) => (d[id].janelas ?? []).filter((j) => j.nivel !== 'normal').map((j) => ({
    nivel: j.nivel,
    texto: `${nome}: ${porcento(j.usado)} da cota (${j.nome}) já ${j.nivel === 'vermelho' ? 'usados. Está quase no fim: a sala pode pausar no meio.' : 'usados. Uma sala longa pode chegar ao fim dela.'}`,
  })));
}
