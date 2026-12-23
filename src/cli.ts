// Linha de comando do hub. Os comandos que abrem o banco só funcionam com acesso aos dados do serviço
// (em produção: a conta uah-servico ou um administrador, com a janela de permissão do Windows).
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { formatoDeTokenValido } from './dominio/agentes.ts';
import { VARIAVEL_TOKEN_SALA } from './vigia-sala.ts';
import { carregarConfig, conferirContaDoServico, type Config } from './config.ts';
import { Hub, conferirTrava } from './hub.ts';
import { Banco } from './db/banco.ts';
import { criarContexto } from './dominio/contexto.ts';
import { gerarCodigoDeAcesso } from './dominio/dono.ts';
import { verificarCorrente } from './dominio/auditoria.ts';
import { fazerCopia, infoChaves } from './copias/copias.ts';
import { restaurar } from './copias/restauracao.ts';
import { obterProjeto } from './dominio/projetos.ts';
import { ligarPasta } from './dominio/pastas.ts';
import { gravarNoRegistro, registroDoAtalho, remocaoDoAtalho } from './atalho-do-vigia.ts';
import { VERSAO_HUB } from './versao.ts';

function argumento(nome: string): string | undefined {
  const i = process.argv.indexOf(`--${nome}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}

function bandeira(nome: string): boolean {
  return process.argv.includes(`--${nome}`);
}

function abrirBanco(config: Config): Banco {
  const recusa = conferirContaDoServico(config);
  if (recusa) throw new Error(recusa);
  return new Banco({ caminho: join(config.pastaDados, 'uah.db'), modo: config.modo });
}

async function perguntarOculto(pergunta: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  const saida = process.stdout.write.bind(process.stdout);
  let mostrar = true;
  (process.stdout as unknown as { write: (s: string) => boolean }).write = (s: string) => (mostrar ? saida(s) : true);
  return new Promise((r) => {
    rl.question(pergunta, (resp) => {
      mostrar = true;
      saida('\n');
      rl.close();
      r(resp);
    });
    mostrar = false;
  });
}

async function principal(): Promise<void> {
  const comando = process.argv[2];
  const config = carregarConfig(argumento('config'));
  switch (comando) {
    case 'iniciar': {
      const { hub, porta } = await Hub.iniciar({ config });
      console.log(`UAH v${VERSAO_HUB}, ${config.modo === 'producao' ? 'PRODUÇÃO' : 'desenvolvimento (dados de teste)'} em http://127.0.0.1:${porta}`);
      console.log(`  Agentes (MCP): http://127.0.0.1:${porta}/mcp`);
      console.log(`  Painel do dono: http://127.0.0.1:${porta}/painel/`);
      console.log(`  Dados: ${config.pastaDados}`);
      if (!config.pastaEntregaCopias) console.log('  Atenção: cópias desligadas (falta "pastaEntregaCopias" na configuração).');
      console.log('  Sala de discussão: pelas assinaturas, com o vigia ligado (vigiar-uah.cmd).');
      let saindo = false;
      const sair = async () => {
        if (saindo) return;
        saindo = true;
        console.log('Parando o hub (cópia final se houve mudança)...');
        await hub.parar();
        process.exit(0);
      };
      process.on('SIGINT', sair);
      process.on('SIGTERM', sair);
      return;
    }
    case 'codigo-acesso': {
      const banco = abrirBanco(config);
      const ctx = criarContexto(banco, config);
      const codigo = gerarCodigoDeAcesso(ctx);
      banco.fechar();
      console.log('Código de acesso de uso único (vale 15 minutos), para definir ou redefinir a senha do painel:');
      console.log(`\n    ${codigo}\n`);
      console.log('Digite-o no painel (http://127.0.0.1:' + config.porta + '/painel/). Ele não aprova nada e some depois do uso.');
      return;
    }
    case 'verificar': {
      const banco = abrirBanco(config);
      const v = verificarCorrente(banco);
      const ctx = criarContexto(banco, config);
      console.log(JSON.stringify({ integridade: 'ok', corrente: v, somente_leitura: banco.meta('somente_leitura'), chaves: infoChaves(ctx) }, null, 2));
      banco.fechar();
      process.exitCode = v.ok ? 0 : 2;
      return;
    }
    case 'copia-agora': {
      conferirTrava(join(config.pastaDados, 'hub.trava'));
      const banco = abrirBanco(config);
      const ctx = criarContexto(banco, config);
      const r = await fazerCopia(ctx, 'linha_de_comando');
      banco.fechar();
      console.log(JSON.stringify(r, null, 2));
      process.exitCode = r.ok ? 0 : 1;
      return;
    }
    case 'restaurar': {
      conferirTrava(join(config.pastaDados, 'hub.trava'));
      const arquivo = argumento('arquivo');
      if (!arquivo) throw new Error('Informe --arquivo <caminho da cópia .uahbk>.');
      const papel = await perguntarOculto('Digite a chave de papel (UAHBK-...): ');
      const r = restaurar({
        config, arquivo, papel, computadorNovo: bandeira('computador-novo'),
        impressaoDigitalPapel: argumento('impressao-digital'), aceitarDivergencia: bandeira('aceitar-divergencia'),
      });
      console.log(JSON.stringify(r, null, 2));
      console.log('\nRestauração aplicada. Inicie o hub, entre no painel e confirme a restauração (o hub fica em somente leitura até lá).');
      return;
    }
    case 'ligar-pasta': {
      const nome = argumento('pasta');
      const projeto = argumento('projeto');
      if (!config.pastaProjetos) throw new Error('Falta "pastaProjetos" no arquivo de configuração (passe --config caminho.json).');
      if (!nome || !projeto) throw new Error('Informe --pasta <nome da subpasta> e --projeto <identificador do painel>.');
      // O projeto precisa existir. Sem acesso ao banco (modo produção fora da conta do serviço), só avisa.
      const recusa = conferirContaDoServico(config);
      if (recusa) {
        console.log('Aviso: não deu para conferir o projeto no banco nesta conta. Confira no painel se ele existe.');
      } else {
        const banco = abrirBanco(config);
        const p = obterProjeto(criarContexto(banco, config), projeto);
        banco.fechar();
        if (!p || p.arquivado_em) throw new Error(`Projeto "${projeto}" não existe ou está arquivado. Crie-o antes no painel.`);
      }
      const r = ligarPasta({ raiz: config.pastaProjetos, nome, projeto, porta: config.porta, variavel: argumento('variavel') });
      console.log(`Pasta: ${r.pasta}`);
      for (const a of r.criados) console.log(`  criado: ${a}`);
      for (const a of r.mantidos) console.log(`  já existia, mantido sem mudança: ${a}`);
      if (r.divergente) {
        console.log(`Atenção: o uah-projeto.json da pasta aponta para "${r.projetoNoManifesto ?? 'nada válido'}", não para "${projeto}". Corrija à mão se for o caso.`);
        process.exitCode = 1;
      }
      return;
    }
    case 'atalho-vigia': {
      // F-24: registra o endereço uah-vigia: na SUA conta do Windows, para o botão "Ligar o vigia" do painel.
      const remover = bandeira('remover');
      gravarNoRegistro(remover ? remocaoDoAtalho() : registroDoAtalho());
      console.log(remover ? 'Atalho removido.' : 'Atalho instalado: o botão "Ligar o vigia" do painel agora abre o vigia. Para desfazer: npm run uah -- atalho-vigia --remover');
      return;
    }
    case 'guardar-token-vigia': {
      // O token é colado aqui, escondido, e vai direto para a variável de ambiente do SEU usuário do Windows, a conta em
      // que o vigia roda. Nunca passa por chat, argumento de comando, arquivo ou log.
      if (process.platform !== 'win32') throw new Error(`Este atalho é só para Windows. Em outro sistema, defina a variável ${VARIAVEL_TOKEN_SALA} à mão.`);
      const valor = (await perguntarOculto('Cole o token do vigia da sala (nada aparece na tela) e tecle Enter: ')).trim();
      if (!formatoDeTokenValido(valor)) throw new Error('Isso não parece um token do hub (começa com "uah_"). Nada foi guardado.');
      // Nome fixo no script; o valor segue pela entrada padrão, nunca pela linha de comando (que outros programas podem ver).
      const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
        `[Environment]::SetEnvironmentVariable('${VARIAVEL_TOKEN_SALA}', [Console]::In.ReadLine(), 'User')`], { input: `${valor}\n`, encoding: 'utf8', windowsHide: true });
      if (r.status !== 0) throw new Error('Não consegui guardar o token no Windows. Nada foi alterado.');
      console.log(`Token guardado em ${VARIAVEL_TOKEN_SALA} (variável do seu usuário do Windows).`);
      console.log('Agora feche a janela do vigia (Ctrl+C) e abra o vigiar-uah.cmd de novo, com dois cliques. Um terminal já aberto não enxerga a variável nova.');
      return;
    }
    default:
      console.log(`Uso: npm run uah -- <comando> [--config caminho.json]
  guardar-token-vigia     guarda o token do vigia da sala de discussão (colado escondido)
  atalho-vigia [--remover]  instala o atalho do botão "Ligar o vigia" do painel (só Windows)
  iniciar                 sobe o hub (127.0.0.1)
  codigo-acesso           gera o código de uso único para definir/redefinir a senha do painel
  verificar               confere integridade do banco e a corrente do histórico
  copia-agora             faz uma cópia cifrada (com o hub parado)
  restaurar --arquivo X   restaura uma cópia com a chave de papel (com o hub parado)
            [--computador-novo] [--impressao-digital XXXX-...] [--aceitar-divergencia]
  ligar-pasta --pasta N --projeto P   cria uah-projeto.json e .mcp.json na subpasta N de "pastaProjetos"
            [--variavel UAH_TOKEN_CLAUDE]   (nunca sobrescreve; o .mcp.json leva só o nome da variável)`);
  }
}

principal().catch((e) => {
  console.error(`Erro: ${(e as Error).message}`);
  process.exit(1);
});
