#!/bin/sh
set -e

node src/db/migrations.js

exec node src/server.js
