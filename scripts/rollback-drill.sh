#!/usr/bin/env bash
# Solo recursos efímeros. Ejecutar desde la raíz, sin credenciales del entorno real.
set -euo pipefail
project="delivery-drill-$(openssl rand -hex 6)"
stable="$project-v1.0.0"
broken="$project-v1.1.0-fault"
scratch=$(mktemp -d)
export IMAGE_TAG="$stable" FRONTEND_PORT=127.0.0.1:0 CORS_ORIGIN=http://localhost
JWT_SECRET=$(openssl rand -hex 32)
export JWT_SECRET
compose() {
  docker compose --env-file /dev/null -p "$project" -f docker-compose.yml "$@"
}
cleanup() {
  if [[ -f "$scratch/snapshot.db" ]]; then unlink "$scratch/snapshot.db"; fi
  rmdir "$scratch"
  compose down --volumes
  for image in "frontend:$broken" "frontend:$stable" "backend:$stable"; do
    if docker image inspect "delivery-app-$image" >/dev/null 2>&1; then
      docker image rm "delivery-app-$image"
    fi
  done
}

echo "Simulación sin GHCR. Proyecto local $project"
trap cleanup EXIT
compose build backend frontend
compose up -d --no-build --wait --wait-timeout 150
base_url() {
  printf 'http://%s' "$(compose port frontend 8080)"
}
verify_health() {
  for endpoint in /health /api/health; do
    response=$(curl -fsS -w ' HTTP %{http_code}' "$(base_url)$endpoint")
    echo "$endpoint $response"
    test "$response" = '{"status":"ok","database":"connected"} HTTP 200'
  done
}

echo "Versión estable $stable"
compose ps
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
backend_id=$(compose ps -q backend)
volume_name() {
  docker inspect --format '{{range .Mounts}}{{if eq .Destination "/app/data"}}{{.Name}}{{end}}{{end}}' "$(compose ps -q backend)"
}
volume=$(volume_name)
test -n "$volume"
echo "Volumen SQLite $volume"
compose exec -T backend npm run backup
snapshot=$(compose exec -T backend sh -ec 'set -- /app/data/backups/delivery-*.db; test "$#" = 1; test -s "$1"; echo "$1"')
compose cp "backend:$snapshot" "$scratch/snapshot.db"
test -s "$scratch/snapshot.db"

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
test "$(compose ps -q backend)" != "$backend_id"
test "$(volume_name)" = "$volume"
echo "Backend recreado sobre $volume"
verify_health
verify_order() {
  token=$(auth login)
  orders | node -e '
    const {orders} = JSON.parse(require("fs").readFileSync(0))
    const id = Number(process.argv[1])
    if (!orders.some(order => order.id === id && order.total_amount === 6 && order.status === "pending")) process.exit(1)
    console.log("Pedido verificado #" + id + ", total 6, pending")
  ' "$order_id"
}
verify_order
echo "Persistencia verificada antes de restaurar"

# La cancelación permite distinguir el respaldo del estado más reciente.
printf 'Authorization: Bearer %s\n' "$token" |
  curl -fsS -H @- -X PATCH -H 'Content-Type: application/json' -d '{"status":"cancelled"}' \
    "$(base_url)/api/orders/$order_id/status" |
  node -e 'if (JSON.parse(require("fs").readFileSync(0)).status !== "cancelled") process.exit(1)'
echo "Pedido #$order_id cancelado después de la copia"
compose stop frontend backend
compose run --rm -T --no-deps -u root --entrypoint sh backend -ec '
  cd /app/data
  cat > restore.db
  test -s restore.db
  node -e "const D=require(\"better-sqlite3\");const db=new D(\"restore.db\",{readonly:true});if(db.pragma(\"integrity_check\",{simple:true})!==\"ok\")process.exit(1)"
  chown node:node restore.db
  rm -f delivery.db-wal delivery.db-shm
  mv restore.db delivery.db
' < "$scratch/snapshot.db"
compose up -d --no-build --force-recreate --wait --wait-timeout 150
verify_health
verify_order
echo "Restauración comprobada con integrity_check y pedido recuperado"
compose ps
