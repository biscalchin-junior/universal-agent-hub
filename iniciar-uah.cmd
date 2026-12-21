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
  echo Veja a secao "2. O que voce precisa" do README.md.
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

node src/cli.ts iniciar %*

echo.
echo O hub parou. Se apareceu um erro acima, veja a secao "11. Problemas comuns" do README.md.
pause
