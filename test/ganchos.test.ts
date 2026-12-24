// F-08: ganchos de senha do Codex e do Antigravity (.agents/hooks/bloquear-segredos.sh e .ps1).
// Os pedidos são fictícios: o gancho só lê o texto, nenhum arquivo citado existe nem é aberto.
// Isto prova os scripts. Não prova que cada ferramenta chama o gancho (docs/licoes-aprendidas.md, "Receitas provadas").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const RAIZ = join(import.meta.dirname, '..');
const SH = join(RAIZ, '.agents/hooks/bloquear-segredos.sh');
const PS1 = join(RAIZ, '.agents/hooks/bloquear-segredos.ps1');

// No Windows, "bash" pode ser o do WSL, que não entende C:\...: usa o do Git.
function acharBash(): string | null {
  if (process.platform !== 'win32') return 'bash';
  const git = spawnSync('git', ['--exec-path'], { encoding: 'utf8' }).stdout?.trim();
  const caminho = git ? join(git, '../../../bin/bash.exe') : '';
  return existsSync(caminho) ? caminho : null;
}

type Versao = { nome: string; programa: string | null; args: string[] };
const VERSOES: Versao[] = [
  { nome: '.sh', programa: acharBash(), args: [SH.replaceAll('\\', '/')] },
  {
    nome: '.ps1',
    programa: process.platform === 'win32' ? 'powershell' : null,
    args: ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', PS1],
  },
];

type Formato = 'codex' | 'antigravity';
const pedido = (formato: Formato, comando: string): string => JSON.stringify(formato === 'codex'
  ? { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: comando } }
  : { toolCall: { name: 'run_command', args: { CommandLine: comando } }, lastUserInput: 'não leia o .env' });

function chamar(v: Versao, entrada: string): Promise<string> {
  return new Promise((resolver, rejeitar) => {
    const p = spawn(v.programa!, v.args, { env: { ...process.env, BLOQUEAR_SEGREDOS_LEITORES: 'node' }, windowsHide: true });
    let saida = '';
    p.stdout.setEncoding('utf8').on('data', (t: string) => { saida += t; });
    p.on('error', rejeitar);
    p.on('close', (codigo) => (codigo === 0 ? resolver(saida.trim()) : rejeitar(new Error(`${v.nome} saiu com ${codigo}`))));
    p.stdin.end(entrada);
  });
}

function decisao(formato: Formato, saida: string): string {
  if (formato === 'codex' && saida === '') return 'passa';
  const r = JSON.parse(saida);
  if (formato === 'codex') return r.systemMessage ? 'avisa' : r.hookSpecificOutput.permissionDecision === 'deny' ? 'barra' : '?';
  return ({ allow: 'passa', deny: 'barra', ask: 'pergunta' } as Record<string, string>)[r.decision] ?? '?';
}

// Confere todos os casos, 8 por vez (cada chamada abre um processo), e lista de uma vez os que saíram diferentes.
async function conferir(v: Versao, casos: { formato: Formato; entrada: string; rotulo: string; esperado: string }[]): Promise<void> {
  const errados: string[] = [];
  const fila = [...casos];
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let c = fila.shift(); c; c = fila.shift()) {
      const d = decisao(c.formato, await chamar(v, c.entrada));
      if (d !== c.esperado) errados.push(`${c.formato}: ${c.rotulo} → ${d}, esperado ${c.esperado}`);
    }
  }));
  assert.deepEqual(errados, []);
}

const nosDois = (comandos: string[], esperado: string) => comandos.flatMap((c) =>
  (['codex', 'antigravity'] as const).map((formato) => ({ formato, entrada: pedido(formato, c), rotulo: c, esperado })));

const SECRETS = ['json', 'yaml', 'yml', 'toml', 'env', 'ini', 'txt'].map((e) => `secrets.${e}`);

