# 1Click API Endpoints

Source: https://docs.near-intents.org/api-reference/oneclick/get-supported-tokens.md, https://docs.near-intents.org/api-reference/oneclick/request-a-swap-quote.md, https://docs.near-intents.org/api-reference/oneclick/check-swap-execution-status.md, https://docs.near-intents.org/api-reference/oneclick/submit-deposit-transaction-hash.md, https://docs.near-intents.org/api-reference/oneclick/get-any_input-withdrawals.md, https://docs.near-intents.org/api-reference/oneclick/generate-an-intent-for-signing.md, https://docs.near-intents.org/api-reference/oneclick/submit-a-signed-intent.md, https://docs.near-intents.org/api-reference/order/create-an-order.md, https://docs.near-intents.org/api-reference/order/list-orders.md, https://docs.near-intents.org/api-reference/order/get-an-order.md, https://docs.near-intents.org/api-reference/order/cancel-an-order.md, https://docs.near-intents.org/api-reference/user-auth/authenticate-user-with-signed-data.md, https://docs.near-intents.org/api-reference/user-auth/refresh-access-token.md, https://docs.near-intents.org/api-reference/account/get-user-token-balances.md, https://docs.near-intents.org/api-reference/account/get-transaction-history.md, https://docs.near-intents.org/integration/distribution-channels/1click-api/reusable-deposit-addresses.md, https://1click.chaindefuser.com/docs/v0/openapi.yaml

Base URL: `https://1click.chaindefuser.com`. OpenAPI version 0.1.10.

## Security schemes

| Scheme         | Header                                | Meaning                                            |
| -------------- | ------------------------------------- | -------------------------------------------------- |
| `X-API-Key`    | `X-API-Key: <partner JWT>`            | Partner authentication (recommended)               |
| `JWT-auth`     | `Authorization: Bearer <partner JWT>` | Same partner JWT, legacy form                      |
| `User-Session` | `Authorization: Bearer <accessToken>` | End-user session from `POST /v0/auth/authenticate` |

Endpoints marked "partner" list both `X-API-Key` and `JWT-auth` as alternatives in the spec. The quickstart calls
`/v0/tokens`, `/v0/deposit/submit` and `/v0/status` without any auth header. Quotes work without auth but carry an
extra 25 bps fee.

## Summary

| Method | Path                          | Auth                              | Purpose                                                       |
| ------ | ----------------------------- | --------------------------------- | ------------------------------------------------------------- |
| GET    | `/v0/tokens`                  | none                              | Supported tokens                                              |
| POST   | `/v0/quote`                   | partner (optional, see fees)      | Dry or live swap quote                                        |
| GET    | `/v0/status`                  | partner                           | Swap status by deposit address                                |
| POST   | `/v0/deposit/submit`          | partner                           | Notify 1Click of a deposit tx                                 |
| GET    | `/v0/any-input/withdrawals`   | partner                           | Withdrawals of an ANY_INPUT quote                             |
| POST   | `/v0/generate-intent`         | partner                           | Unsigned intent for INTENTS / CONFIDENTIAL_INTENTS deposits   |
| POST   | `/v0/submit-intent`           | partner                           | Submit the signed intent                                      |
| POST   | `/v0/orders`                  | partner (+ optional User-Session) | Create limit order                                            |
| GET    | `/v0/orders`                  | partner (+ optional User-Session) | List orders                                                   |
| GET    | `/v0/orders/{orderId}`        | partner (+ optional User-Session) | Get order                                                     |
| POST   | `/v0/orders/{orderId}/cancel` | partner (+ optional User-Session) | Cancel order                                                  |
| POST   | `/v0/auth/authenticate`       | none                              | Exchange wallet signature for User-Session tokens             |
| POST   | `/v0/auth/refresh`            | none                              | Refresh User-Session access token                             |
| GET    | `/v0/account/balances`        | User-Session                      | Private (confidential) balances                               |
| GET    | `/v0/account/history`         | User-Session                      | Public + confidential history (invite-only)                   |
| GET    | `/v0/quotes`                  | partner + User-Session            | List a user's quotes. Provisional and not in the OpenAPI spec |

Explorer API endpoints (`https://explorer.near-intents.org/api/v0/...`) are in `explorer-api.md`.

## GET /v0/tokens

Query: `ondoTokens` (string, optional): "Show Ondo tokens if the query is set".

Response `200`: array of `TokenResponse`:

