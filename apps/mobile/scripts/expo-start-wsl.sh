#!/usr/bin/env bash
# Expo Go no celular + Metro rodando no WSL2.
# O QR padrão (172.x) não funciona no telefone — usa IP da rede Wi‑Fi do Windows.
set -euo pipefail

cd "$(dirname "$0")/.."

get_windows_lan_ip() {
  if command -v powershell.exe >/dev/null 2>&1; then
    powershell.exe -NoProfile -Command "
      Get-NetIPAddress -AddressFamily IPv4 |
        Where-Object {
          \$_.IPAddress -notmatch '^(127|169\.254)' -and
          (\$_.PrefixOrigin -eq 'Dhcp' -or \$_.PrefixOrigin -eq 'Manual')
        } |
        Sort-Object InterfaceMetric |
        Select-Object -First 1 -ExpandProperty IPAddress
    " 2>/dev/null | tr -d '\r\n' || true
  fi
}

has_portproxy() {
  if command -v powershell.exe >/dev/null 2>&1; then
    powershell.exe -NoProfile -Command "netsh interface portproxy show all" 2>/dev/null | grep -q "8081" || return 1
    return 0
  fi
  return 1
}

WSL_IP="$(hostname -I | awk '{print $1}')"
WIN_IP="$(get_windows_lan_ip)"

if [[ -z "${WIN_IP}" ]]; then
  echo "⚠ Não foi possível detectar o IP Wi‑Fi do Windows automaticamente."
  echo "  No PowerShell do Windows (ipconfig), copie o IPv4 do adaptador Wi‑Fi e rode:"
  echo "  export REACT_NATIVE_PACKAGER_HOSTNAME=SEU_IP"
  echo "  npx expo start --lan"
  exit 1
fi

export REACT_NATIVE_PACKAGER_HOSTNAME="$WIN_IP"
export EXPO_NO_WEB=1

echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "  Expo (WSL2) — modo LAN"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "  IP Windows (Wi‑Fi):  $WIN_IP"
echo "  IP WSL (interno):    $WSL_IP"
echo "  URL no Expo Go:      exp://${WIN_IP}:8081"
echo ""

if ! has_portproxy; then
  echo "  ⚠ PORTPROXY NÃO DETECTADO — causa comum do \"Something went wrong\"."
  echo "  Rode no PowerShell como Administrador:"
  echo ""
  echo "  netsh interface portproxy add v4tov4 listenport=8081 listenaddress=0.0.0.0 connectport=8081 connectaddress=${WSL_IP}"
  echo ""
  echo "  Teste no celular (Chrome): http://${WIN_IP}:8081"
  echo "  Deve abrir a página do Metro. Se não abrir, o portproxy falta ou o firewall bloqueia."
  echo ""
else
  echo "  ✓ Portproxy 8081 detectado no Windows"
  echo "  Chrome http://${WIN_IP}:8081 → título OK, página branca = normal (não é teste do Expo Go)"
  echo ""
fi

echo "  Erro \"Failed to download remote update\" = bundle ~8 MB não passou pelo portproxy Wi‑Fi."
echo "  Soluções (escolha uma):"
echo "    1. USB: npm run start:adb  → Expo Go: exp://localhost:8081"
echo "    2. Tunnel: npx expo login && npm run start:tunnel"
  echo "  Expo Go: use versão da loja (SDK 54 — projeto atualizado para ~54.0.0)."
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

exec npx expo start --lan --clear "$@"
