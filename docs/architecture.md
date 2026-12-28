# Architecture Overview

## Summary

This project is a single Express application that exposes ERP-related APIs backed by MySQL.

There are two implementation styles living side by side:

- Legacy route handlers defined directly in `app.js`
- Newer v2 resources organized into route, controller, service, and model layers under `src/`

## Runtime Flow

The request flow is:

1. `app.js` creates the Express app
2. Global middleware is applied:
   `cors`, JSON/body parsing, URL-encoded parsing, request logging, static logo serving
3. Requests are routed either to:
   legacy handlers in `app.js`, or modular v2 routers in `src/routes` and `src/modules`
4. v2 controllers call services
5. Services call models or repository-style data access code
6. Database operations use the MySQL pool from [src/config/db.js](/d:/project/express_erp/src/config/db.js)
7. Errors fall through to [src/middlewares/error.middleware.js](/d:/project/express_erp/src/middlewares/error.middleware.js)

## Main Layers

### 1. Application Entry

[app.js](/d:/project/express_erp/app.js) is the current application entry point and still contains a large amount of active business routing logic.

Responsibilities include:

- creating the Express server
- configuring middleware
- configuring file uploads
- registering v2 routers
- defining legacy `/api/*` endpoints
- registering the global error middleware
- starting the HTTP server on port `3001`

### 2. Database Layer

[src/config/db-config.cjs](/d:/project/express_erp/src/config/db-config.cjs) is the canonical source for MySQL connection settings and pool options. It reads:

- `DB_HOST`
- `DB_PORT` (defaults to `3306`)
- `DB_USER`
- `DB_PASSWORD`
- `DB_DATABASE`

The ESM pool in [src/config/db.js](/d:/project/express_erp/src/config/db.js), legacy callback and promise pool adapters, and Knex configuration all derive their settings from this module. The adapters keep their existing APIs. MySQL2 and Knex still maintain separate pool instances, so their connection limits apply per pool rather than as one process-wide limit.

## Global Audit Log

Cross-resource audit entries are stored in `audit_log`. The table uses:

- `operation_name` for a stable application-defined operation code in uppercase `ABC_DEF` format, such as `UPDATE_PRODUK` or `CORRECT_ATTENDANCE`
- `entity_id` for the primary entity ID associated with the operation
- `changes` for an `affected` array that records each changed entity and record
- `changed_by` and `changed_at` for the actor and timestamp

Each `affected` item uses the entity/table name, its record ID, and a direct map of field-level before/after values:

```json
{
  "affected": [
    {
      "entity": "produk",
      "record_id": 42,
      "changes": {
        "aktif": { "before": 0, "after": 1 }
      }
    }
  ]
}
```

An operation affecting multiple records or tables adds items to the same array. Keep operation names stable in application code; do not use table names or CRUD actions as separate `audit_log` columns. For contextual metadata such as an attendance correction reason, add the metadata to the corresponding affected item while keeping `changes` reserved for field diffs.

Use the shared helpers in [src/utils/audit.util.js](/d:/project/express_erp/src/utils/audit.util.js) where appropriate, and write audit rows in the same transaction as the business mutation. Serialize `changes` to JSON when inserting/updating through Knex or MySQL2. Migration `20261228153000_redesign_audit_log.js` converts existing audit rows, moves attendance correction history into the global log, and removes the dedicated attendance audit table.

The protected `GET /api/v2/audit-log` endpoint provides server-side filtering by operation, affected entity type, actor, and date or time range, with bounded pagination. It accepts date-only boundaries or UTC timestamps in `YYYY-MM-DD HH:mm:ss` format. The endpoint is restricted to owner and super roles. The `/log` page is available from the Main navigation to those same roles and expands each operation to show affected records, field-level before/after values, and correction notes.

#### Main table tools

- The table toolbar's shared **Filter** tool (`MyFilter`) contains operation, entity type, actor, and period controls. Filtering and pagination are performed by the API.
- Operations are multi-select checkboxes inside collapsible sections grouped by entity. Group membership is defined in the application, not inferred from audit rows; for example, `UPDATE_PRODUK` and `DELETE_PRODUK` are both in the `produk` group. Each entity section has a three-state checkbox in its title row to select or clear all its operations; individual operations can also be toggled. Selecting multiple operations matches any selected operation. An operation affecting multiple entities can appear in each applicable section.
- The period tool offers **Hari Ini**, **Minggu Ini**, and **Bulan Ini** presets, plus previous/next period navigation. Current periods run from their local start through now; navigating to a past period selects its full calendar range. Custom start/end date-time selectors are also available, with a clear-period control; values are sent to the API as UTC timestamps.
- Filter-control edits are drafts and do not affect the table until **Terapkan** is pressed. **Reset perubahan** restores the last applied values, and closing the filter popover discards unapplied edits. The filter count and dismissible chips represent only applied filters; closing a chip removes only that applied filter. The period chip clears both time boundaries.
- The clear badge removes every applied filter and returns pagination to the first page. Applying filters or removing an active chip also returns pagination to the first page.

