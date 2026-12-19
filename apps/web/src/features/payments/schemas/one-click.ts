import { isAddress } from "viem";
import { z } from "zod";

const addressSchema = z.string().refine((value) => isAddress(value), "Invalid address");

const assetSchema = z.string().regex(/^nep141:[a-z0-9.-]+$/);

export const quoteRequestSchema = z.object({
  dry: z.boolean(),
  swapType: z.literal("EXACT_INPUT"),
  slippageTolerance: z.number().int().min(0).max(1000),
  originAsset: assetSchema,
  depositType: z.literal("ORIGIN_CHAIN"),
  destinationAsset: assetSchema,
  amount: z.string().regex(/^[1-9]\d*$/),
  refundTo: addressSchema,
  refundType: z.literal("ORIGIN_CHAIN"),
  recipient: addressSchema,
  recipientType: z.literal("DESTINATION_CHAIN"),
  deadline: z.iso.datetime(),
  confidentiality: z.literal("basic").optional(),
});

export const statusQuerySchema = z.object({ depositAddress: addressSchema });

export const depositSchema = z.object({
  txHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
  depositAddress: addressSchema,
});
