# ADR-006: API Contract Management

## Status
**Proposed** - Requires approval

## Context

Bechedaw.com has two repositories (client/server) that must agree on API contracts. Need a single source of truth to prevent drift and ensure consistency.

## Decision

### Single Source of Truth: OpenAPI 3.1 Specification

**Location**: `bechedaw-server/docs/api/openapi.yaml`

All API documentation, client integration, and testing derive from this specification.

### Contract Management Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                    bechedaw-server                              │
│  ┌─────────────┐    Generates     ┌─────────────────────────┐  │
│  │  Source     │ ──────────────▶  │  openapi.yaml           │  │
│  │  (Zod       │   (zod-openapi)  │  (OpenAPI 3.1)          │  │
│  │   schemas)  │                  │                         │  │
│  └─────────────┘                  └───────────┬─────────────┘  │
└────────────────────────────────────────────────┼────────────────┘
                                                 │
                          Publish/Copy            │
                                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│                    bechedaw-client                              │
│  ┌─────────────┐    Consumes       ┌─────────────────────────┐  │
│  │  TypeScript │ ◀───────────────  │  openapi.yaml (ref)     │  │
│  │  Types      │   (manual/generate)│                         │  │
│  └─────────────┘                   └─────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

### Generation Strategy

**Server**: Generate from Zod validation schemas using `zod-openapi`

```typescript
// Example: src/modules/listing/listing.validation.ts
import { createZodDto, extendZodWithOpenApi } from "nestjs-zod"; // or zod-openapi
import { z } from "zod";
import { extendApi } from "@anatine/zod-openapi";

extendZodWithOpenApi(z);

export const createListingSchema = extendApi(
  z.object({
    body: z.object({
      title: z.string().min(3).max(100).openapi({ example: "iPhone 13 Pro" }),
      description: z.string().min(10).max(5000),
      categoryId: z.string().regex(/^[0-9a-fA-F]{24}$/),
      condition: z.enum(["new", "like-new", "used", "refurbished"]),
      price: z.number().int().positive().max(10000000),
      location: z.string().min(2).max(100),
      images: z.array(z.string().url()).min(1).max(10),
    }),
  }),
  { title: "CreateListingRequest" }
);

// Generate OpenAPI from all schemas
// Script: npm run openapi:generate
```

**Client**: Reference or generate TypeScript types

Option 1: Manual reference (simpler)
```typescript
// bechedaw-client/src/types/api.ts
// Import from server spec or maintain minimal types
interface CreateListingRequest {
  title: string;
  description: string;
  categoryId: string;
  condition: "new" | "like-new" | "used" | "refurbished";
  price: number;
  location: string;
  images: string[];
}
```

Option 2: Generate with `openapi-typescript` (more robust)
```bash
npx openapi-typescript ./openapi.yaml -o src/types/api.generated.ts
```

### Contract Contents

The OpenAPI spec MUST include:
- All endpoints with methods, paths, parameters
- Request/response schemas (from Zod)
- Security schemes (Bearer JWT)
- Error responses
- Examples
- Tags for grouping

### Versioning

- API version in URL: `/api/v1/` (future-proofing)
- Current: v1 (implicit)
- Breaking changes require v2
- Spec version tracks API version

### Validation

**Server**: Zod middleware validates every request
```typescript
app.post("/api/listings", 
  requireAuth, 
  requireApprovedSeller, 
  validate(createListingSchema), // Zod validation
  listingController.create
);
```

**Client**: TypeScript types + runtime validation (optional)
```typescript
// Client can validate before sending
const result = createListingSchema.shape.body.safeParse(formData);
if (!result.success) showErrors(result.error);
```

### Documentation

- **OpenAPI spec**: `docs/api/openapi.yaml` (authoritative)
- **Generated HTML**: `docs/api/index.html` (via Swagger UI/Redoc)
- **Client docs**: Reference server spec, don't duplicate

## Consequences

### Positive
- Single source of truth prevents drift
- Zod schemas used for both validation and documentation
- Type-safe client integration possible
- Automated testing against contract
- Clear upgrade path for versioning

### Negative
- Additional tooling (zod-openapi)
- Generation step in build pipeline
- Must keep spec updated with code changes

### Risks
- **Spec drift** → CI check: `npm run openapi:validate`
- **Breaking changes** → Versioning policy, deprecation notices
- **Complex schemas** → Keep Zod schemas as source, not hand-written OpenAPI

## Alternatives Considered

| Alternative | Rejected Because |
|-------------|------------------|
| Manual Markdown API docs | Drifts from code, no validation |
| Separate client/server specs | Guaranteed inconsistency |
| tRPC | Adds framework, not REST |
| GraphQL | Overkill, not needed |

## Implementation Notes

1. **Zod schemas are the source** - OpenAPI generated from them
2. **Validation schemas** in each module (`*.validation.ts`)
3. **Generation script** in package.json:
   ```json
   "scripts": {
     "openapi:generate": "ts-node scripts/generate-openapi.ts",
     "openapi:validate": "swagger-cli validate docs/api/openapi.yaml"
   }
   ```
4. **CI pipeline** runs validation on every PR
5. **Client** references spec or generated types

## Related Documents
- [Architecture](02-architecture.md)
- [Folder Structure](03-folder-structure.md)
- [API Specification](api/openapi.yaml)

## Approval Required
- [ ] Architecture review
- [ ] Team agreement on tooling
- [ ] Implementation can begin