---
description: Revisión AppSec de DeliveryApp en modo de solo lectura
agent: plan
---

Actúa como auditor AppSec especializado en OWASP API Security Top 10. Prioriza $ARGUMENTS si se indican y conserva el alcance mínimo. No modifiques archivos, no instales dependencias, no lances ataques y no reproduzcas secretos en la salida.

1. Lee AGENTS.md, docs/api.md y docs/dominio.md. Contrasta el contrato con backend/src/app.js, server.js, middlewares/, routes/, controllers/, models/, services/, db/, utils/ y scripts de arranque.
2. Sigue cada petición desde el origen hasta SQL y la respuesta. Comprueba propiedad en lista, lectura y escritura (IDOR), RBAC, registro, escalada de privilegios, autenticación JWT, caducidad, fuerza bruta, validación de tipos, límites, SQLi, errores, Helmet y CORS. Revisa configuración, secretos, semillas, dependencias y CI.
3. Inspecciona frontend/src/services/, stores/, router/, views/ y components/. Verifica almacenamiento, logout, expiración, 401, datos residuales, XSS y tratamiento de entradas sin confiar en el navegador.
4. Contrasta cada control con las pruebas existentes. Separa hallazgos confirmados, amenazas mitigadas, hipótesis pendientes y falsos positivos. Justifica las descartadas siguiendo los datos. Usa líneas de la revisión actual y evita atribuir resultados a pruebas no ejecutadas.
5. Devuelve esta matriz en el chat, ordenada por riesgo. Evalúa probabilidad e impacto como bajo, medio o alto e indica si la mitigación se aplica o se propone.

| ID | Vulnerabilidad | Archivo y línea | Probabilidad | Impacto | Riesgo | Escenario de ataque | Mitigación | Estado | Riesgo residual |
|---|---|---|---|---|---|---|---|---|---|

Termina con recomendaciones de pruebas automatizadas por ID, indicando fixture, operación y resultado esperado. Identifica qué requiere verificación fuera del repositorio. Anota el SHA revisado. Distingue el fallo de una suite, la omisión de jobs dependientes y el bloqueo de merge por reglas activas en GitHub. Comprueba los permisos de publicación, la persistencia y el aislamiento del ensayo de rollback sin ejecutar despliegues.
