# Tidewalk Sales Rep

A light sales-rep ordering app for Tidewalk Footwear's B2B demo on VTEX (account `seglobal4`). A rep signs in, picks one of their B2B customers and places an order for that customer. Data comes from the VTEX B2B Buyer Portal, Intelligent Search, Checkout and OMS APIs. The app has no mock data: when VTEX has no data, the screen says so.

- Next.js (App Router, TypeScript). Route handlers under `app/api/**` are a thin server layer (BFF). Typed VTEX clients live in `lib/vtex/**`, pure logic in `lib/domain/**`, and session, authorization and orchestration in `lib/server/**`.
- The shared types between the UI and the server are in [`lib/contract.ts`](lib/contract.ts).

## Run locally

```bash
cp .env.example .env.local   # then fill in the values (see below)
npm install
npm run dev -- -p 3200       # http://localhost:3200
npm test                     # unit tests (vitest)
npm run typecheck && npm run lint
```

If a required env var is missing, the app does not crash. The API answers `503 { code: "setup" }` with the names of the missing vars (never their values), and the UI shows a setup screen.

## Environment variables

All of them are server-side only. Never prefix them with `NEXT_PUBLIC_`.

| Name | Required | Value |
|---|---|---|
| `VTEX_ACCOUNT` | yes | `seglobal4` |
| `VTEX_ENVIRONMENT` | no | `vtexcommercestable` (default) |
| `VTEX_APP_KEY` | yes | App key of a License Manager API key (see permissions below) |
| `VTEX_APP_TOKEN` | yes | Its app token |
| `SESSION_SECRET` | yes | A long random string used to sign the session cookie, e.g. `openssl rand -hex 32` |
| `ORDER_PLACEMENT_ENABLED` | no | `true` sends real orders to VTEX. Any other value (the default) makes `POST /api/orders` return a dry run: the exact Checkout calls it would make, with no VTEX write. |
| `SALES_MANAGER_LOGINS` | no | Comma list of rep logins that see all customers (`role: "manager"`, `portfolio: "all"`), whatever their team's `contractIds` scope. |
| `DEMO_REP_LOGIN` | no | **Demo only.** Login of a Sales Team user for passcode sign-in. Works only together with `DEMO_PASSCODE`. |
| `DEMO_PASSCODE` | no | **Demo only, never set `DEMO_PASSCODE` in a customer deployment.** See "Demo sign-in" below. |

### API key permissions

Create an API key in License Manager with a custom role holding only these resources. The resource names come from the "Permissions" section of each endpoint in the VTEX API reference.

| API | Used for | Product / Category / Resource |
|---|---|---|
| Organization Units | rep's unit, team and customer scopes | Organization Units / units / **View_Organization_Unit** |
| VTEX ID unit users (`/api/vtexid/organization-units/{id}/users`) | buyer users of a customer unit | to confirm (worked with the current key) |
| Master Data v1 (`CL`, `AD`, `shopper`) | contracts, addresses, buyer email | Dynamic Storage / Dynamic storage generic resources / **Read only documents** (to confirm) |
| Logistics warehouses | DC names | Logistics / Logistics access / **Logistics viewer** |
| Checkout orderForm, attachments, customData, transaction | building and placing the order | Checkout / CheckoutResources / **Read Shopping Cart** |
| Checkout gatewayCallback | processing the placed order | Checkout / CheckoutResources / **Save Order Configuration** |
| Checkout simulation, Payments Gateway send payments | prices and stock; Promissory payment | no resource required |
| OMS list and get | the customer's orders | OMS / OMS access / **List Orders** and **View order** |

The key in use was tested on reads only. The Checkout writes and the gateway callback are first exercised by the first real order.

## Deploy on Vercel

1. In Vercel, **Add New → Project** and import `VTEX-US-SE/tidewalk-sales-rep`. Framework preset: Next.js. Keep the default build command.
2. In **Settings → Environment Variables**, add the variables above for Production (and Preview if wanted). Leave `ORDER_PLACEMENT_ENABLED` unset until the demo is cleared for real orders.
3. Deploy. Sign in with a rep user of a `Sales Team` org unit.
4. To allow real orders later, set `ORDER_PLACEMENT_ENABLED=true` and redeploy.

