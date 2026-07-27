const { execFileSync } = require('node:child_process');
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');
const outputDirectory = join(root, 'deliverable');
const read = (path) => readFileSync(join(root, path), 'utf8').trim();

function run(command, args) {
  try {
    const commandLine = [command, ...args].join(' ');
    return execFileSync(
      'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',
      ['-NoProfile', '-Command', commandLine],
      {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' }
      }
    ).trim();
  } catch (error) {
    return `${error.stdout || ''}\n${error.stderr || ''}`.trim();
  }
}

const testLog = run('npm.cmd', ['run', 'test:coverage']);
const auditLog = run('npm.cmd', ['audit', '--omit=dev']);
const dockerBuildLog = read('deliverable/docker-build.log');
const dockerRunLog = read('deliverable/docker-run.log');
const dockerPushVersionLog = read('deliverable/docker-push-1.0.0.log');
const dockerPushLatestLog = read('deliverable/docker-push-latest.log');
const files = [
  'src/app.js',
  'src/server.js',
  'src/routes/adoption.router.js',
  'src/controllers/adoption.controller.js',
  'src/services/adoption.service.js',
  'src/repositories/in-memory-adoption.repository.js',
  'src/middlewares/adoption-validation.middleware.js',
  'src/middlewares/error.middleware.js',
  'src/utils/app-error.js'
];

const sourceSections = files
  .map((file) => `### \`${file}\`\n\n\`\`\`javascript\n${read(file)}\n\`\`\``)
  .join('\n\n');

const document = `# Entregable final — API de adopciones

**Alumno:** COMPLETAR NOMBRE Y APELLIDO  
**Curso:** Backend III — Coderhouse  
**Fecha de verificación:** 27 de julio de 2026  
**Repositorio público:** https://github.com/agussfw17/CoderHouseNodeIII  
**Imagen pública:** https://hub.docker.com/r/agussfw17/adoptions-api

## 1. Estructura del proyecto

El proyecto implementa una API REST en capas. El router solo declara rutas y
middlewares; el controlador maneja HTTP; el servicio aplica reglas de negocio;
y el repositorio abstrae la persistencia. Esta separación permite reemplazar la
persistencia real por fakes durante los tests.

\`\`\`text
${read('README.md').match(/```text\n([\s\S]*?)\n```/)[1]}
\`\`\`

## 2. Código de la aplicación

${sourceSections}

## 3. Tests funcionales

Los tests usan Supertest para ejecutar requests contra Express y un repositorio
fake construido con mocks de Vitest. Se validan caminos de éxito, datos
inválidos, recursos inexistentes y errores inesperados de persistencia para
todos los endpoints declarados en \`adoption.router.js\`.

### \`test/adoption.router.test.js\`

\`\`\`javascript
${read('test/adoption.router.test.js')}
\`\`\`

### \`test/in-memory-adoption.repository.test.js\`

\`\`\`javascript
${read('test/in-memory-adoption.repository.test.js')}
\`\`\`

### Configuración de cobertura

\`\`\`javascript
${read('vitest.config.js')}
\`\`\`

### Evidencia real de ejecución

\`\`\`text
${testLog}
\`\`\`

## 4. Dockerización

Se usa una construcción multi-stage basada en Node 22 Alpine. La primera etapa
instala de manera reproducible únicamente las dependencias de producción. La
segunda copia solo los archivos necesarios, ejecuta con el usuario no
privilegiado \`node\` y expone un health check.

### Dockerfile completo

\`\`\`dockerfile
${read('Dockerfile')}
\`\`\`

### .dockerignore completo

\`\`\`text
${read('.dockerignore')}
\`\`\`

### Nombre y tag

\`\`\`text
agussfw17/adoptions-api:1.0.0
\`\`\`

### Construcción

\`\`\`bash
docker build -t agussfw17/adoptions-api:1.0.0 .
\`\`\`

### Evidencia real de construcción

\`\`\`text
${dockerBuildLog}
\`\`\`

### Ejecución

\`\`\`bash
docker run --name adoptions-api -p 8080:8080 agussfw17/adoptions-api:1.0.0
curl http://localhost:8080/health
\`\`\`

Respuesta esperada: \`{"status":"ok"}\`.

### Evidencia real de ejecución

\`\`\`text
${dockerRunLog}
\`\`\`

## 5. Evidencia de ejecución local

\`\`\`text
Health        : ok
CreatedId     : a9609c77-38ae-45af-baf1-94405341c422
AdoptionCount : 1

API de adopciones escuchando en el puerto 3001
\`\`\`

El puerto 3001 se utilizó porque el 8080 estaba ocupado localmente por Oracle
XML DB. Dentro de Docker la aplicación usa normalmente el puerto 8080.

## 6. Escaneo básico de seguridad

\`\`\`text
${auditLog}
\`\`\`

Cuando la imagen esté construida:

\`\`\`bash
docker scout quickview agussfw17/adoptions-api:1.0.0
docker scout cves agussfw17/adoptions-api:1.0.0
\`\`\`

## 7. Publicación

\`\`\`bash
docker login
docker push agussfw17/adoptions-api:1.0.0
docker tag agussfw17/adoptions-api:1.0.0 agussfw17/adoptions-api:latest
docker push agussfw17/adoptions-api:latest
\`\`\`

### Evidencia real de publicación en DockerHub

\`\`\`text
${dockerPushVersionLog}

${dockerPushLatestLog}
\`\`\`

## 8. README completo

${read('README.md')}
`;

mkdirSync(outputDirectory, { recursive: true });
writeFileSync(join(outputDirectory, 'ENTREGABLE_GOOGLE_DOCS.md'), document);
writeFileSync(join(outputDirectory, 'test-coverage.log'), `${testLog}\n`);
writeFileSync(join(outputDirectory, 'npm-audit-production.log'), `${auditLog}\n`);

console.log('Entregable y evidencias generados en deliverable/');
