import { z } from "zod";

const blankToUndefined = (value: unknown) => (value === "" ? undefined : value);
const optionalUrl = z.preprocess(blankToUndefined, z.url().optional());

const publicEnvSchema = z.object({
  NEXT_PUBLIC_NETWORK: z.preprocess(
    blankToUndefined,
    z.enum(["testnet", "mainnet"]).default("testnet"),
  ),
  NEXT_PUBLIC_MAX_USD_PER_TX: z.preprocess(
    blankToUndefined,
    z.coerce.number().positive().default(1000),
  ),
  NEXT_PUBLIC_ANOMA_BACKEND_URL: optionalUrl,
  NEXT_PUBLIC_ANOMA_INDEXER_URL: optionalUrl,
  NEXT_PUBLIC_ANOMA_ENVIO_URL: optionalUrl,
});

export type NetworkName = z.infer<typeof publicEnvSchema>["NEXT_PUBLIC_NETWORK"];

export const PUBLIC_ENV = publicEnvSchema.parse({
  NEXT_PUBLIC_NETWORK: process.env.NEXT_PUBLIC_NETWORK,
  NEXT_PUBLIC_MAX_USD_PER_TX: process.env.NEXT_PUBLIC_MAX_USD_PER_TX,
  NEXT_PUBLIC_ANOMA_BACKEND_URL: process.env.NEXT_PUBLIC_ANOMA_BACKEND_URL,
  NEXT_PUBLIC_ANOMA_INDEXER_URL: process.env.NEXT_PUBLIC_ANOMA_INDEXER_URL,
  NEXT_PUBLIC_ANOMA_ENVIO_URL: process.env.NEXT_PUBLIC_ANOMA_ENVIO_URL,
});