## How it works

### Sign in and session

- `POST /api/auth/login` signs in with VTEX ID through the Authenticator flow for B2B users (`/api/authenticator/pub/authentication/start`, then `.../classic/validate`). Reps sign in with their username. Email logins fall back to VTEX ID classic (`/api/vtexid/pub/authentication/start` and `classic/validate`).
- The server then reads the user (`/api/vtexid/pub/authenticated/user`) and their org unit (`GET /api/organization-units/v1/{userId}/unit`). If the unit is not a `Sales Team` unit, sign-in is refused with "This app is for sales reps".
- Two httpOnly, `SameSite=Lax` cookies (`Secure` in production) hold the session. `tw_rep_token` holds the VTEX ID token, used only to re-validate the user. `tw_rep_session` holds the signed ids: user, team unit and the customer being served (HMAC-SHA256 with `SESSION_SECRET`). The browser never sees keys or tokens.
- `proxy.ts` sends page requests without a session to `/login`. The real checks happen on the server for every API call. The VTEX token is re-validated on `/api/me` and before every order.

### Demo sign-in (demo only)

**Never set `DEMO_PASSCODE` in a customer deployment.** It exists because the demo has no VTEX password for any rep.

When both `DEMO_REP_LOGIN` and `DEMO_PASSCODE` are set, signing in with exactly that login and passcode (timing-safe compare) skips VTEX ID:
- The server finds the user among the Sales Team units' users with the app key, and still requires a Sales Team unit.
- The session is marked `demo: true` (and `rep.demo` in `/api/me`). There is no VTEX ID token, so every VTEX call uses the app key.
- Each demo sign-in logs a warning line with the login only.
- Removing or changing either variable ends existing demo sessions on their next request.

Any other login, or a wrong passcode, goes through normal VTEX ID sign-in.

### Portfolio and authorization

- A rep's customers are the contracts in their Sales Team unit's `contractIds` scope (`GET /api/organization-units/v1/{unitId}/scopes`). This follows the Sales Team Management guide: contracts associated with a team scope what its associates see.
- Logins listed in `SALES_MANAGER_LOGINS` are managers: they see all contracts, and `/api/me` returns `role: "manager"`.
- If the scope is empty, the rep sees all contracts (corporate `CL` documents) and the UI labels it "All customers (no portfolio assigned)".
- VTEX does not check that a rep may order for a customer. The app does it on the server (`lib/domain/portfolio.ts`) before any customer read, simulation or order, and re-reads the team's scope at least every minute.

### Customer context

Contract (`CL`) → buyer org units with that contract in scope (`GET /api/organization-units/v1/scope/contractIds/value/{contractId}`) → those units' `addresses` scope (`AD`) → unit users (`/api/vtexid/organization-units/{unitId}/users`) → buyer email and name from the `shopper` entity (B2B Buyer Data API).

The contract gives the trade policy (`sc`), corporate name, EIN, customer class and phone. Contracts on the account have no collections field, so the catalog is scoped by trade policy only.

### Catalog, prices, stock and DC

- Search: Intelligent Search `product_search/trade-policy/{sc}`. The leftover "Buy online at …" sentence is removed from descriptions on the server.
- Price, availability and shipping DC: `POST /api/checkout/pub/orderForms/simulation?sc={sc}` with the customer's ship-to ZIP. The DC is the `warehouseId` of the SLA in the simulation, named with the Logistics warehouses API (for example "New York DC (East)"). The app does not hardcode the ZIP split: the account's shipping policies decide.
- The contracts point to `tw-*` price tables that do not exist in Pricing yet, so the simulation returns the base price. The app shows what the simulation returns.

### Placing an order on the customer's behalf

