# MODULES.md — App Finanzas Personal

## Módulo de Voz (`src/modules/voice/`)

### Flujo completo

1. Cliente graba audio (WebM/MP3/WAV, máx 30s, máx 5MB)
2. `POST /voice/parse` — multipart, requiere Bearer token
3. Backend valida MIME type (magic bytes, no confiar en header del cliente) y tamaño
4. Envía audio a OpenAI Whisper API → transcripción en texto
5. Envía transcripción a Claude Haiku → extracción de entidades JSON
6. Valida entidades extraídas con Zod
7. Si confianza ≥ 0.85 → llama `transactionService.create()` → retorna transacción creada
8. Si confianza < 0.85 → retorna borrador para que el cliente pida confirmación

### Respuestas del endpoint

```
POST /voice/parse
Content-Type: multipart/form-data
Authorization: Bearer {accessToken}
Body: { audio: File, budgetId?: string }

// Confianza alta — transacción creada
{ "created": true, "data": { ...transaction }, "voice": { "transcript": "...", "confidence": 0.92 } }

// Confianza baja — pedir confirmación
{ "created": false, "draft": { "amount": 5000, "type": "expense", "description": "almuerzo", "categoryId": "uuid", "date": "2025-06-10" }, "voice": { "transcript": "...", "confidence": 0.71 } }
```

### Prompt Claude Haiku (NLU)

```typescript
const NLU_SYSTEM_PROMPT = `
Eres un extractor de datos financieros. Dada una frase en español chileno,
extrae los datos de una transacción. Responde SOLO con JSON válido, sin texto adicional.

Formato de respuesta:
{
  "amount": number (en pesos chilenos, sin símbolos, solo número),
  "type": "expense" | "income",
  "description": string (descripción corta, máx 100 chars),
  "category": string (una de: Alimentación, Transporte, Vivienda, Salud, Entretenimiento, Educación, Trabajo, Ahorro, Transferencias, Otro),
  "date": string (YYYY-MM-DD, usar fecha de hoy si no se especifica),
  "confidence": number (0.0 a 1.0, qué tan seguro estás de la extracción)
}

Reglas:
- "lucas" = pesos chilenos (1 luca = 1000 pesos)
- "palo" = 1.000.000 pesos
- Si no hay monto claro, confidence = 0.0
- Si el tipo no está claro (¿es gasto o ingreso?), confidence < 0.5
`
```

### Seguridad del módulo de voz

- Rate limit: 30 peticiones / hora por usuario
- Timeout Whisper: 10 segundos | Timeout Claude Haiku: 5 segundos
- Si servicio externo falla: retornar 503, no exponer el error del proveedor
- **El audio NO se guarda** — se procesa en memoria y se descarta
- Loggear solo: `userId`, duración del audio, confianza — **nunca el transcript** (puede tener datos sensibles)
- `transactions.source = 'voice'` y `metadata.voice_transcript` solo si `confidence >= 0.85`

---

## Módulo de Importación CSV (`src/modules/import/`)

### Formatos bancarios chilenos detectados automáticamente

| Banco | Formato fecha | Separador | Cabeceras esperadas |
|-------|--------------|-----------|-------------------|
| Banco Estado | DD/MM/YYYY | `;` | `Fecha;Descripción;Cargo;Abono;Saldo` |
| BCI | DD-MM-YYYY | `,` | `Fecha,Glosa,Cargo,Abono` |
| Santander | DD/MM/YYYY | `;` | `Fecha;Descripción;Monto;Tipo` |
| Scotiabank | YYYY-MM-DD | `,` | `Date,Description,Amount` |
| Itaú | DD/MM/YYYY | `;` | `Fecha;Descripción;Débito;Crédito` |

### Deduplicación

Hash SHA-256 de `userId + transaction_date + amount + normalize(description)`.
`normalize()`: `toLowerCase().replace(/\s+/g, ' ').trim()`
Guardar en `metadata.import_hash`. Constraint UNIQUE como índice parcial en `(user_id, metadata->>'import_hash')`.

