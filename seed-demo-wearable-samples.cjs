const fs = require("node:fs");
const path = require("node:path");
const dns = require("node:dns");
const mongoose = require("mongoose");

dns.setServers(["1.1.1.1", "8.8.8.8"]);

function loadEnvFile(fileName) {
  const filePath = path.join(__dirname, fileName);
  if (!fs.existsSync(filePath)) return;

  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const equalsIndex = trimmed.indexOf("=");
    if (equalsIndex < 0) continue;

    const key = trimmed.slice(0, equalsIndex).trim();
    const rawValue = trimmed.slice(equalsIndex + 1).trim();
    if (!key || process.env[key]) continue;

    process.env[key] = rawValue.replace(/^["']|["']$/g, "");
  }
}

loadEnvFile(".env.local");
loadEnvFile(".env");

const demoPeople = [
  {
    displayName: "Arin",
    persona: "Office worker",
    targetGroup: "office_worker",
    birthDate: new Date("1992-04-12"),
    heightCm: 172,
    weightKg: 72,
    baseline: {
      sleepDurationHours: 7.1,
      sleepStartTime: "23:15",
      restingHr: 62,
      hrvMs: 52,
      steps: 7800,
      activeMinutes: 42
    }
  },
  {
    displayName: "Mali",
    persona: "Student",
    targetGroup: "student",
    birthDate: new Date("2003-09-18"),
    heightCm: 163,
    weightKg: 56,
    baseline: {
      sleepDurationHours: 7.2,
      sleepStartTime: "23:45",
      restingHr: 63,
      hrvMs: 58,
      steps: 7200,
      activeMinutes: 38
    }
  },
  {
    displayName: "Kiet",
    persona: "Shift worker",
    targetGroup: "shift_worker",
    birthDate: new Date("1988-01-25"),
    heightCm: 176,
    weightKg: 78,
    baseline: {
      sleepDurationHours: 6.4,
      sleepStartTime: "08:00",
      restingHr: 68,
      hrvMs: 45,
      steps: 6500,
      activeMinutes: 34
    }
  }
];

const sampleOffsets = [
  { sleep: 0.1, hr: -1, hrv: 2, steps: 250, active: 4 },
  { sleep: -0.2, hr: 1, hrv: -1, steps: -180, active: -2 },
  { sleep: 0, hr: 0, hrv: 1, steps: 120, active: 1 },
  { sleep: 0.2, hr: -1, hrv: 0, steps: 340, active: 3 },
  { sleep: -0.1, hr: 1, hrv: -2, steps: -260, active: -3 },
  { sleep: 0.1, hr: 0, hrv: 1, steps: 90, active: 1 },
  { sleep: -0.2, hr: 1, hrv: -1, steps: -140, active: -1 },
  { sleep: 0.1, hr: -1, hrv: 0, steps: 210, active: 2 }
];

function buildSamples(personId, baseline) {
  const now = new Date();

  return sampleOffsets.map((offset, index) => {
    const measuredAt = new Date(now);
    measuredAt.setDate(now.getDate() - (index + 1));
    measuredAt.setHours(8, 0, 0, 0);

    return {
      personId,
      measuredAt,
      sleepDurationHours: roundOne(baseline.sleepDurationHours + offset.sleep),
      sleepStartTime: baseline.sleepStartTime,
      restingHr: baseline.restingHr + offset.hr,
      hrvMs: baseline.hrvMs + offset.hrv,
      steps: baseline.steps + offset.steps,
      activeMinutes: baseline.activeMinutes + offset.active,
      source: "demo-seed",
      createdAt: now,
      updatedAt: now
    };
  });
}

function roundOne(value) {
  return Math.round(value * 10) / 10;
}

async function main() {
  const mongodbUri = process.env.MONGODB_URI;
  if (!mongodbUri) {
    throw new Error("Missing MONGODB_URI. Add it to .env.local before running the demo seed.");
  }

  await mongoose.connect(mongodbUri, {
    dbName: "lifetwin",
    bufferCommands: false,
    retryWrites: true,
    w: "majority"
  });

  const db = mongoose.connection.db;
  const people = db.collection("people");
  const wearableSamples = db.collection("wearableSamples");

  for (const demoPerson of demoPeople) {
    const now = new Date();
    const { baseline, ...personFields } = demoPerson;
    const result = await people.findOneAndUpdate(
      { displayName: demoPerson.displayName },
      {
        $set: {
          ...personFields,
          baselineStatus: "ready",
          wearableRequired: true,
          updatedAt: now
        },
        $setOnInsert: {
          gender: "unknown",
          createdAt: now
        }
      },
      { upsert: true, returnDocument: "after" }
    );

    const person = result.value || result;
    if (!person?._id) {
      throw new Error(`Could not upsert demo person ${demoPerson.displayName}`);
    }
    await wearableSamples.deleteMany({
      personId: person._id,
      source: "demo-seed"
    });

    const samples = buildSamples(person._id, baseline);
    await wearableSamples.insertMany(samples);

    console.log(`Seeded ${samples.length} wearable samples for ${demoPerson.displayName}`);
  }

  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error(error instanceof Error ? error.message : error);
  await mongoose.disconnect();
  process.exit(1);
});
