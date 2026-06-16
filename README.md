# Expenses Tracker Backend

Backend para tracker de gastos personales construido con Node.js, TypeScript y Fastify.

## Requisitos previos

- Node.js >= 18.x
- npm >= 9.x
- PostgreSQL >= 14.x (opcional, para desarrollo)
- Redis >= 6.x (opcional, para caching)

## Setup local

1. Clonar el repositorio
2. Instalar dependencias:
   ```bash
   npm install
   ```
3. Copiar el archivo de variables de entorno:
   ```bash
   cp .env.example .env
   ```
4. Editar `.env` con sus configuraciones locales
5. Iniciar el servidor de desarrollo:
   ```bash
   npm run dev
   ```
6. El servidor estará disponible en `http://localhost:3000`

## Scripts disponibles

- `npm run dev` - Inicia el servidor en modo desarrollo con recarga automática
- `npm run build` - Compila el código TypeScript a JavaScript
- `npm run start` - Inicia el servidor en producción (después de build)
- `npm run test` - Ejecuta los tests
- `npm run lint` - Ejecuta ESLint y Prettier para linting y formato

## Estructura del proyecto

```
src/
├── modules/      # Módulos de la aplicación (auth, gastos, presupuestos, etc.)
├── shared/       # Código compartido entre módulos
├── workers/      # Workers para tareas asíncronas
├── config/       # Configuración de la aplicación
└── index.ts      # Punto de entrada de la aplicación

tests/
├── unit/         # Tests unitarios
└── integration/  # Tests de integración
