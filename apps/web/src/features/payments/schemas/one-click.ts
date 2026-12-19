import { isAddress } from "viem";
import { z } from "zod";

export const ONE_CLICK_ASSETS = {
  BNB: "nep141:bnb.omdep.near",
  USDT: "nep141:bnb-0x55d398326f99059ff775485246999027b3197955.omdep.near",
  USDC: "nep141:bnb-0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d.omdep.near",
} as const;

const assetSchema = z.enum([ONE_CLICK_ASSETS.BNB, ONE_CLICK_ASSETS.USDT, ONE_CLICK_ASSETS.USDC]);

const addressSchema = z.string().refine((value) => isAddress(value), "Invalid address");

const unitsSchema = z.string().regex(/^\d+$/);

export const quoteParamsSchema = z.object({
  dry: z.boolean(),
  originAsset: assetSchema,
  destinationAsset: assetSchema,
  amount: z.string().regex(/^[1-9]\d*$/),
  refundTo: addressSchema,
  recipient: addressSchema,
  deadline: z.iso.datetime(),
});

export type QuoteParams = z.infer<typeof quoteParamsSchema>;

export const oneClickQuoteSchema = z.object({
  quote: z.object({
    depositAddress: z.string().optional(),
    amountOut: unitsSchema,
    amountInUsd: z.coerce.number(),
    amountOutUsd: z.coerce.number(),
    timeEstimate: z.number(),
  }),
});

export const quoteResultSchema = oneClickQuoteSchema.extend({ confidential: z.boolean() });

export const statusQuerySchema = z.object({ depositAddress: addressSchema });

export const statusSchema = z.object({
  status: z.enum([
    "PENDING_DEPOSIT",
    "KNOWN_DEPOSIT_TX",
    "PROCESSING",
    "SUCCESS",
    "INCOMPLETE_DEPOSIT",
    "REFUNDED",
    "FAILED",
  ]),
  swapDetails: z
    .object({
      destinationChainTxHashes: z
        .array(z.object({ hash: z.string(), explorerUrl: z.string() }))
        .default([]),
      refundReason: z.string().nullish(),
    })
    .optional(),
});

export const depositSchema = z.object({
  txHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
  depositAddress: addressSchema,
});