const DIRETOS_BARRADOS = [
  'cat .env', 'cat .env.local', 'cat .envrc', 'cat id.pem', 'cat server.key', 'cat db.dump', 'cat data.sqlite',
  'cat cert.p12', 'cat certs/loja.pfx', 'type C:\\chaves\\CERT.P12',
  'cat id_rsa', 'cat ~/.ssh/id_rsa_trabalho', 'cat id_ed25519',
  'cat id_rsa.pub', 'cat id_ed25519.pub', // chave pública: barrada de propósito, como no Claude Code
  'cat credentials.json', 'cat config/aws-credentials-prod.json', 'cat "credentials.json"',
  'cat service-account.json', 'cat service-account-prod.json',
  ...SECRETS.map((n) => `cat ${n}`),
  'cat secrets.js""on', // nome partido por aspas
  'docker compose down -v',
];

const DIRETOS_LIBERADOS = [
  'cat README.md', 'cat .env.example', 'cat .env.sample', 'cat .env.template',
  'python -c "import secrets; print(secrets.token_hex(8))"', 'echo secrets.env.CHAVE',
  'cat cert.p12.md', 'cat pfx.md', 'cat grid_rsa.md', 'cat valid_ed25519.md',
  'cat credentials.md', 'cat credentials.ts', 'cat service-account.md', 'cat package.json', 'cat notas.txt',
  // Lacuna conhecida, não cobertura: o Claude Code barra todo secrets.*; o gancho, só os sete nomes de SECRETS.
  'cat secrets.bak',
];

const CURINGAS_BARRADOS = [
  'cat *.p12', 'cat *.pfx', 'cat id_rsa*', 'cat id_ed25519*', 'cat *credentials*.json', 'cat service-account*.json',
  'cat aws-credentials*.json', 'cat service-account-*.json',
  'cat secrets.*', // barra só porque acerta os sete nomes de teste; não quer dizer que todo secrets.* é coberto
  'Get-Content *.p12',
  // Falsos positivos aceitos de propósito (risco R3): acertam credentials.json e secrets.txt da lista de nomes de teste
  // e barram mesmo quando nenhum arquivo é secreto. Não é proteção precisa por nome de arquivo.
  'cat *.json', 'cat *.txt',
];

const CURINGAS_LIBERADOS = [
  'cat *.md', 'cat README*',
  // Limitação documentada no cabeçalho dos ganchos: busca ampla, sem citar o arquivo, passa.
  'cat *', 'grep -r senha .',
];

for (const v of VERSOES) {
  const op = { skip: v.programa ? false : `sem programa para rodar o ${v.nome} aqui` };

  test(`gancho ${v.nome}: barra os nomes protegidos e deixa passar os parecidos`, op, async () => {
    await conferir(v, [...nosDois(DIRETOS_BARRADOS, 'barra'), ...nosDois(DIRETOS_LIBERADOS, 'passa')]);
  });

  test(`gancho ${v.nome}: curingas`, op, async () => {
    await conferir(v, [...nosDois(CURINGAS_BARRADOS, 'barra'), ...nosDois(CURINGAS_LIBERADOS, 'passa')]);
  });

  test(`gancho ${v.nome}: leitura por outra ferramenta do Antigravity barra; escrita passa`, op, async () => {
    const entrada = (name: string, args: object) => JSON.stringify({ toolCall: { name, args } });
    await conferir(v, [
      { formato: 'antigravity', entrada: entrada('view_file', { AbsolutePath: 'C:\\x\\cert.p12' }), rotulo: 'view_file', esperado: 'barra' },
      { formato: 'antigravity', entrada: entrada('write_to_file', { TargetFile: 'secrets.json' }), rotulo: 'write_to_file', esperado: 'passa' },
    ]);
  });

  test(`gancho ${v.nome}: JSON inválido pergunta no Antigravity e avisa no Codex, salvo se citar arquivo protegido`, op, async () => {
    const cortado = (formato: Formato, comando: string) => pedido(formato, comando).slice(0, -1);
    await conferir(v, [
      { formato: 'antigravity', entrada: cortado('antigravity', 'cat README.md'), rotulo: 'cortado', esperado: 'pergunta' },
      { formato: 'codex', entrada: cortado('codex', 'cat README.md'), rotulo: 'cortado', esperado: 'avisa' },
      { formato: 'antigravity', entrada: cortado('antigravity', 'cat cert.p12'), rotulo: 'cortado com .p12', esperado: 'barra' },
      { formato: 'codex', entrada: cortado('codex', 'cat secrets.json'), rotulo: 'cortado com secrets', esperado: 'barra' },
    ]);
  });
}