### 3. Legacy Repository Layer

The [repositories](/d:/project/express_erp/repositories) directory contains many `.cjs` modules used directly by `app.js`.

Typical pattern:

- route is declared in `app.js`
- route calls repository method such as `list`, `create`, `update`, or `destroy`
- response is formatted inline in the route handler

This layer appears to represent the original implementation style.

### 4. v2 Modular Layer

The newer code under [src](/d:/project/express_erp/src) follows a more structured layout.

Typical v2 path:

- route file receives the request
- controller validates request input and translates HTTP concerns
- service contains business logic
- model performs data access

Examples:

- [src/routes/proyek.routes.js](/d:/project/express_erp/src/routes/proyek.routes.js)
- [src/controllers/proyek.controller.js](/d:/project/express_erp/src/controllers/proyek.controller.js)
- [src/services/proyek.service.js](/d:/project/express_erp/src/services/proyek.service.js)
- [src/models/proyek.model.js](/d:/project/express_erp/src/models/proyek.model.js)

## Reusable CRUD Pattern

Some v2 modules use a shared CRUD generator from:

- [src/modules/default/default.route.js](/d:/project/express_erp/src/modules/default/default.route.js)
- [src/modules/default/default.controller.js](/d:/project/express_erp/src/modules/default/default.controller.js)

This pattern provides standard endpoints:

- `GET /`
- `POST /`
- `GET /:id`
- `PATCH /:id`
- `DELETE /:id`

The COA modules are examples of this reusable approach.

## API Segments

### Legacy `/api/*`

The legacy API covers many ERP domains, including:

- master data such as bank, vendor, customer, user, peran
- project operations such as proyek, subproyek, keranjangproyek, pembayaranproyek, pengeluaranproyek
- inventory flows such as produk, stok, produkmasuk, produkkeluar
- reporting and summary endpoints such as omset and total calculations

The legacy `GET /api/pembayaranproyek` endpoint accepts `id_proyek`,
`id_perusahaan`, `hide`, `id_metodepembayaran`, `monthyear`, `start`, `end`,
`billingStart`, `billingEnd`, `status`, and `asc` filters. `start` and `end`
filter settlement dates (`tanggal`); `billingStart` and `billingEnd` filter
invoice dates (`tanggal_penagihan`). `status` accepts `paid`, `waiting`, or
`not-billed`; any other value returns `400`. For older records without
`status_penagihan`, the status filter derives the state from `status` and
`tanggal_penagihan`. Authenticated requests are scoped to the user's company,
and `hide` filters project visibility.

The response includes each payment's `id_jurnal` field. A paid project
payment creates a Pendapatan journal and stores its ID on the payment;
changing it to unpaid clears the reference, and deleting the payment removes
the linked journal. Keep `id_jurnal` in list responses so the frontend can
link each payment to `/transaksi?id_jurnal=<id>`.

### New `/api/v2/*`

The v2 API currently covers:

- COA, COA subtype, COA type
- perusahaan
- proyek
- produk-stock, including company-scoped stock balance recalculation
- pembayaran proyek
- pengeluaran proyek
- operasional kantor
- metode pembayaran
- transfer bank
- jenis and golongan instansi
- jenis proyek
- keranjang proyek

The authenticated `POST /api/v2/produk-stock/products/:id/recalculate-company-stock`
operation recalculates one product's balance for the user's active company.
It is restricted to `admin`, `owner`, and `super`, and uses the remaining
`produkmasuk` quantities (`SUM(jumlah - COALESCE(keluar, 0))`) as its source.
Operational-production stock delete and edit mutations reconcile affected
company balances from the same source within their transaction.

## Authentication And Role Switching

`POST /api/login` is public. Routes registered after `verifyToken` require a valid JWT. Each authenticated request reloads the account, active role, rank, and assigned roles from the database, rejecting deleted accounts and roles that are no longer assigned. Accounts can have multiple assigned roles, stored in `user_roles`; migration `20261215120000_create_user_roles.js` backfills each existing `user.peran`. Keep `user.peran` as the primary role and ensure it remains assigned, preserving existing consumers. Login tokens include the primary active `peran`, its `rank` and `keteranganperan`, `assigned_roles`, company context, and `requires_role_selection` for accounts with more than one assigned role. The signed `can_switch_role` claim remains true only when the account's primary role is `super`.

The authenticated `GET /api/auth/role-switch/assigned` endpoint returns the current account's assigned roles. `POST /api/auth/role-switch/assigned` accepts `{ "peran": "admin" }`, verifies that the requested role is currently assigned to the authenticated account, and issues a token with that active role. It preserves user and company identity and token expiration and clears `requires_role_selection`. A single-role account does not need to use this endpoint.