### Auto-categorización

1. Buscar en historial del usuario: descripción normalizada → categoría más frecuente (últimos 6 meses)
2. Si no hay historial: comparar contra reglas del sistema (regex con `safe-regex`)
3. Asignar `metadata.auto_category_confidence` (0–100)
4. Si confianza < 80: `metadata.needs_review = true`

### Límites del worker

- Tamaño máximo de archivo: 10MB
- Máximo filas por import: 5.000
- Batch size de inserción: 200 filas
- Timeout total del job: 5 minutos

---

## Módulo de Grupos y Deudas (`src/modules/groups/`)

### Algoritmo de simplificación de deudas (`debt-simplifier.ts`)

```typescript
// Complejidad: O(n log n)
// Input: Map de userId → balance neto (+ = acreedor, - = deudor)
// Output: array mínimo de transferencias para liquidar todo
function simplifyDebts(balances: Map<string, number>): Transfer[] {
  const creditors = new MaxHeap<[string, number]>(([,a], [,b]) => a - b)
  const debtors = new MaxHeap<[string, number]>(([,a], [,b]) => a - b)

  for (const [userId, balance] of balances) {
    if (balance > 0.01) creditors.push([userId, balance])
    else if (balance < -0.01) debtors.push([userId, Math.abs(balance)])
  }

  const transfers: Transfer[] = []
  while (!creditors.isEmpty() && !debtors.isEmpty()) {
    const [creditorId, credit] = creditors.pop()
    const [debtorId, debt] = debtors.pop()
    const amount = Math.min(credit, debt)
    transfers.push({ from: debtorId, to: creditorId, amount: Math.round(amount) })
    if (credit - amount > 0.01) creditors.push([creditorId, credit - amount])
    if (debt - amount > 0.01) debtors.push([debtorId, debt - amount])
  }
  return transfers
}
```

### Tests obligatorios del algoritmo

- Deudas circulares (A→B→C→A)
- Pagos exactos (balance neto = 0)
- Un solo deudor y múltiples acreedores
- Grupo de 2 personas
- Todos deben lo mismo (equal split)
- Montos con decimales

---

## BullMQ — Queues (`src/shared/queue/bullmq.ts`)

### Tipos de jobs

```typescript
export type CsvImportJobData = {
  jobId: string
  userId: string
  fileKey: string
}
export type NotificationJobData = {
  type: 'email' | 'push'
  userId: string
  template: 'email_verification' | 'password_reset' | 'group_invite' |
            'budget_alert' | 'import_complete' | 'expense_added' | 'debt_settled'
  data: Record<string, unknown>
}
export type BudgetAlertJobData = {
  userId: string
  budgetCategoryId: string
  threshold: 80 | 100
  spent: number
  limit: number
  categoryName: string
}
```

### Configuración de reintentos

| Queue | Intentos | Backoff |
|-------|----------|---------|
| csv-import-queue | 3 | exponencial: 1s, 5s, 30s |
| notifications-queue | 3 | fijo: 5s |
| budget-alerts-queue | 2 | fijo: 10s |

---

## Redis — Convención de keys

```
# Auth
auth:refresh:{jti}                              TTL = 30d
auth:email_verify:{token}                       TTL = 24h
auth:pw_reset:{token}                           TTL = 1h
auth:rate:login:{ip}                            TTL = 15min
auth:rate:register:{ip}                         TTL = 1h
auth:lockout:{ip}                               TTL = 30min
auth:rate:api:{userId}                          TTL = 1min

# Presupuestos
budget:summary:{budgetId}                       TTL = 5min
budget:notified:{budgetCategoryId}:{threshold}  TTL = hasta fin del período

# Grupos
group:balances:{groupId}                        TTL = 60s
group:member:{groupId}:{userId}                 TTL = 5min

# Importación
import:status:{jobId}                           TTL = 2s (anti-spam de polling)
import:rate:{userId}:daily                      TTL = fin del día UTC

# Voz
voice:rate:{userId}:hourly                      TTL = 1h
```