// Paridade parcial declarada: cada regra do Claude Code e os nomes de teste que a representam nos ganchos.
// Compara listas; não prova que as três ferramentas interceptam a leitura do mesmo jeito.
const REPRESENTADO_POR: Record<string, string[]> = {
  'Read(**/.env)': ['.env'],
  'Read(**/.env.*)': ['.env.local', '.env.production'], // nos ganchos, .env.example, .env.sample e .env.template passam
  'Read(**/.envrc)': ['.envrc'],
  'Read(**/*.pem)': ['id.pem'],
  'Read(**/*.key)': ['server.key'],
  'Read(**/*.dump)': ['db.dump'],
  'Read(**/*.sqlite)': ['data.sqlite'],
  'Read(**/*.p12)': ['cert.p12'],
  'Read(**/*.pfx)': ['cert.pfx'],
  'Read(**/id_rsa*)': ['id_rsa'],
  'Read(**/id_ed25519*)': ['id_ed25519'],
  'Read(**/*credentials*.json)': ['credentials.json'],
  'Read(**/service-account*.json)': ['service-account.json'],
  'Read(**/secrets.*)': SECRETS, // diferença intencional: lista fechada nos ganchos, curinga total no Claude Code
};
const SEM_NOME_DE_TESTE = [
  // Sem equivalente direto: o gancho barra qualquer comando que cite o .env.
  'Bash(cat *.env*)', 'Bash(type *.env*)', 'Bash(Get-Content *.env*)',
  // Docker: os ganchos cobrem mais (docker-compose, volume prune).
  'Bash(docker compose down -v*)', 'Bash(docker compose down --volumes*)', 'Bash(docker volume rm*)', 'Bash(docker system prune*)',
];

function nomesDeTeste(): { sh: string[]; ps1: string[] } {
  const sh = /^CANDIDATOS='([^']+)'/m.exec(readFileSync(SH, 'utf8'))?.[1]?.split(' ') ?? [];
  const bloco = /^\$Candidatos = @\(([^)]+)\)/m.exec(readFileSync(PS1, 'utf8'))?.[1] ?? '';
  return { sh, ps1: [...bloco.matchAll(/'([^']+)'/g)].map((m) => m[1]!) };
}

test('ganchos: toda regra do Claude Code está coberta ou tem a diferença declarada', () => {
  const regras: string[] = JSON.parse(readFileSync(join(RAIZ, '.claude/settings.json'), 'utf8')).permissions.deny;
  assert.deepEqual([...regras].sort(), [...Object.keys(REPRESENTADO_POR), ...SEM_NOME_DE_TESTE].sort());
});

test('ganchos: os nomes de teste são iguais nas duas versões e cobrem cada regra', () => {
  const { sh, ps1 } = nomesDeTeste();
  assert.deepEqual(sh, ps1);
  assert.deepEqual([...sh].sort(), Object.values(REPRESENTADO_POR).flat().sort());
});

for (const v of VERSOES) {
  test(`gancho ${v.nome}: cada nome de teste é barrado pelas regras`, { skip: !v.programa }, async () => {
    await conferir(v, nomesDeTeste().sh.map((n) => ({
      formato: 'codex', entrada: pedido('codex', `cat ${n}`), rotulo: n, esperado: 'barra',
    })));
  });
}