There is no public impersonation or order-on-behalf API yet. The server places the order through the Checkout API with the app key, following [Creating a regular order from an existing cart](https://developers.vtex.com/docs/guides/creating-a-regular-order-from-an-existing-cart):

1. `GET /api/checkout/pub/orderForm?forceNewCart=true&sc={sc}`: a new cart in the contract's trade policy
2. `POST .../orderForm/{id}/items?sc={sc}`
3. `POST .../attachments/clientProfileData`: corporate fields from the contract, the buyer's email and name from `shopper`
4. `POST .../attachments/shippingData`: the chosen unit address, plus the SLA the simulation picked for each item
5. `POST .../attachments/openTextField`: `PO <number> · Placed by <rep> (<login>) on behalf of <customer> via Tidewalk Sales Rep · <note>`. The attachment name is documented in [vtex.js for Checkout](https://developers.vtex.com/docs/guides/vtexjs-for-checkout) (`sendAttachment("openTextField", { value })`) and the field in the [orderForm reference](https://developers.vtex.com/docs/guides/orderform-fields).
6. `PUT .../customData/tidewalk`: `poNumber`, `placedBy`, `repEmail`, `deliveryNotes` ([Set multiple custom field values](https://developers.vtex.com/docs/guides/add-and-handle-custom-information-in-the-order)). The `tidewalk` app is declared in the account's orderForm configuration. This app never changes that configuration.
7. `POST .../attachments/paymentData`: Promissory, payment system `17`, for the cart's value
8. `POST .../orderForm/{id}/transaction`
9. `POST https://{account}.vtexpayments.com.br/api/payments/transactions/{transactionId}/payments?orderId={orderGroup}`. Promissory carries no card data, so this step runs on the server and keeps the app out of PCI scope.
10. `POST /api/checkout/pub/gatewayCallback/{orderGroup}`, with the checkout auth cookie from step 8

Steps 8 to 10 run back to back, within VTEX's 5-minute window. Before step 1, the server re-checks the portfolio and the address, validates the lines, and re-runs the simulation. It refuses if any line is unavailable, or if the customer has no buyer user with an email.

With `ORDER_PLACEMENT_ENABLED` unset, or with `dryRun: true` in the request, `POST /api/orders` returns `{ payload: { dryRun: true, steps: [...], simulation } }`: the same calls with their bodies, and VTEX ids as `{placeholders}`.

### Orders

`GET /api/orders` reads OMS (`GET /api/oms/pvt/orders`) filtered by the contract's corporate document (`clientCorporateDoc`) and by the buyer email (`clientEmail`), merged. It reads `placedBy` from each order's `tidewalk` custom data. Orders placed elsewhere without the corporate document or the buyer email do not appear.

## API routes

| Route | Purpose |
|---|---|
| `POST /api/auth/login` | `{ login, password }` → `{ rep }` and session cookies |
| `POST /api/auth/logout` | clears the session, logs out of VTEX ID |
| `GET /api/me` | `{ rep }` (re-validates the VTEX token) |
| `GET /api/customers?q=` | the rep's customers |
| `GET/POST /api/acting-as` | read or set the customer being served (`{ contractId }`, or `null` to stop) |
| `GET /api/products?q=&page=` | catalog in the customer's trade policy |
| `GET /api/products/[slug]` | one product with its SKUs (color × size) |
| `POST /api/simulate` | `{ lines, addressId? }` → price, availability and DC per line |
| `POST /api/orders` | place the order, or return the dry run |
| `GET /api/orders` | the customer's orders |

Errors are `{ error, code }`. `code` is one of `unauthenticated`, `forbidden`, `not_found`, `setup` or `vtex`. Error bodies never include VTEX responses, tokens or keys.

## Next steps (not in v1)

| Feature | Buyer Portal / VTEX API |
|---|---|
| Quotes: the rep builds a quote, and the buyer accepts it into a locked cart | Quotes API: `POST /api/quoting/quotes`, `POST .../quotes/{id}/actions/{submit,acknowledge,review,convert}`, comments |
| Order approvals by buying policy (orders held for approval) | Buying Policies API (`authorization-dimensions`, rules), approval callback `POST /commercial-authorizations/{id}/callback`; order status `waiting-for-authorization` in OMS |
| Budgets per unit | Budgets API: `GET /api/budgets/{contextType}/{contextId}`, allocations, statements |
| Quotas of new products per rep | No VTEX concept. A Master Data custom entity owned by this server, checked before placement |
| Contract prices | Create the `tw-*` price tables in Pricing (`api.vtex.com/{account}/pricing`). The simulation picks them up with no app change |
| Native order-on-behalf | Replace steps 1 to 10 with the Buyer Portal's purchase-agent flow once it is public |
