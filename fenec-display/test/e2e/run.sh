#!/usr/bin/env bash
# Sobe duas telas virtuais (uma para cada "computador") e roda o teste ponta a ponta.
set -e
cd "$(dirname "$0")"
Xvfb :91 -screen 0 1600x1000x24 >/dev/null 2>&1 & X1=$!
Xvfb :92 -screen 0 1600x1000x24 >/dev/null 2>&1 & X2=$!
trap 'kill $X1 $X2 2>/dev/null' EXIT
sleep 1
node sessao.js