| Field             | Type      | Required | Notes                                                                                                                                                                                                                                                    |
| ----------------- | --------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `assetId`         | string    | yes      | e.g. `nep141:wrap.near`                                                                                                                                                                                                                                  |
| `decimals`        | number    | yes      | e.g. `24`                                                                                                                                                                                                                                                |
| `blockchain`      | enum      | yes      | `near, eth, base, arb, btc, sol, ton, dash, doge, xrp, zec, gnosis, bera, bsc, pol, tron, sui, movement, op, avax, stellar, aptos, cardano, ltc, xlayer, monad, bch, adi, plasma, scroll, starknet, aleo, hypercore, fogo, hood, hlevm, qtc, miden, prl` |
| `symbol`          | string    | yes      | e.g. `wNEAR`                                                                                                                                                                                                                                             |
| `price`           | number    | yes      | USD                                                                                                                                                                                                                                                      |
| `priceUpdatedAt`  | date-time | yes      |                                                                                                                                                                                                                                                          |
| `contractAddress` | string    | no       | `null` for native assets in examples                                                                                                                                                                                                                     |
| `coingeckoId`     | string    | no       | CoinGecko id when known                                                                                                                                                                                                                                  |

## POST /v0/quote

Body `QuoteRequest`; response `QuoteResponse`. Full field tables are in `quote-request.md`.

Required body fields: `dry`, `swapType`, `slippageTolerance`, `originAsset`, `depositType`, `destinationAsset`,
`amount`, `refundTo`, `refundType`, `recipient`, `recipientType`, `deadline`.

Responses: `200` QuoteResponse (`correlationId`, `timestamp`, `signature`, `quoteRequest`, `quote`); `400`
`{ "message": string }` ("Bad Request - Invalid input data"); `401` invalid API key or JWT. The guides also
describe quotes being rejected with "No liquidity available" and below per-chain swap limits. The HTTP status for
those cases is not stated.

## GET /v0/status

Query: `depositAddress` (required), `depositMemo` (required if the quote had one).

Response `200` `GetExecutionStatusResponse`:

| Field           | Type          | Notes                                                                                          |
| --------------- | ------------- | ---------------------------------------------------------------------------------------------- |
| `correlationId` | string        |                                                                                                |
| `quoteResponse` | QuoteResponse | Original quote                                                                                 |
| `status`        | enum          | `KNOWN_DEPOSIT_TX, PENDING_DEPOSIT, INCOMPLETE_DEPOSIT, PROCESSING, SUCCESS, REFUNDED, FAILED` |
| `updatedAt`     | date-time     |                                                                                                |
| `swapDetails`   | SwapDetails   | See `status-and-lifecycle.md`                                                                  |

Errors: `401`; `404` "Deposit address not found" `{ message }`.

## POST /v0/deposit/submit

Body `SubmitDepositTxRequest`:

| Field               | Required | Notes                                                  |
| ------------------- | -------- | ------------------------------------------------------ |
| `txHash`            | yes      | Deposit transaction hash                               |
| `depositAddress`    | yes      | From the quote                                         |
| `nearSenderAccount` | no       | Sender account, NEAR blockchain only (e.g. `relay.tg`) |
| `memo`              | no       | Use if the deposit was sent with one                   |

Response `200` `SubmitDepositTxResponse`: same shape as the status response (`correlationId`, `quoteResponse`,
`status`, `updatedAt`, `swapDetails`). Errors: `400` `{ message }`, `401`. Optional step. It only speeds up detection.

## GET /v0/any-input/withdrawals

Query:

| Param            | Required | Notes                                           |
| ---------------- | -------- | ----------------------------------------------- |
| `depositAddress` | yes      | ANY_INPUT quote deposit address                 |
| `depositMemo`    | no       |                                                 |
| `timestampFrom`  | no       | ISO string                                      |
| `page`           | no       | default `1`                                     |
| `limit`          | no       | max and default `50`                            |
| `sortOrder`      | no       | `asc` or `desc` by `timestamp` (default `desc`) |

Response `200`: `{ asset, recipient, affiliateRecipient, withdrawals }`. Each withdrawal has `status` (`SUCCESS` or
`FAILED`), `amountOut`, `amountOutFormatted`, `amountOutUsd`, `withdrawFee`, `withdrawFeeFormatted`,
`withdrawFeeUsd`, `timestamp` and `hash`. The guide example returns `withdrawals` as an array. The OpenAPI schema
types it as a single `AnyInputQuoteWithdrawal` object, so treat it as an array. Errors: `401`, `404` "Deposit address
not found".

