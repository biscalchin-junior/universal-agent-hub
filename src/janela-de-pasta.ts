// Janela "escolher pasta" do Windows (F-24), aberta pelo VIGIA na conta do usuário. A página do navegador não obtém o caminho
// completo de uma pasta, por isso quem abre a janela é o vigia; o caminho fica nele e nunca vai ao hub.
import { execFile } from 'node:child_process';
import { realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, parse, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

export const PRAZO_DA_JANELA_MS = 600_000;

export type AbrirJanelaDePasta = (inicial: string | null, titulo: string) => Promise<string | null>;

/*
 * Janela moderna do Windows (IFileOpenDialog), a mesma do Explorador. Os métodos das interfaces COM precisam ficar nesta
 * ordem; os que não são usados só guardam o lugar. A janela dona é invisível e fica por cima, para a escolha não abrir
 * escondida atrás do navegador. Título e pasta inicial chegam por variável de ambiente, nunca dentro do comando.
 */
const SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;

[ComImport, Guid("43826d1e-e718-42ee-bc55-a1e261c37bfe"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IShellItem {
  void BindToHandler(); void GetParent();
  void GetDisplayName(uint tipo, [MarshalAs(UnmanagedType.LPWStr)] out string nome);
}

[ComImport, Guid("42f85136-db7e-439c-85f1-e4075d135fc8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IFileDialog {
  [PreserveSig] int Show(IntPtr dona);
  void SetFileTypes(); void SetFileTypeIndex(); void GetFileTypeIndex(); void Advise(); void Unadvise();
  void SetOptions(uint opcoes);
  void GetOptions(out uint opcoes);
  void SetDefaultFolder(IShellItem pasta);
  void SetFolder(IShellItem pasta);
  void GetFolder(); void GetCurrentSelection(); void SetFileName(); void GetFileName();
  void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string titulo);
  void SetOkButtonLabel(); void SetFileNameLabel();
  void GetResult(out IShellItem item);
}

[ComImport, Guid("DC1C5A9C-E88A-4dde-A5A1-60F82A20AEF7")]
class FileOpenDialog { }

public static class JanelaDePasta {
  [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
  static extern void SHCreateItemFromParsingName(string caminho, IntPtr ctx, [In] ref Guid riid, [MarshalAs(UnmanagedType.Interface)] out IShellItem item);

  public static string Escolher(IntPtr dona, string titulo, string inicial, bool mostrar) {
    var janela = (IFileDialog)new FileOpenDialog();
    uint opcoes;
    janela.GetOptions(out opcoes);
    janela.SetOptions(opcoes | 0x20 | 0x40 | 0x02000000); // só pastas, só do sistema de arquivos, fora dos recentes
    janela.SetTitle(titulo);
    if (!String.IsNullOrEmpty(inicial)) {
      try {
        var id = typeof(IShellItem).GUID;
        IShellItem pasta;
        SHCreateItemFromParsingName(inicial, IntPtr.Zero, ref id, out pasta);
        janela.SetFolder(pasta);
      } catch { }
    }
    if (!mostrar) return null;
    int resposta = janela.Show(dona);
    if (resposta == unchecked((int)0x800704C7)) return null; // cancelou
    Marshal.ThrowExceptionForHR(resposta);
    IShellItem escolhida;
    janela.GetResult(out escolhida);
    string caminho;
    escolhida.GetDisplayName(0x80058000, out caminho);
    return caminho;
  }
}
'@
$mostrar = $env:UAH_JANELA_ENSAIO -ne '1'
$dona = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true; ShowInTaskbar = $false; Opacity = 0; StartPosition = 'CenterScreen' }
if ($mostrar) { $dona.Show(); $dona.Activate() }
$caminho = [JanelaDePasta]::Escolher($dona.Handle, $env:UAH_JANELA_TITULO, $env:UAH_JANELA_INICIAL, $mostrar)
$dona.Dispose()
# Em base64, para acento no caminho não depender da página de código do terminal.
if ($caminho) { [Console]::Out.Write('UAH:' + [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($caminho))) }
`;

/** null = o dono cancelou (ou a janela ficou aberta além do prazo e foi fechada). */
export const abrirJanelaDoWindows: AbrirJanelaDePasta = (inicial, titulo) => new Promise((resolver, rejeitar) => {
  const exe = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  execFile(exe, ['-NoProfile', '-NonInteractive', '-STA', '-EncodedCommand', Buffer.from(SCRIPT, 'utf16le').toString('base64')], {
    windowsHide: true, timeout: PRAZO_DA_JANELA_MS, env: { ...process.env, UAH_JANELA_TITULO: titulo, UAH_JANELA_INICIAL: inicial ?? '' },
  }, (erro, saida) => {
    if (erro) return erro.killed ? resolver(null) : rejeitar(new Error('o Windows não abriu a janela de escolha'));
    const codificado = /UAH:([A-Za-z0-9+/=]+)/.exec(saida)?.[1];
    resolver(codificado ? Buffer.from(codificado, 'base64').toString('utf8') : null);
  });
});

// ---------- o que pode ser escolhido ----------

export type PastaRecusada = 'pasta_de_rede' | 'raiz_do_disco' | 'pasta_do_usuario' | 'pasta_ausente';

const ehDeRede = (caminho: string) => /^[\\/]{2}/.test(caminho);

/** Caminho real (atalhos, junções e unidades mapeadas resolvidos) ou o motivo da recusa. Rede fica fora antes de ser tocada. */
export function caminhoReal(caminho: string): { caminho: string } | { motivo: PastaRecusada } {
  if (ehDeRede(caminho)) return { motivo: 'pasta_de_rede' };
  try {
    const real = realpathSync.native(caminho);
    if (ehDeRede(real)) return { motivo: 'pasta_de_rede' };
    return statSync(real).isDirectory() ? { caminho: resolve(real) } : { motivo: 'pasta_ausente' };
  } catch {
    return { motivo: 'pasta_ausente' };
  }
}

/** A raiz do disco, a pasta de usuário do Windows (e o que está acima dela) e pastas de rede não viram projeto. */
export function recusaDeProjeto(caminho: string, casa = homedir()): PastaRecusada | null {
  const r = caminhoReal(caminho);
  if ('motivo' in r) return r.motivo;
  if (parse(r.caminho).root.toLowerCase() === r.caminho.toLowerCase()) return 'raiz_do_disco';
  const reais = caminhoReal(casa);
  const casaReal = ('caminho' in reais ? reais.caminho : resolve(casa)).toLowerCase();
  const alvo = r.caminho.toLowerCase();
  return casaReal === alvo || casaReal.startsWith(alvo + sep) ? 'pasta_do_usuario' : null;
}

// Teste à mão: "node src/janela-de-pasta.ts" abre a janela e mostra o que foi escolhido. Não grava nada.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log((await abrirJanelaDoWindows(process.cwd(), 'UAH: teste da janela de pasta')) ?? 'Cancelado.');
}
