# embr-multiservice-frontend

Frontend for the multi-service Embr × Foundry sample. Pairs with [`embr-multiservice-api`](https://github.com/embr-devs/embr-multiservice-api) — two repos, two `embr quickstart deploy`s, one shared service token.

## Topology

```
   Browser  ─►  frontend (this repo)  ─►  api (sibling repo)  ─►  Foundry
                 (Node + Express)        (Python + FastAPI)
                                          │
                                          └─ Embr embedded Valkey
```

Both frontend and API are public on Embr ingress. The API is gated by `X-Service-Token`, the same secret value being injected into the frontend.

## Why two repos instead of one

Because Embr's `embr.yaml` only describes a **single** app. There's no `services:` block, no internal network, no service discovery. Until Embr grows a multi-service primitive, partner services have to:

1. Each be a separate repo / project / deployment
2. Talk to each other over public ingress
3. Each defend their own endpoints with their own auth (today, a shared token; ideally, mTLS or workload identity)

This sample illustrates the gap and the workaround.

## Deploy

Deploy the API first (so you have its URL), then the frontend:

```bash
# API
embr quickstart deploy embr-devs/embr-multiservice-api
# capture project + env IDs (call them $API_PROJ / $API_ENV)
TOKEN="$(openssl rand -hex 32)"
embr variables set FOUNDRY_BASE_URL "<...>" -p $API_PROJ -e $API_ENV
embr variables set FOUNDRY_API_KEY  "<...>" -p $API_PROJ -e $API_ENV --secret
embr variables set FOUNDRY_MODEL_DEPLOYMENT "<deployment>" -p $API_PROJ -e $API_ENV
embr variables set SERVICE_TOKEN "$TOKEN" -p $API_PROJ -e $API_ENV --secret
embr deployments trigger -c HEAD -p $API_PROJ -e $API_ENV
# note the API URL Embr printed

# Frontend
embr quickstart deploy embr-devs/embr-multiservice-frontend
embr variables set API_URL "<api url from previous step>" -p $FE_PROJ -e $FE_ENV
embr variables set SERVICE_TOKEN "$TOKEN" -p $FE_PROJ -e $FE_ENV --secret
embr deployments trigger -c HEAD -p $FE_PROJ -e $FE_ENV
```

Open the frontend URL, paste a paragraph, click Summarize. Stats come from the API talking to its own Valkey, proving the request really did hop services.

## What's worth poking at

- Drop `SERVICE_TOKEN` from the frontend → confirm calls fail with 401 from the API. Now anyone on the internet who learns the API URL gets the same 401. This is the only line of defense.
- Hit the API URL directly without the token → 401. That's the only thing keeping random callers from burning Foundry tokens.
- `frontend_round_trip_ms` vs `api_to_foundry_ms` — every multi-service call pays public-ingress latency twice. With internal networking, this would be a single intra-cluster hop.

## Platform-feature ask

- A `services:` block in `embr.yaml` for multi-process deployments
- `public: false` to keep services off the internet
- Auto-injected `<service>.<project>.embr.internal` DNS for siblings, not reachable from outside
- Workload identities so siblings don't have to share a long-lived token
