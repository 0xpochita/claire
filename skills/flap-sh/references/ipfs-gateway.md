# Flap IPFS Gateway: Token Metadata Upload and Pinning

Source: https://docs.flap.sh/en/flap/v2/developers/flap-infrastructures/flap-ipfs-gateway

The `meta` field of `CreateTaxTokenParams` (and the `metadata` / `image` creation-form field types) is a metadata JSON CID produced here. Token metadata, images and Vault UI assets are served through Flap's gateway:

```
https://flap.mypinata.cloud/ipfs/<CID>
```

Flap's indexer and many terminals fetch files only through this gateway, so a file must be pinned by Flap before it can be used. A file pinned only on another IPFS provider is not available to Flap's indexer and gateway.

| You have                                   | Use                             | Result                                             |
| ------------------------------------------ | ------------------------------- | -------------------------------------------------- |
| An image and token details not on IPFS yet | Upload token metadata and image | One call uploads both and returns the metadata CID |
| A file or directory already on public IPFS | Pin existing IPFS content       | Flap pins the existing CID                         |

## Upload token metadata and image

```
POST https://funcs.flap.sh/api/upload
Content-Type: multipart/form-data
```

A GraphQL API following the GraphQL multipart request spec. Form parts:

| Part         | Content                                                                                                  |
| ------------ | -------------------------------------------------------------------------------------------------------- |
| `operations` | The `create` mutation and its variables as JSON. `variables.file` is `null`; it is filled from part `0`. |
| `map`        | `{"0": ["variables.file"]}`                                                                              |
| `0`          | The image file.                                                                                          |

```graphql
mutation Create($file: Upload!, $meta: MetadataInput!) {
  create(file: $file, meta: $meta)
}
```

`meta` holds `description`, `website`, `twitter`, `telegram` and `creator` (pass `null` for unused fields). Name and symbol are not part of it; they are set on-chain at launch.

```bash
curl --request POST "https://funcs.flap.sh/api/upload" \
  -F 'operations={"query":"mutation Create($file: Upload!, $meta: MetadataInput!) { create(file: $file, meta: $meta) }","variables":{"file":null,"meta":{"description":"My token","website":"https://example.com","twitter":null,"telegram":null,"creator":"0x0000000000000000000000000000000000000000"}}}' \
  -F 'map={"0":["variables.file"]}' \
  -F '0=@./image.png;type=image/png'
```

```ts
async function uploadTokenMeta(cfg: {
  creator: string;
  description: string;
  telegram: string | null;
  twitter: string | null;
  website: string | null;
  image_path: string;
}) {
  const form = new FormData();
  const MUTATION_CREATE = `
    mutation Create($file: Upload!, $meta: MetadataInput!) {
      create(file: $file, meta: $meta)
    }
  `;
  form.append(
    "operations",
    JSON.stringify({
      query: MUTATION_CREATE,
      variables: {
        file: null,
        meta: {
          website: cfg.website,
          twitter: cfg.twitter,
          telegram: cfg.telegram,
          description: cfg.description,
          creator: "0x0000000000000000000000000000000000000000",
        },
      },
    }),
  );
  form.append("map", JSON.stringify({ "0": ["variables.file"] }));
  const file = new File([fs.readFileSync(cfg.image_path)], "image.png", { type: "image/png" });
  form.append("0", file);
  const res = await axios.postForm("https://funcs.flap.sh/api/upload", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  if (res.status !== 200) {
    throw new Error(`failed to upload the token meta: ${res.statusText}`);
  }
  return res.data.data.create;
}
```

Response:

```json
{ "data": { "create": "bafkrei..." } }
```

Stored metadata JSON (references the image by its own CID):

```json
{
  "name": "",
  "symbol": "",
  "description": "My token",
  "image": "bafkrei...",
  "website": "https://example.com",
  "twitter": "",
  "telegram": "",
  "github": "",
  "youtube": "",
  "debox": "",
  "buy": "",
  "sell": "",
  "creator": "0x0000000000000000000000000000000000000000"
}
```

Both load right away at `https://flap.mypinata.cloud/ipfs/<metadata CID>` and `https://flap.mypinata.cloud/ipfs/<image CID>`. Pass the metadata CID as `meta` when launching.

## Pin existing IPFS content

Imports an existing public CID into Flap's Pinata account. It does not upload local files. If the endpoint returns an HTML `404` page, the Flap Edge Functions release with this API is not deployed yet: contact Flap.

Requirements: the content is available on public IPFS; submit the complete raw CIDv0 or base32 CIDv1 (not `ipfs://…`, not a gateway URL, not a path below the CID); keep the original provider pin until Flap reports `pinned` and the content loads through the Flap gateway.

```
POST https://funcs.flap.sh/api/v1/ipfs/pins
Content-Type: application/json
```

No caller API key. Body: `cid` (required), `name` (optional Pinata label).

```bash
curl --request POST \
  --url "https://funcs.flap.sh/api/v1/ipfs/pins" \
  --header "Content-Type: application/json" \
  --data '{"cid": "YOUR_CID_HERE", "name": "vault-ui-hero-image"}'
```

Returns `202 Accepted` while Pinata processes a new request; an already pinned CID returns `200 OK`; a CID already pinned or in progress returns the existing result instead of a duplicate job.

```json
{
  "data": {
    "cid": "bafy...wejvfy",
    "status": "queued",
    "providerStatus": "prechecking",
    "jobId": "00000000-0000-0000-0000-000000000000",
    "name": "vault-ui-hero-image"
  },
  "requestId": "00000000-0000-0000-0000-000000000000"
}
```

Check status:

```bash
curl --get --url "https://funcs.flap.sh/api/v1/ipfs/pins" --data-urlencode "cid=YOUR_CID_HERE"
```

| Status       | Meaning                                             |
| ------------ | --------------------------------------------------- |
| `queued`     | Pinata is prechecking the CID.                      |
| `retrieving` | Pinata found the content and is retrieving it.      |
| `processing` | Pinata is still processing.                         |
| `pinned`     | Retained by the Flap Pinata account.                |
| `failed`     | Pinata could not complete; check `errorCode`.       |
| `not_found`  | Flap has no active or completed record for the CID. |

Pinning is asynchronous: poll, and do not treat the initial `202` as completion. Verify at `https://flap.mypinata.cloud/ipfs/<CID>` or `https://flap.mypinata.cloud/ipfs/<DIRECTORY_CID>/<FILE_PATH>`; remove the original pin only after a real file loads. Submit one CID per image, or the directory CID once for a directory. The endpoint has no wildcard browser CORS: call it from a CLI or server.

| Result                    | Action                                                                         |
| ------------------------- | ------------------------------------------------------------------------------ |
| `400 INVALID_REQUEST`     | Copy the complete raw CID again; remove gateway URL, `ipfs://` prefix or path. |
| `413 REQUEST_TOO_LARGE`   | Send only the small JSON body; do not upload file bytes.                       |
| `status: failed`          | Inspect `errorCode`; confirm the original provider still serves the content.   |
| `502`, `503`, `504`       | Upstream Pinata rejected, rate-limited or timed out. Retry later.              |
| HTML `404` page           | The deployed release lacks this API. Contact Flap.                             |
| Gateway still cannot load | Wait for `pinned`, then verify the exact CID and path.                         |
