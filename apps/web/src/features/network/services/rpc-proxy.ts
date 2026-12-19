import "server-only";

import { findChainConfigById } from "@claire/router/networks";
import { z } from "zod";

import { SERVER_ENV } from "@/config/server-env";

const ALLOWED_METHODS = new Set([
  "eth_blockNumber",
  "eth_call",
  "eth_chainId",
  "eth_estimateGas",
  "eth_feeHistory",
  "eth_gasPrice",
  "eth_getBalance",
  "eth_getBlockByNumber",
  "eth_getCode",
  "eth_getLogs",
  "eth_getStorageAt",
  "eth_getTransactionByHash",
  "eth_getTransactionCount",
  "eth_getTransactionReceipt",
  "eth_maxPriorityFeePerGas",
  "eth_sendRawTransaction",
  "eth_simulateV1",
  "net_version",
]);

const rpcCallSchema = z.object({
  jsonrpc: z.literal("2.0"),
  id: z.union([z.number(), z.string(), z.null()]),
  method: z.string(),
  params: z.array(z.unknown()).optional(),
});

const rpcBodySchema = z.union([rpcCallSchema, z.array(rpcCallSchema).min(1).max(50)]);

function upstreamFor(chainId: number) {
  const configured = SERVER_ENV[`RPC_URL_${chainId}` as keyof typeof SERVER_ENV];
  if (typeof configured === "string" && configured.startsWith("http")) {
    return configured;
  }
  return findChainConfigById(chainId)?.publicRpc;
}

export async function proxyRpc(chainId: number, body: unknown) {
  const upstream = upstreamFor(chainId);
  if (!upstream) {
    return Response.json({ error: "Unsupported chain" }, { status: 404 });
  }
  const parsed = rpcBodySchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid JSON-RPC body" }, { status: 400 });
  }
  const calls = Array.isArray(parsed.data) ? parsed.data : [parsed.data];
  const blocked = calls.find((call) => !ALLOWED_METHODS.has(call.method));
  if (blocked) {
    return Response.json({ error: `Method ${blocked.method} is not allowed` }, { status: 403 });
  }
  const response = await fetch(upstream, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(parsed.data),
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  }).catch(() => null);
  if (!response) {
    return Response.json({ error: "Upstream RPC unavailable" }, { status: 502 });
  }
  return new Response(response.body, {
    status: response.status,
    headers: { "Content-Type": "application/json" },
  });
}
