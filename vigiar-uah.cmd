@echo off
rem Vigia do Universal Agent Hub (UAH, F-23): abre o Claude Code na pasta do projeto quando houver tarefa aprovada.
rem Roda na SUA conta do Windows. Precisa do hub ligado (iniciar-uah.cmd) e da variavel UAH_TOKEN_CLAUDE.
rem Uso: vigiar-uah.cmd [--config C:\caminho\uah.json]   (a pasta dos projetos se escolhe no painel)
rem Sem --config, vale a variavel UAH_CONFIG; sem ela, C:\uah\uah.json, se existir.
rem Com a variavel UAH_TOKEN_VIGIA_SALA, leva tambem as falas da sala de discussao (F-28).
rem O iniciar-uah.cmd liga este vigia junto sempre que UAH_TOKEN_CLAUDE existe. Para parar: Ctrl+C nesta janela.
rem Uma trava de arquivo impede dois vigias ao mesmo tempo (dois abririam a mesma janela duas vezes).
setlocal
cd /d "%~dp0"
if defined UAH_VIGIA_DENTRO goto :principal

set "UAH_VIGIA_DENTRO=1"
set "TRAVA=%TEMP%\uah-vigia.lock"
2>nul (call "%~f0" %* 9>"%TRAVA%") || (
  echo O vigia ja esta ligado em outra janela. Esta vai fechar sozinha.
  timeout /t 5 >nul
)
exit /b 0

:principal
title UAH - Vigia

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js nao encontrado. Instale o Node.js 24.15 ou mais novo e tente de novo.
  pause
  exit /b 0
)

where claude >nul 2>nul
if errorlevel 1 (
  echo Claude Code nao encontrado neste terminal. Instale o Claude Code e abra um terminal novo.
  pause
  exit /b 0
)

rem Mesmo padrao do iniciar-uah.cmd, para o duplo clique funcionar. Um --config passado vale mais que a variavel.
if not defined UAH_CONFIG if exist "C:\uah\uah.json" set "UAH_CONFIG=C:\uah\uah.json"

node src/vigia.ts %*

echo.
echo O vigia parou. Se apareceu um erro acima, veja a parte 20 do manual: docs\manual.md
pause
exit /b 0