## POST /v0/generate-intent

Body (`GenerateSwapTransferIntentRequest`, discriminator `type`):

| Field            | Required | Notes                                                               |
| ---------------- | -------- | ------------------------------------------------------------------- |
| `type`           | yes      | `swap_transfer`                                                     |
| `standard`       | yes      | `nep413, erc191, raw_ed25519, webauthn, ton_connect, sep53, tip191` |
| `signerId`       | yes      | Signer account id (e.g. `user.near`)                                |
| `depositAddress` | yes      | Quote or limit-order deposit address                                |

Response `200`: `{ intent: MultiPayloadNarrowed, correlationId }`. Here `intent` is `{ standard, payload }` only.
Errors: `400` invalid input or quote state, `401`. See `signed-intent-execution.md`.

## POST /v0/submit-intent

Body (`SubmitSwapTransferIntentRequest`): `{ type: "swap_transfer", signedData: MultiPayload }`. The
`signedData` value is the generated `intent` plus `public_key`/`signature` (and the extra fields some standards need).
Response `200`: `{ intentHash, correlationId }`. Errors: `400` invalid signature or intent data, `401`.

## Orders (`/v0/orders`)

JSON:API style. Body for create is `{ data: { type: "orders", attributes: LimitOrderCreateRequest } }`. Success
responses are `{ data: { type: "orders", id, attributes: LimitOrderAttributes, links: { self } }, meta: { correlationId, timestamp } }`.
Errors are `{ errors: [{ status, code, title, detail?, source?: { pointer } }], meta }`. Branch on `code`.

| Endpoint                           | Success                                   | Error codes                                                                                                                                                                                                                                            |
| ---------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| POST `/v0/orders`                  | `201`                                     | 400 `malformed-request`, `validation-failed`, `request-rejected`, `order-rejected`. 401 `authentication-required`. 403 `client-generated-id`. 409 `resource-type-mismatch`. 429 `rate-limit-exceeded`. 500 `internal-error`. 503 `service-unavailable` |
| GET `/v0/orders`                   | `200` `{ data[], links: { next }, meta }` | 400 `validation-failed`, 401, 429, 500, 503                                                                                                                                                                                                            |
| GET `/v0/orders/{orderId}`         | `200`                                     | 401, 404 `order-not-found`, 429, 500, 503                                                                                                                                                                                                              |
| POST `/v0/orders/{orderId}/cancel` | `201`                                     | 400 `order-rejected`, 401, 404 `order-not-found`, 429, 500, 503                                                                                                                                                                                        |

List query: `filter[fillStatus]` (array), `filter[isPayoutStatusFinal]` (boolean), `page[size]` (1-50, default
50), `page[after]` (opaque cursor). Full schemas: `limit-orders.md`.

## POST /v0/auth/authenticate

Body `{ signedData: MultiPayload }`, which is a wallet-signed empty intent (`"intents": []`) with a versioned nonce.
Response `200`: `{ accessToken, refreshToken, expiresIn, refreshExpiresIn }` (seconds). Errors: `400` invalid signed
data, `401` signature verification failed. See `confidential-swaps.md`.

## POST /v0/auth/refresh

Body `{ refreshToken }`. Response `200`: `{ accessToken, expiresIn }`. The `refreshToken` does not rotate. Error:
`401` invalid or expired refresh token.

## GET /v0/account/balances

Auth: User-Session. Query: `tokenIds` (comma-separated, optional; empty returns all non-zero balances).
Response `200`: `{ balances: [{ tokenId, available, source: "private" }] }`. Error `401`.

## GET /v0/account/history

Auth: User-Session. Invite-only (`403` "History is invite-only for now"). Query params and the item schema are in
`confidential-swaps.md`. Response `200`: `{ items[], nextCursor?, prevCursor? }`. Error `401`.

## GET /v0/quotes (provisional)

Documented only on the reusable-deposit-addresses page. It is not in the OpenAPI spec, and "the response shape can
change". It needs `Authorization: Bearer <User-Session>` and `X-API-Key: <partner key>`. Example query:
`?filter[swapType]=ANY_INPUT`. Response is JSON:API: `{ data: [{ type: "quotes", attributes: { originAsset, destinationAsset, depositAddress, chainDepositAddresses } }], links: { next } }`.
Follow `links.next` until it is `null`.
