import "server-only";

import { z } from "zod";

const blankToUndefined = (value: unknown) => (value === "" ? undefined : value);
const optionalUrl = z.preprocess(blankToUndefined, z.url().optional());

const serverEnvSchema = z.object({
  RPC_URL_1: optionalUrl,
  RPC_URL_56: optionalUrl,
  RPC_URL_97: optionalUrl,
  RPC_URL_8453: optionalUrl,
  RPC_URL_84532: optionalUrl,
  RPC_URL_11155111: optionalUrl,
  LIFI_API_KEY: z.preprocess(blankToUndefined, z.string().min(1).optional()),
  LIFI_INTEGRATOR: z.preprocess(blankToUndefined, z.string().min(1).default("claire")),
  ONE_CLICK_JWT: z.preprocess(blankToUndefined, z.string().min(1).optional()),
});

export const SERVER_ENV = serverEnvSchema.parse(process.env);
