import type { DocPage } from "../types";
import { ANOMAPAY_PAGE } from "./anomapay";
import { CREATE_ROUTER_PAGE } from "./create-router";
import { HINKAL_PAGE } from "./hinkal";
import { HOW_ROUTING_WORKS_PAGE } from "./how-routing-works";
import { INTRODUCTION_PAGE } from "./introduction";
import { NEAR_INTENTS_PAGE } from "./near-intents";
import { NYM_MIXNET_PAGE } from "./nym-mixnet";
import { PRIVACY_POOLS_PAGE } from "./privacy-pools";
import { PRIVACY_RECEIPTS_PAGE } from "./privacy-receipts";
import { QUICKSTART_PAGE } from "./quickstart";
import { QUOTE_PAGE } from "./quote";
import { ROUTES_METADATA_PAGE } from "./routes-metadata";
import { SELF_HOSTING_PAGE } from "./self-hosting";
import { SEND_AND_EXECUTE_PAGE } from "./send-and-execute";
import { SIMULATION_PAGE } from "./simulation";
import { USE_WITH_AI_AGENTS_PAGE } from "./use-with-ai-agents";
import { ZAMA_PAGE } from "./zama";

export const DOC_PAGES: DocPage[] = [
  INTRODUCTION_PAGE,
  QUICKSTART_PAGE,
  USE_WITH_AI_AGENTS_PAGE,
  HOW_ROUTING_WORKS_PAGE,
  CREATE_ROUTER_PAGE,
  QUOTE_PAGE,
  SEND_AND_EXECUTE_PAGE,
  ROUTES_METADATA_PAGE,
  SIMULATION_PAGE,
  PRIVACY_POOLS_PAGE,
  HINKAL_PAGE,
  NEAR_INTENTS_PAGE,
  ANOMAPAY_PAGE,
  ZAMA_PAGE,
  PRIVACY_RECEIPTS_PAGE,
  NYM_MIXNET_PAGE,
  SELF_HOSTING_PAGE,
];
