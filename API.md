# API.md — App Finanzas Personal

## Endpoints completos

```
# Auth
POST   /auth/register
POST   /auth/verify-email
POST   /auth/resend-verification
POST   /auth/login
POST   /auth/refresh
POST   /auth/logout              ?all=true revoca todas las sesiones
POST   /auth/forgot-password
POST   /auth/reset-password
GET    /auth/google
GET    /auth/google/callback

# Usuarios
GET    /users/me
PATCH  /users/me
PATCH  /users/me/password
PATCH  /users/notifications
DELETE /users/me

# Cuentas
GET    /accounts
POST   /accounts
PATCH  /accounts/:id
DELETE /accounts/:id

# Categorías
GET    /categories               ?type=expense|income|both
POST   /categories
PATCH  /categories/:id
DELETE /categories/:id

# Presupuestos
GET    /budgets                  ?active=true&year=&month=
POST   /budgets
GET    /budgets/:id
GET    /budgets/:id/summary
PATCH  /budgets/:id
DELETE /budgets/:id
POST   /budgets/:id/categories
PATCH  /budgets/:id/categories/:categoryId

# Transacciones
GET    /transactions             ?type=&category_id=&account_id=&from=&to=&search=&cursor=&limit=
POST   /transactions
GET    /transactions/:id
PATCH  /transactions/:id
DELETE /transactions/:id
GET    /transactions/stats       ?from=&to=

# Grupos
GET    /groups
POST   /groups
GET    /groups/:id
PATCH  /groups/:id
DELETE /groups/:id
GET    /groups/:id/members
POST   /groups/:id/invite
GET    /groups/join/:token
DELETE /groups/:id/members/:userId
GET    /groups/:id/balances
GET    /groups/:id/history       ?from=&to=&type=&cursor=
POST   /groups/:id/expenses
GET    /groups/:id/expenses/:expenseId
PATCH  /groups/:id/expenses/:expenseId
DELETE /groups/:id/expenses/:expenseId
POST   /groups/:id/settle

# Importación CSV
POST   /import/upload
GET    /import/:jobId/status
GET    /import/history
GET    /import/rules
POST   /import/rules
DELETE /import/rules/:id

# Voz
POST   /voice/parse

# Infraestructura
GET    /health
GET    /docs                     Solo dev/staging
GET    /metrics                  Protegido con METRICS_TOKEN
GET    /admin/queues             Solo admin — Bull Board
GET    /admin/audit-logs         Solo admin
```

---

## Variables de entorno — todas requeridas

```bash
# Runtime
NODE_ENV=production
PORT=3000
LOG_LEVEL=info

# Base de datos
DATABASE_URL=postgresql://user:pass@host:5432/finanzas
DATABASE_URL_TEST=postgresql://user:pass@host:5432/finanzas_test

# Redis
REDIS_URL=redis://user:pass@host:6379

# JWT (claves RSA en formato PEM, \n escapados)
JWT_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----\n..."
JWT_PUBLIC_KEY="-----BEGIN PUBLIC KEY-----\n..."

# OAuth Google
GOOGLE_CLIENT_ID=xxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-xxx

# Cloudflare R2
R2_ACCOUNT_ID=xxx
R2_ACCESS_KEY_ID=xxx
R2_SECRET_ACCESS_KEY=xxx
R2_BUCKET=finanzas-files
R2_PUBLIC_URL=https://pub-xxx.r2.dev

# Email (Resend)
RESEND_API_KEY=re_xxx
EMAIL_FROM=noreply@tuapp.com

# OpenAI (Whisper STT)
OPENAI_API_KEY=sk-xxx

# Anthropic (Claude Haiku NLU)
ANTHROPIC_API_KEY=sk-ant-xxx

# App
APP_URL=https://api.tuapp.com
FRONTEND_URL=https://tuapp.com
ALLOWED_ORIGINS=https://tuapp.com,https://www.tuapp.com

# Admin / monitoreo
METRICS_TOKEN=token-secreto-para-prometheus
ADMIN_EMAIL=admin@tuapp.com
```

La validación en `src/config/env.ts` debe fallar el arranque si falta cualquier variable requerida.
