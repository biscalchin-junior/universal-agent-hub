@echo off
rem Liga o Universal Agent Hub (UAH) com dois cliques e abre o painel no navegador.
rem Para desligar: Ctrl+C nesta janela (faz a copia final). Fechar a janela tambem desliga, sem a copia final.
rem Aceita os mesmos argumentos do "npm run uah -- iniciar", por exemplo: iniciar-uah.cmd --config C:\uah\uah.json
setlocal
cd /d "%~dp0"
title UAH - Universal Agent Hub

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js nao encontrado. Instale o Node.js 24.15 ou mais novo e tente de novo.
  echo Veja a parte 1 do manual: docs\manual.md
  pause
  exit /b 1
)

if not exist "node_modules\" (
  echo Falta instalar as dependencias. Abra um terminal nesta pasta e rode uma vez:
  echo     npm ci --ignore-scripts
  pause
  exit /b 1
)

rem Abre o painel uns 3 segundos depois, para dar tempo de o hub ligar.
rem Mudou a porta na configuracao? Abra o endereco "Painel do dono" que aparece abaixo.
start "" /min cmd /c "ping -n 4 127.0.0.1 >nul & start http://127.0.0.1:3070/painel/"

rem Configuracao: com "--config" vale o que foi passado. Sem ele, vale a variavel UAH_CONFIG; sem ela, vale
rem C:\uah\uah.json, se existir (o duplo clique nao passa argumento nenhum).
if not defined UAH_CONFIG if exist "C:\uah\uah.json" (
  set "UAH_CONFIG=C:\uah\uah.json"
  echo Usando a configuracao padrao C:\uah\uah.json
)

rem Vigia junto (F-23/F-25): abre a janela "UAH - Vigia" ao lado, se houver a variavel do token. Sem arquivo de
rem configuracao ele liga assim mesmo, e a pasta dos projetos se escolhe no painel (F-24).
rem Para ligar sem o vigia: set UAH_SEM_VIGIA=1. A janela do vigia e independente: para parar, Ctrl+C nela.
if defined UAH_SEM_VIGIA goto :semvigia
if not defined UAH_TOKEN_CLAUDE (
  echo Vigia NAO ligado: falta a variavel UAH_TOKEN_CLAUDE nesta conta do Windows. Veja as partes 4 e 5 do manual: docs\manual.md
  goto :semvigia
)
rem Se ja houver um vigia ligado, a janela nova avisa e fecha sozinha (trava dentro do vigiar-uah.cmd).
start "UAH - Vigia" "%~dp0vigiar-uah.cmd" %*
echo Vigia ligado em outra janela ("UAH - Vigia").
:semvigia

node src/cli.ts iniciar %*

echo.
echo O hub parou. Se apareceu um erro acima, veja a parte 20 do manual: docs\manual.md
pause
