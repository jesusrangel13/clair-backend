# SECURITY.md — App Finanzas Personal

## JWT — Tokens

- **Access token**: RS256, exp 15min, payload `{ sub: userId, email, iat, exp }`
- **Refresh token**: RS256, exp 30 días, payload `{ sub: userId, jti, iat, exp }`
- Access token → retornar en **body**. El cliente lo guarda en memoria. **Nunca localStorage ni sessionStorage.**
- Refresh token → cookie `HttpOnly; Secure; SameSite=Strict; Path=/auth/refresh`
- Rotación obligatoria: cada uso genera nuevo refresh token e invalida el anterior en Redis
- Detección de reuso: si un refresh token ya invalidado se usa → revocar TODA la familia del usuario

## Passwords

- bcrypt con cost factor 12 siempre
- Mínimo 8 caracteres, al menos 1 número y 1 mayúscula
- Login: **tiempo de respuesta constante** aunque el email no exista — usar `bcrypt.compare` igualmente (evitar timing attacks)
- Los endpoints de auth **nunca revelan si un email existe o no** — mismo mensaje en todos los casos

## Validación de inputs

- Zod en absolutamente todos los endpoints — body, params, query y headers relevantes
- Nunca pasar body directo a Prisma sin pasar por Zod (previene mass assignment)
- Límites de longitud: nombres/títulos 200 chars, descripciones 1000 chars, búsquedas 100 chars
- Sanitizar con `trim()` antes de guardar
- Validar `amount > 0` y `amount < 999_999_999`
- Regex de auto-categorización: usar `safe-regex` para validar patrones antes de guardar. Compilar con timeout para prevenir ReDoS

## Headers de seguridad — Helmet (configuración exacta)

```typescript
fastify.register(helmet, {
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'"],
      frameSrc: ["'none'"],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: [],
    },
  },
  hsts: { maxAge: 31536000, includeSubDomains: true, preload: true },
  xFrameOptions: { action: 'deny' },
  xContentTypeOptions: true,
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  permissionsPolicy: {
    camera: [], microphone: [], geolocation: []
    // El módulo de voz necesita micrófono en el CLIENTE, no en el servidor
  },
})
```

## CORS — configuración exacta

```typescript
fastify.register(cors, {
  origin: (origin, callback) => {
    const allowed = env.ALLOWED_ORIGINS.split(',').map(o => o.trim())
    if (!origin || allowed.includes(origin)) {
      callback(null, true)
    } else {
      callback(new Error('CORS not allowed'), false)
    }
  },
  credentials: true,                          // necesario para cookies
  methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  exposedHeaders: ['X-RateLimit-Limit', 'X-RateLimit-Remaining', 'X-RateLimit-Reset'],
  maxAge: 86400,
})
```

## Rate limiting por endpoint

```
POST /auth/login              → 5 req / 15min por IP
POST /auth/register           → 5 req / hora por IP
POST /auth/forgot-password    → 3 req / hora por email
POST /auth/refresh            → 20 req / hora por user_id
POST /voice/parse             → 30 req / hora por user_id
POST /import/upload           → 5 req / día por user_id
POST /groups/:id/invite       → 10 req / hora por user_id
API general autenticada       → 100 req / min por user_id
```

- Contadores en Redis con sliding window
- Headers en response: `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`
- Lockout tras 10 intentos fallidos de login: bloquear 30 minutos (`auth:lockout:{ip}`)

## Datos sensibles — nunca en logs ni responses

- `password_hash`
- Tokens JWT completos (solo loggear el `jti` o primeros 8 chars)
- Access tokens de OAuth
- Claves de API externas
- Números de tarjeta o datos bancarios
- PII en query params (pueden quedar en logs) — usar body o headers

## Gestión de secretos

- Todos los secretos en variables de entorno — nunca hardcodeados
- Railway environment variables para producción
- `.env` en `.gitignore` — verificar con `git-secrets` en CI
- Rotación de claves JWT: soportar múltiples public keys en verificación durante la transición
- Si una clave se compromete: invalidar todos los refresh tokens en Redis y generar nuevo par RSA

## Dependencias

- `npm audit` en CI — falla si hay vulnerabilidades CRITICAL o HIGH
- Dependabot activado
- `package-lock.json` siempre en el repositorio
- No instalar paquetes sin revisar: source en npm, mantenedores, última actualización

## Tests de seguridad obligatorios

```typescript
describe('Security: IDOR prevention', () => {
  it('user A cannot access user B transactions')
  it('user A cannot access user B budgets')
  it('non-member cannot see group expenses')
})

describe('Security: Auth', () => {
  it('expired token returns 401')
  it('invalid signature returns 401')
  it('missing token returns 401')
  it('reused refresh token revokes family')
  it('rate limit triggers after 5 failed logins')
})

describe('Security: Input validation', () => {
  it('rejects amount > 999_999_999')
  it('rejects negative amounts')
  it('rejects description > 1000 chars')
  it('rejects unknown fields (mass assignment)')
})
```
