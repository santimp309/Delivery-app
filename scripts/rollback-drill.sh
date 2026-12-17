#!/usr/bin/env bash
# Solo recursos efímeros. Ejecutar desde la raíz, sin credenciales del entorno real.
set -euo pipefail
project="delivery-drill-$(openssl rand -hex 6)"
stable="$project-stable"
broken="$project-fault"
export IMAGE_TAG="$stable" FRONTEND_PORT=127.0.0.1:0 CORS_ORIGIN=http://localhost
JWT_SECRET=$(openssl rand -hex 32)
export JWT_SECRET
compose() {
  docker compose --env-file /dev/null -p "$project" -f docker-compose.yml "$@"
}
cleanup() {
  compose down --volumes
  docker image rm "delivery-app-frontend:$broken" "delivery-app-frontend:$stable" "delivery-app-backend:$stable"
}

echo "Proyecto local $project"
compose build backend frontend
trap cleanup EXIT
compose up -d --no-build --wait --wait-timeout 150
base_url() {
  printf 'http://%s' "$(compose port frontend 8080)"
}
verify_health() {
  curl -fsS "$(base_url)/health" | grep -F '"database":"connected"'
  curl -fsS "$(base_url)/api/health" | grep -F '"status":"ok"'
}

echo "Versión estable $stable"
verify_health
# Credenciales efímeras. Nunca imprimir el JWT ni el cuerpo de autenticación.
password=$(openssl rand -hex 20)
account=$(printf '{"name":"Ensayo","email":"drill@example.com","password":"%s"}' "$password")
auth() {
  printf '%s' "$account" | curl -fsS "$(base_url)/api/auth/$1" -H 'Content-Type: application/json' --data-binary @- |
    node -e 'const {token} = JSON.parse(require("fs").readFileSync(0)); if (!token) process.exit(1); process.stdout.write(token)'
}
orders() {
  printf 'Authorization: Bearer %s\n' "$token" | curl -fsS -H @- "$(base_url)/api/orders" "$@"
}
token=$(auth register)
order_id=$(orders -H 'Content-Type: application/json' -d '{"delivery_address":"Ensayo","items":[{"name":"Pan","quantity":2,"unit_price":3}]}' |
  node -e 'const order = JSON.parse(require("fs").readFileSync(0)); if (!order.id || order.total_amount !== 6) process.exit(1); console.log(order.id)')
echo "Pedido creado #$order_id"

# La variante de nginx solo altera el alias de salud. El volumen nunca se cambia.
docker build -t "delivery-app-frontend:$broken" - <<DOCKERFILE
FROM delivery-app-frontend:$stable
USER root
RUN sed -i '/location = \/health {/,/^    }/s|proxy_pass http://backend:3000;|return 503;|' /etc/nginx/nginx.conf && grep -q 'return 503;' /etc/nginx/nginx.conf
USER nginx
DOCKERFILE
echo "Variante local $broken"
IMAGE_TAG="$broken" compose up -d --no-deps --no-build frontend
code=$(curl -sS --retry-connrefused --retry 4 --retry-delay 1 -o /dev/null -w '%{http_code}' "$(base_url)/health")
echo "Smoke de la variante HTTP $code"
test "$code" = 503

echo "Retorno a $stable y recreación del backend con el mismo volumen"
compose up -d --no-build --force-recreate --wait --wait-timeout 150
verify_health
token=$(auth login)
orders | node -e '
  const {orders} = JSON.parse(require("fs").readFileSync(0))
  const id = Number(process.argv[1])
  if (!orders.some(order => order.id === id && order.total_amount === 6 && order.status === "pending")) process.exit(1)
  console.log("Persistencia verificada para pedido #" + id)
' "$order_id"
compose ps
