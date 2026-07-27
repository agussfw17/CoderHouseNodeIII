# API de adopciones — Entregable Backend III

API REST desarrollada con Node.js y Express. Incluye tests funcionales de todos
los endpoints del router de adopciones, dependencias externas aisladas mediante
un repositorio fake, cobertura automática y una imagen Docker optimizada.

## Enlaces públicos

- Repositorio GitHub: https://github.com/agussfw17/CoderHouseNodeIII
- Imagen DockerHub: https://hub.docker.com/r/agussfw17/adoptions-api

## Tecnologías

- Node.js 22
- Express 5
- Vitest 4 y V8 Coverage
- Supertest
- Docker con Node Alpine

## Estructura del proyecto

```text
.
|-- src/
|   |-- controllers/
|   |   `-- adoption.controller.js
|   |-- middlewares/
|   |   |-- adoption-validation.middleware.js
|   |   `-- error.middleware.js
|   |-- repositories/
|   |   `-- in-memory-adoption.repository.js
|   |-- routes/
|   |   `-- adoption.router.js
|   |-- services/
|   |   `-- adoption.service.js
|   |-- utils/
|   |   `-- app-error.js
|   |-- app.js
|   `-- server.js
|-- test/
|   |-- adoption.router.test.js
|   `-- in-memory-adoption.repository.test.js
|-- .dockerignore
|-- .gitignore
|-- Dockerfile
|-- package-lock.json
|-- package.json
|-- README.md
`-- vitest.config.js
```

- `routes`: declara los endpoints HTTP.
- `controllers`: transforma requests y responses.
- `services`: contiene las reglas de negocio.
- `repositories`: abstrae la persistencia; la implementación incluida usa memoria.
- `middlewares`: valida datos y centraliza errores.
- `test`: contiene tests funcionales HTTP y tests del fake en memoria.
- `vitest.config.js`: configura cobertura y umbrales mínimos.

## Endpoints

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/health` | Comprueba el estado del servicio |
| `GET` | `/api/adoptions` | Lista las adopciones |
| `GET` | `/api/adoptions/:id` | Obtiene una adopción |
| `POST` | `/api/adoptions` | Crea una adopción |
| `PUT` | `/api/adoptions/:id` | Actualiza total o parcialmente una adopción |
| `DELETE` | `/api/adoptions/:id` | Elimina una adopción |

Los identificadores son UUID. Los estados permitidos son `pending`, `approved`
y `rejected`.

Ejemplo de creación:

```bash
curl -X POST http://localhost:8080/api/adoptions \
  -H "Content-Type: application/json" \
  -d '{"petName":"Milo","adopterName":"Ana","status":"pending"}'
```

## Ejecución local

Requisitos: Node.js 20 o superior.

```bash
npm ci
npm start
```

La API queda disponible en `http://localhost:8080`. Para elegir otro puerto:

```powershell
$env:PORT=3001
npm start
```

## Tests

Instalar las dependencias y ejecutar:

```bash
npm ci
npm test
```

Para generar el informe de cobertura:

```bash
npm run test:coverage
```

El reporte HTML queda en `coverage/index.html`.

Los tests funcionales usan Supertest para hacer requests HTTP a la aplicación
sin abrir un puerto. Cada prueba recibe un repositorio fake cuyas funciones son
mocks de Vitest. De esta forma no depende de MongoDB, una API externa ni datos
compartidos.

La batería cubre:

- Listado correcto y error del repositorio.
- Consulta individual, UUID inválido, inexistencia y error interno.
- Creación válida, estado predeterminado, estados permitidos, campos faltantes
  y error de persistencia.
- Actualización completa y parcial, datos inválidos, inexistencia y error.
- Eliminación correcta, UUID inválido, inexistencia y error.
- Health check y rutas inexistentes.
- Operaciones y aislamiento de referencias del repositorio en memoria.

Resultado verificado:

```text
Test Files  2 passed (2)
Tests       30 passed (30)

Statements : 100%
Branches   : 100%
Functions  : 100%
Lines      : 100%
```

## Docker

### Construir la imagen

```bash
docker build -t agussfw17/adoptions-api:1.0.0 .
```

### Ejecutar el contenedor

```bash
docker run --name adoptions-api -p 8080:8080 \
  agussfw17/adoptions-api:1.0.0
```

Comprobar el servicio:

```bash
curl http://localhost:8080/health
```

Respuesta esperada:

```json
{"status":"ok"}
```

Detener y eliminar el contenedor:

```bash
docker stop adoptions-api
docker rm adoptions-api
```

### Publicar en DockerHub

```bash
docker login
docker push agussfw17/adoptions-api:1.0.0
docker tag agussfw17/adoptions-api:1.0.0 agussfw17/adoptions-api:latest
docker push agussfw17/adoptions-api:latest
```

La página pública tendrá el formato:

```text
https://hub.docker.com/r/agussfw17/adoptions-api
```

### Escaneo de seguridad

Dependencias de producción:

```bash
npm audit --omit=dev
```

Resultado verificado:

```text
found 0 vulnerabilities
```

Escaneo de la imagen, una vez construida:

```bash
docker scout quickview agussfw17/adoptions-api:1.0.0
docker scout cves agussfw17/adoptions-api:1.0.0
```

## Decisiones de optimización de Docker

- `node:22-alpine` reduce el tamaño de la imagen base.
- La etapa `dependencies` separa la instalación y aprovecha la caché de capas.
- `npm ci --omit=dev` instala exactamente el lockfile y excluye Vitest,
  Supertest y herramientas que no son necesarias en producción.
- La etapa final copia únicamente las dependencias de producción y `src`.
- El proceso se ejecuta con el usuario sin privilegios `node`.
- `.dockerignore` evita enviar dependencias, cobertura, Git y documentación al
  contexto de construcción.
- `HEALTHCHECK` verifica que la API responda correctamente.
- La aplicación maneja `SIGTERM` para cerrar de forma ordenada.

## Evidencia local

Ejecución directa con `PORT=3001 npm start`:

```text
Health        : ok
CreatedId     : a9609c77-38ae-45af-baf1-94405341c422
AdoptionCount : 1

API de adopciones escuchando en el puerto 3001
```

Construcción y ejecución verificadas con Docker Desktop 4.83.0:

```text
Image=[agussfw17/adoptions-api:1.0.0 agussfw17/adoptions-api:latest]
Size=58081085 bytes
HTTPHealth=ok
DockerHealth=healthy
API de adopciones escuchando en el puerto 8080
```

Los logs completos se encuentran en `deliverable/docker-build.log` y
`deliverable/docker-run.log`.

## Persistencia

Este entregable usa almacenamiento en memoria para que sea autocontenido y para
demostrar claramente el uso de fakes. Los datos se reinician cada vez que se
reinicia el proceso o contenedor.
