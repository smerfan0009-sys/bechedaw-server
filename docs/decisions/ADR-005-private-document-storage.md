# ADR-005: Private Document Storage for NID

## Status
**Proposed** - Requires approval

## Context

Seller verification requires NID (National ID) and business documents. These are sensitive PII documents that must NOT be stored in public image hosting (ImgBB).

Requirements:
- Secure, private storage
- Admin-only access
- Audit trail
- Encryption at rest
- Signed URLs for temporary access
- No public URLs in database

## Decision

### Storage Architecture

```
┌─────────────┐     Upload      ┌──────────────────┐
│   Client    │ ─────────────▶  │  Express Server  │
└─────────────┘   (multipart)   └────────┬─────────┘
                                          │
                    Store object key      │
                                          ▼
                              ┌─────────────────────┐
                              │  Private Storage    │
                              │  (S3 or Local)      │
                              │  Encrypted at rest  │
                              └─────────────────────┘
                                          │
                    Generate signed URL   │
                                          ▼
                              ┌─────────────────────┐
                              │  Admin Access       │
                              │  (5 min expiry)     │
                              └─────────────────────┘
```

### Storage Options

#### Option A: AWS S3 (Production)

```typescript
// S3 Configuration
- Bucket: bechedaw-documents (private, no public access)
- Prefix: documents/
- Encryption: SSE-AES256 (server-side)
- Object Key: documents/{userId}/{docType}-{timestamp}-{random}.{ext}
- Metadata: userId, documentType, originalName

// Access
- Upload: PutObject (server only)
- View: GetObject via signed URL (5 min expiry)
- Delete: DeleteObject (admin only)
```

#### Option B: Local Filesystem (Development)

```typescript
// Local Configuration
- Path: ./private-uploads/ (outside public directory)
- Structure: private-uploads/{userId}/{docType}-{timestamp}-{random}.{ext}
- Access: Proxy route /api/uploads/document/view?key=...
- Encryption: Disk encryption (OS-level)
```

### Database Storage

**Store OBJECT KEYS, not URLs:**

```typescript
// User document
interface User {
  nidDocumentKey: string | null;  // e.g., "documents/user123/nid-1234567890.jpg"
}

// SellerApplication document
interface SellerApplication {
  nidDocumentKey: string;  // Same key, copied to user on approval
}
```

**NEVER store signed URLs in database** - they expire.

### Access Control

```typescript
// GET /api/uploads/document/:key
// Middleware: requireAuth → requireRole("admin")

async function serveDocument(req: AuthenticatedRequest, res: Response) {
  const { key } = req.params;
  
  // Verify key exists in DB
  const doc = await db.collection("users").findOne({ nidDocumentKey: key });
  const app = await db.collection("sellerApplications").findOne({ nidDocumentKey: key });
  
  if (!doc && !app) throw new NotFoundError("Document not found");
  
  // Generate signed URL
  const url = await storage.generateSignedUrl(key, 300); // 5 min
  
  // Log access
  await db.collection("auditLogs").insertOne({
    action: "document_access",
    userId: req.user._id,
    targetKey: key,
    ip: req.ip,
    timestamp: new Date(),
  });
  
  if (url.startsWith("http")) {
    return res.redirect(url);
  }
  // Local proxy...
}
```

### Security Rules

| Rule | Implementation |
|------|----------------|
| No public access | S3 bucket policy denies public; local files outside public dir |
| Admin only | Middleware checks role=admin |
| Short expiry | Signed URLs: 5 minutes (300s) |
| Encryption at rest | S3 SSE-AES256; local disk encryption |
| Audit trail | Every access logged with user, IP, timestamp |
| No key in URL | Keys only in DB, URLs generated on-demand |
| Virus scan | Planned for production (ClamAV) |

## Consequences

### Positive
- Strong security for sensitive documents
- Admin-only access with audit trail
- Flexible storage backend (S3/local)
- No accidental public exposure
- Complies with data protection principles

### Negative
- Additional infrastructure (S3) for production
- Slightly more complex than public hosting
- Admin must use signed URLs to view

### Risks
- **Key leakage** → Keys not sensitive alone, need signed URL + auth
- **Storage cost** → Minimal for documents
- **Availability** → S3 99.99% availability; local needs backup

## Alternatives Considered

| Alternative | Rejected Because |
|-------------|------------------|
| ImgBB for documents | Public hosting, no access control |
| Base64 in database | Bloat, not scalable, no streaming |
| Public URL with UUID | Security through obscurity, not secure |
| Third-party doc service | Cost, vendor lock-in |

## Implementation Notes

1. **Environment-driven storage**: `STORAGE_TYPE=s3|local`
2. **Local dev**: Files in `./private-uploads/`, served via proxy route
3. **Production**: S3 with IAM roles, bucket policies
4. **Migration**: Can move from local to S3 by changing env var
5. **Cleanup**: Orphaned keys cleaned by admin or scheduled job

## Related Documents
- [Integrations](07-integrations.md)
- [Security](08-security.md)
- [Database Design](04-database.md)

## Approval Required
- [ ] Architecture review
- [ ] Security review
- [ ] Infrastructure approval (S3 bucket)
- [ ] Implementation can begin