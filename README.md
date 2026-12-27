# Campus Supply Catalog

Cross-Application REST API Integration · Damir Rymsha · Student ID **73597**

The catalog lets users create, read, update and delete local products. The partner catalog is read-only and loaded through a server-to-server HTTP request. Each deployment stores and publishes its own products.

| Submission link | Status |
|---|---|
| Own GitHub repository | https://github.com/vistula-team-project-73597/cross-application-rest-integration |
| Own public application | https://vistula-catalog-73597.onrender.com/ |
| Partner name and student ID | Mykhailo Sivak · **72924** |
| Partner GitHub repository | https://github.com/vistula-team-project-72924-new/Cross-Application-REST-API-Integration |
| Partner public application | https://vistula-catalog-72924.onrender.com/ |

Each deployment exposes its local catalog through its own products API. Both external endpoints were verified against the other deployment's local catalog. [Damir's products API](https://vistula-catalog-73597.onrender.com/api/products) · [Mykhailo's products API](https://vistula-catalog-72924.onrender.com/api/products)

## Architecture

```mermaid
flowchart LR
  UA[Browser A] --> A[Catalog API A]
  UB[Browser B] --> B[Catalog API B]
  A --> DA[(Own database A)]
  B --> DB[(Own database B)]
  A -->|GET /api/products| B
  B -->|GET /api/products| A
```

`GET /api/products` only reads the local database, so the two backends never recurse. Each browser independently requests its own server's local and external lists. The external request times out after four seconds and returns HTTP 503 with a message if the partner is down, unconfigured, or returns an incompatible response. Local CRUD continues to use its own database.

## Local setup

Use Node.js 24. From the repository directory run `npm start` and open [http://localhost:8080](http://localhost:8080). The app creates `data/inventory.sqlite` on first launch. Use the form to add local products. For a local two-instance check, run the following in two PowerShell terminals:

```powershell
# Terminal A
$env:PORT='8081'
$env:DB_FILE='data/catalog-a.sqlite'
$env:PARTNER_API_URL='http://127.0.0.1:8082/api/products'
npm start
```

```powershell
# Terminal B
$env:PORT='8082'
$env:DB_FILE='data/catalog-b.sqlite'
$env:PARTNER_API_URL='http://127.0.0.1:8081/api/products'
npm start
```

Add a different product on each port. Each page shows its own record with Edit and Delete controls and the other record under **Partner products**. Stop B and refresh the partner section on A to check that A still handles local changes. These two local instances are for development. The submitted integration uses the two students' public deployments.

## Shared REST contract

The common endpoint is `GET /api/products`. It returns an array with the following shape, including `[]` for an empty catalog:

```json
[
  {"id":1,"name":"Grid notebook","description":"A5, 80 sheets","priceCents":1299,"stock":12}
]
```

Each `id` is a positive integer scoped to the source catalog. `name` has 1–100 characters, `description` is a string up to 500 characters, and `priceCents` and `stock` are non-negative integers. Prices are in PLN grosz. Partners only need to expose the shared GET endpoint. Their internal storage and CRUD URLs may differ.

| Method and path | Success |
|---|---|
| `GET /api/products` | 200, local array |
| `GET /api/products/{id}` | 200, local product |
| `POST /api/products` | 201, new product and Location header |
| `PUT /api/products/{id}` | 200, updated product |
| `DELETE /api/products/{id}` | 204, empty body |
| `GET /api/external-products` | 200, `{"products":[...]}` fetched from partner |

Example request body for POST or PUT with `Content-Type: application/json`:

```json
{"name":"Grid notebook","description":"A5, 80 sheets","priceCents":1299,"stock":12}
```

For invalid input the API returns 400, for an absent product it returns 404, and for an unavailable partner it returns 503. A partner 503 has a body of the form `{"products":[],"message":"Partner catalog is temporarily unavailable."}`.

## Public deployment

1. Use a Supabase project owned by this application owner and execute [database.sql](database.sql) in its SQL Editor. The table is private to the server's service role.
2. Deploy this repository as a new Render Web Service using [render.yaml](render.yaml). Set `NODE_ENV=production`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY` and `PARTNER_API_URL`. Keep the Supabase secret in Render's environment settings. The partner URL is the full public `/api/products` endpoint.
3. Configure the partner to read this deployment's `/api/products`. Add one distinct demo product on each application, verify both pages and record the deployment links.

Application data is stored in Supabase in production. The SQLite file is for local development.

## Screenshots

The public deployment shows products from its own database and the partner API in separate sections.

![Our and partner products on the deployed catalog](docs/public-integration.png)

The local integration check uses two separate SQLite databases.

![Our and partner products in two local test instances](docs/local-integration.png)
