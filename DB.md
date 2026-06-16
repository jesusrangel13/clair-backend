# DB.md — App Finanzas Personal

## Convenciones de nombres

- Modelos Prisma: `PascalCase` (ej: `BudgetCategory`)
- Tablas DB: `snake_case` via `@@map` (ej: `budget_categories`)
- Campos Prisma: `camelCase` (ej: `createdAt`)
- Columnas DB: `snake_case` via `@map` (ej: `created_at`)

## Moneda y decimales

- Moneda por defecto: `CLP` (sin decimales en la práctica)
- Almacenar como `Decimal` en Prisma / `numeric(12,2)` en PostgreSQL
- Sin conversión de moneda en el backend — guardar en la moneda original
- Para CLP: presentar al cliente como enteros

## Zona horaria

- `timestamptz` para todos los timestamps — almacenar en UTC
- `transaction_date` es tipo `date` (sin hora) — la hora es irrelevante para finanzas
- Conversión a zona horaria del usuario se hace en el cliente

## Patrones Prisma obligatorios

```typescript
// NUNCA seleccionar password_hash en queries al cliente
const user = await prisma.user.findUnique({
  where: { id },
  omit: { passwordHash: true }
})

// SIEMPRE incluir userId como primer filtro
const transactions = await prisma.transaction.findMany({
  where: {
    userId: request.user.id,  // siempre primero
    deletedAt: null,          // excluir soft deletes
    ...filters
  }
})

// Paginación cursor-based
const items = await prisma.transaction.findMany({
  where: { userId, deletedAt: null, ...(cursor && { id: { lt: cursor } }) },
  take: limit + 1,  // +1 para saber si hay más
  orderBy: { transactionDate: 'desc' },
})
const hasMore = items.length > limit

// Operaciones compuestas — SIEMPRE en $transaction
await prisma.$transaction(async (tx) => {
  await tx.transaction.create({ data: { ...transactionData } })
  await tx.account.update({
    where: { id: accountId, userId: request.user.id },
    data: { balance: { increment: isExpense ? -amount : amount } }
  })
  await tx.budgetCategory.update({
    where: { id: budgetCategoryId },
    data: { amountSpent: { increment: amount } }
  })
})
```

## Índices requeridos

```sql
-- Búsquedas frecuentes
CREATE INDEX idx_transactions_user_date ON transactions(user_id, transaction_date DESC);
CREATE INDEX idx_transactions_user_category ON transactions(user_id, category_id);
CREATE INDEX idx_transactions_budget ON transactions(budget_id);
CREATE INDEX idx_transactions_source ON transactions(user_id, source);
CREATE INDEX idx_budget_categories_budget ON budget_categories(budget_id);
CREATE INDEX idx_group_members_user ON group_members(user_id, status);
CREATE INDEX idx_expense_splits_user ON expense_splits(user_id, is_settled);
CREATE INDEX idx_audit_logs_user_action ON audit_logs(user_id, action, created_at DESC);

-- Búsqueda full-text en descripciones (español)
CREATE INDEX idx_transactions_description_gin ON transactions USING gin(to_tsvector('spanish', description));
```

## Campos críticos por tabla

**transactions**
- `source`: `manual | import | group | voice` — siempre registrar el origen
- `metadata jsonb`: `{ import_hash, needs_review, auto_category_confidence, voice_transcript, voice_confidence }`
- `deleted_at`: soft delete obligatorio

**categories**
- `is_system boolean`: las categorías del sistema no pueden ser editadas ni eliminadas por el usuario
- Categorías del sistema a crear al registrar usuario: `Alimentación, Transporte, Vivienda, Salud, Entretenimiento, Educación, Trabajo, Ahorro, Transferencias`

**import_jobs**
- `errors jsonb`: array de `{ row: number, field: string, message: string }` — guardar máximo los primeros 100 errores

## Migraciones en producción

- Usar `prisma migrate deploy` (no `dev`) en CI/CD
- Migraciones solo aditivas si es posible (añadir columnas con DEFAULT, no quitar)
- Para columnas NOT NULL sin DEFAULT — hacerlo en 3 pasos:
  1. Añadir columna nullable
  2. Backfill con los datos correctos
  3. Añadir constraint NOT NULL en migración separada
- Nunca renombrar tablas o columnas directamente — crear nueva, copiar datos, deprecar vieja
- Tener script de rollback para cada migración crítica

## Estrategia de testing — DB

```typescript
// tests/helpers/test-db.ts
// Base de datos separada: DATABASE_URL_TEST
// Antes de cada test suite: prisma.migrate.reset()
// Factories: createUser(), createBudget(), createGroup()
// Nunca mockear la base de datos en integration tests — usar la DB real de test
```

## Cobertura mínima de tests

| Módulo | Cobertura | Tipo |
|--------|-----------|------|
| auth service | 90% | Unit |
| debt-simplifier | 100% | Unit |
| transaction service | 85% | Unit + Integration |
| groups service | 80% | Unit + Integration |
| csv worker | 75% | Unit + Integration |
| voice service | 70% | Unit (mocks Whisper y Claude) |
| Endpoints críticos | — | Integration (Supertest) |
