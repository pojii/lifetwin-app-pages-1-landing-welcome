import { createPerson, listPeople } from "@/controllers/person.controller";

export const runtime = "nodejs";

export const GET = listPeople;

export const POST = createPerson;
