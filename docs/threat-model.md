# Threat model

The main promise: **no user can retrieve text from an organization, collection or document they may not read.** None of these defences is built yet.

| Threat | Defence | Proof | Step |
|---|---|---|---|
| A query forgets the tenant filter | RLS returns no rows when the tenant is not set or does not match | Leak tests, run as the app role | 6 |
| The app connects as the table owner, which bypasses RLS | Separate app role; the server refuses to start as owner | Startup test | 6 |
| A tenant setting stays on a pooled connection and reaches the next request | `SET LOCAL` inside a transaction | Tenant A then B on a pool of one connection | 6 |
| A client sends another tenant's id | Tenant is checked against `memberships` on every request | Request with a foreign id is refused | 6 |
| Forged or expired token | Verify signature, issuer, audience and expiry | One test for each bad token | 6 |
| Someone reads a restricted document in their own organization | Document grants, checked inside the search query | Same question as two people | 7 |
| A citation or trace shows text the user may not read | Same permission check as chat | Open another user's trace | 11 |
| A deleted document or revoked permission still returns text | Chunks deleted with the document; permissions read on every query | Ask again after deletion and after revocation | 10 |
| The worker's credentials are stolen | Limited worker role | Worker role cannot read memberships or traces | 9 |
| Someone drains the OpenAI budget | Login, rate limit, question-length limit, spending cap | 401, 429 and 400 tests | 6, 13 |
| Hostile file or file name | Size and type limits, server-generated storage name, names shown as plain text | Upload tests | 9 |
| A document contains instructions for the model | The model has no tools and sees only text the user may already read, so damage is limited to that answer | Planted-document test | 8 |
| API key leaks | `.env` is git-ignored; keys never logged; secret scan in CI | CI check | 13 |

Accepted limits:

- Prompt injection is contained, not solved.
- A user banned in Supabase can keep signing requests until their token expires. Removing a permission works on the next query.
- Documents and questions are sent to OpenAI.
