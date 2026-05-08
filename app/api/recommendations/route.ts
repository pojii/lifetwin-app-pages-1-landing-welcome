import {
  createRecommendation,
  listRecommendations
} from "@/controllers/recommendation.controller";

export const runtime = "nodejs";

export const GET = listRecommendations;

export const POST = createRecommendation;
