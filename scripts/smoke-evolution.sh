#!/usr/bin/env bash
# Prueba rápida de Evolution API: crea una instancia temporal, pide su QR, revisa el estado y la borra.
# Uso:  EVOLUTION_API_URL=https://... EVOLUTION_API_KEY=... bash scripts/smoke-evolution.sh
set -euo pipefail
: "${EVOLUTION_API_URL:?Falta EVOLUTION_API_URL}"; : "${EVOLUTION_API_KEY:?Falta EVOLUTION_API_KEY}"
B="${EVOLUTION_API_URL%/}"; N="blitzr-smoketest-$RANDOM"
h=(-H "apikey: $EVOLUTION_API_KEY" -H 'Content-Type: application/json')
echo "1) Crear instancia $N"
curl -fsS -X POST "$B/instance/create" "${h[@]}" -d "{\"instanceName\":\"$N\",\"integration\":\"WHATSAPP-BAILEYS\",\"qrcode\":true}" \
  | python3 -c "import json,sys;d=json.load(sys.stdin);q=d.get('qrcode') or {};print('   estado:',d.get('instance',{}).get('status'),'| QR recibido:', bool(q.get('base64')))"
echo "2) Estado de conexión"; curl -fsS "$B/instance/connectionState/$N" "${h[@]}"; echo
echo "3) Borrar instancia";  curl -fsS -X DELETE "$B/instance/delete/$N" "${h[@]}"; echo
echo "OK: Evolution API responde y la llave funciona."
