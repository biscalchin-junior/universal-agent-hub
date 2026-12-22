// DS5: antes de commit, procura no repositório (arquivos versionados e novos, fora do .gitignore)
// valores com cara de credencial do UAH ou chave privada. Não imprime o valor achado, só arquivo e linha.
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';

const PADROES: [string, RegExp][] = [
  ['token de agente', /uah_[a-z0-9]{10}_[A-Za-z0-9_-]{43}/],
  ['código de acesso ou recuperação', /UAH(?:AC|RC)-[0-9A-Z]{5}-[0-9A-Z]{5}-[0-9A-Z]{5}-[0-9A-Z]{5}/],
  ['chave de papel das cópias', /UAHBK-[0-9A-Z]{4,}-[0-9A-Z]{4,}-[0-9A-Z]{4,}/],
  ['chave privada', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  // F-28: chaves de API da OpenAI e da Anthropic (sk-..., sk-proj-..., sk-ant-...). Os testes montam as falsas por concatenação.
  ['chave de API de provedor', /\bsk-(?:proj-|ant-|admin-|svcacct-)?[A-Za-z0-9_-]{32,}/],
];

const arquivos = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' })
  .split('\n')
  .filter((f) => f && !f.startsWith('node_modules/') && f !== 'package-lock.json');

let achados = 0;
for (const arquivo of arquivos) {
  let texto: string;
  try {
    if (statSync(arquivo).size > 5 * 1024 * 1024) continue;
    texto = readFileSync(arquivo, 'utf8');
  } catch {
    continue;
  }
  texto.split('\n').forEach((linha, i) => {
    for (const [nome, re] of PADROES) {
      if (re.test(linha)) {
        console.error(`${arquivo}:${i + 1}: parece ${nome} (valor omitido)`);
        achados++;
      }
    }
  });
}
if (achados) {
  console.error(`\n${achados} possível(is) segredo(s). Remova antes de commitar.`);
  process.exit(1);
}
console.log(`Nenhum segredo encontrado em ${arquivos.length} arquivos.`);
