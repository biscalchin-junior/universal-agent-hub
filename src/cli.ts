// Linha de comando do hub. Os comandos que abrem o banco só funcionam com acesso aos dados do serviço
// (em produção: a conta uah-servico ou um administrador, com a janela de permissão do Windows).
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { carregarConfig, conferirContaDoServico, type Config } from './config.ts';
import { Hub, conferirTrava } from './hub.ts';
import { Banco } from './db/banco.ts';
import { criarContexto } from './dominio/contexto.ts';
import { gerarCodigoDeAcesso } from './dominio/dono.ts';
import { verificarCorrente } from './dominio/auditoria.ts';
import { fazerCopia, infoChaves } from './copias/copias.ts';
import { restaurar } from './copias/restauracao.ts';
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
    default:
      console.log(`Uso: npm run uah -- <comando> [--config caminho.json]
  iniciar                 sobe o hub (127.0.0.1)
  codigo-acesso           gera o código de uso único para definir/redefinir a senha do painel
  verificar               confere integridade do banco e a corrente do histórico
  copia-agora             faz uma cópia cifrada (com o hub parado)
  restaurar --arquivo X   restaura uma cópia com a chave de papel (com o hub parado)
            [--computador-novo] [--impressao-digital XXXX-...] [--aceitar-divergencia]`);
  }
}

principal().catch((e) => {
  console.error(`Erro: ${(e as Error).message}`);
  process.exit(1);
});