User creation and editing update the assigned-role relation transactionally with the primary `user.peran`. The account editor sends extra roles as `peran_tambahan`; the backend always includes the primary role in the stored assignments. The backend checks the authenticated actor's rank against every assigned role, including the primary role, before storing any assignments.

`DELETE /api/user` checks the authenticated actor's rank against every role assigned to the target account and never deletes an account with the `super` role.

On `PUT /api/user`, only an authenticated session whose active role is `super` can change a non-super account's password without the current password. Changing a super account's password always requires a valid current password; other roles cannot bypass this check.

The authenticated `POST /api/auth/role-switch` endpoint accepts a JSON body such as:

```json
{ "peran": "admin" }
```

Before issuing a replacement token, the backend checks the signed switch capability, confirms the user's saved account role is still `super`, and resolves the requested role from the `peran` table. Any configured role can be selected, including `super`. The new token changes the active role claims while preserving user and company identity, the original token expiration, and the switch capability. This is a session-only change; it does not update the user's saved role. Invalid requests return `400`, unauthorized requests `403`, and unknown roles `404`.

The same authenticated router provides `GET /api/auth/role-switch/companies` and `POST /api/auth/role-switch/company`. The GET endpoint returns main company IDs and names; multiple companies may be marked main. If none are marked, it returns all companies. The POST body is `{ "id_perusahaan": 3 }`; the backend validates that the company exists and is selectable under that rule before issuing a replacement token with only the active company context changed. It preserves the active role, user identity, switch capability, and original token expiration. This is session-only and does not update the user's saved company assignment. Invalid company IDs return `400`, unknown companies `404`, and non-main companies return `403` whenever a main company is configured.

Login applies the same global main-company eligibility rule to the selected `id_perusahaan`. Public `GET /api/v2/perusahaan/login-options` returns only `id` and `nama`; the full `GET /api/v2/perusahaan` route is registered after JWT verification. The table checkbox on `/perusahaan` controls `perusahaan.is_main`; only authenticated users with rank `<= 20` may change it. The PATCH endpoint checks rank in the backend service as well as requiring a valid JWT. Migration `20261228140000_add_is_main_to_perusahaan.js` adds the flag with a default of false.

The authenticated `PUT /api/user/username` endpoint updates only the current
account after verifying its current password. Usernames are globally unique
and case-insensitive. Migration
`20261210130000_enforce_unique_usernames.js` preserves the lowest-ID account
for each existing duplicate username, renames later duplicates with their
user ID, then adds a unique index. The endpoint returns a replacement token
with the updated username while preserving the active session context and
original expiration.

Role-switch service tests can be run with `node --test src/modules/auth/role-switch.service.test.js`. The general `npm test` script remains a placeholder.
Assigned-role persistence validation can be tested with
`node --test repositories/user-role-assignments.test.js`.

## File Uploads And Static Assets

`app.js` configures disk storage with Multer:

- `logo/` is used for logo uploads and is exposed through `/logo`
- `nota/` is configured as a destination for another upload flow

If this project is deployed to a fresh environment, those directories should exist and be writable.

## Error Handling

The global error middleware returns:

- `404` when the message is exactly `User not found`
- `500` for all other thrown errors

That means error responses are centralized, but status code mapping is still minimal and could be improved later.

## Stock-Loan Journal Reversals

Loan and loan-return operations create intercompany accounting journals in `jurnal` and transaction lines in `transaksi`. Reversal operations use the following durable relationship:

- `jurnal.id_jurnal_original` is nullable and references `jurnal.id`.
- A populated value identifies the correction/reversal journal that reverses the referenced original journal.
- Original journals remain in the database; reversal logic does not delete same-month originals.
- Correction journals invert the original transaction line types and use the current date while retaining the original company.
- The relation is managed by migration `20261023160000_link_reversal_journal_to_original.cjs`.

The implementation belongs to `src/modules/produk-stock/produk-stock-journal.cjs`:

- `createJournal()` accepts `id_jurnal_original` when creating an explicit reversal journal.
- `reverseJournal()` supplies the original journal ID and creates the related correction journal.
- The relation can be queried with `jurnal.id_jurnal_original = original_jurnal_id` or `jurnal.id = reversal_jurnal_id` joined back to the original record.
- Text references remain descriptive only; the foreign key is the auditable relationship.

Any operation that reverses a loan, return, or cancellation should use `reverseJournal()` so the reversal relationship is preserved consistently.

## Current Technical Observations

- `PORT` is present in environment examples, but `app.js` currently uses a hardcoded port
- legacy and v2 APIs overlap conceptually for some resources such as `proyek` and `perusahaan`
- there is no automated test suite configured yet
- `app.js` is still very large, which makes it a likely future refactor target
