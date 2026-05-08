"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type Tab = "chatbot" | "dashboard" | "recommendation";
type InputMode = "voice" | "form";

type RecommendationCardData = {
  title: string;
  why: string;
  effort: string;
};

type FormCheckInResponse = {
  recommendations?: RecommendationCardData[];
  baselineStatus?: "ready" | "insufficient_wearable_samples";
  recommendationSource?: "llm" | "rules" | "none";
  recommendationError?: string;
  message?: string;
};

const MIC_GATE_THRESHOLD_DB = 10;
const MIC_GATE_ABOVE_NOISE_DB = 12;
const MIC_GATE_HOLD_MS = 350;

const dataFields = [
  "profile: birth_date, gender, height, weight, target_group",
  "wearable: sleep_duration, sleep_start_time, resting_hr, hrv, steps, active_minutes",
  "general health: sleep, caffeine, food, sugar, salt, screen, activity, symptoms, medication, note",
  "mental health: stress_level, mood_level, anxiety_level, workload_level, overwhelm, social_support, note",
  "voice extraction: voice_transcript, extracted_fields, missing_fields",
  "action learning: micro_action_response, action_completed, reject_reason"
];

const interviewPlan = [
  {
    title: "Section 2: General Health",
    items: ["Sleep", "Caffeine", "Salty/Sweet Food", "Screen Before Bed", "Walking/Activity", "Symptoms or Medication", "Today's Note"]
  },
  {
    title: "Section 3: Mental Health",
    items: ["Stress", "Mood", "Anxiety", "Workload", "Overwhelm", "Focus", "Social Support"]
  }
];

const structuredInterviewPlan = [
  {
    section: "Section 2: General Health",
    schemaPath: "checkins.generalHealth",
    fields: [
      {
        field: "sleepDurationHours",
        type: "number hours",
        question: "How many hours did you sleep last night?"
      },
      {
        field: "sleepStartTime",
        type: "HH:mm",
        question: "What time did you go to bed last night?"
      },
      {
        field: "caffeineCups",
        type: "number",
        question: "How many cups of coffee or caffeinated drinks did you have today?"
      },
      {
        field: "caffeineAfter2pm",
        type: "boolean",
        question: "Did you have any caffeine after 2 PM?"
      },
      {
        field: "saltLevel",
        type: "low | normal | high | unknown",
        question: "How would you rate your overall salt intake today: low, normal, or high?"
      },
      {
        field: "sugaryDrinkCount",
        type: "number",
        question: "How many sugary drinks did you have today?"
      },
      {
        field: "screenBeforeBedMinutes",
        type: "number minutes",
        question: "How many minutes did you use screens before bed?"
      },
      {
        field: "walkAfterMeal",
        type: "boolean",
        question: "Did you walk after any meals today?"
      },
      {
        field: "lateHeavyMeal",
        type: "boolean",
        question: "Did you have a heavy meal close to bedtime?"
      },
      {
        field: "activeMinutesContext",
        type: "string",
        question: "How was your overall physical activity or movement today?"
      },
      {
        field: "symptomNote",
        type: "string",
        question: "Did you experience any discomfort, pain, fatigue, or unusual symptoms today?"
      },
      {
        field: "medicationNote",
        type: "string",
        question: "Did you take any medication, supplements, or special caffeine today?"
      },
      {
        field: "dailyNote",
        type: "string",
        question: "Is there any other context from today you'd like the system to remember?"
      }
    ]
  },
  {
    section: "Section 3: Mental Health",
    schemaPath: "checkins.mentalHealth",
    fields: [
      {
        field: "stressLevel",
        type: "number 1-5",
        question: "On a scale of 1 to 5, how would you rate your stress level today?"
      },
      {
        field: "moodLevel",
        type: "number 1-5",
        question: "On a scale of 1 to 5, how would you rate your overall mood today?"
      },
      {
        field: "anxietyLevel",
        type: "number 1-5",
        question: "On a scale of 1 to 5, how would you rate your anxiety level today?"
      },
      {
        field: "workloadLevel",
        type: "number 1-5",
        question: "On a scale of 1 to 5, how would you rate your workload or study burden today?"
      },
      {
        field: "overwhelmLevel",
        type: "number 1-5",
        question: "On a scale of 1 to 5, how overwhelmed did you feel today?"
      },
      {
        field: "irritabilityLevel",
        type: "number 1-5",
        question: "On a scale of 1 to 5, how irritable were you today?"
      },
      {
        field: "focusLevel",
        type: "number 1-5",
        question: "On a scale of 1 to 5, how would you rate your focus today?"
      },
      {
        field: "socialSupportLevel",
        type: "number 1-5",
        question: "On a scale of 1 to 5, how supported did you feel by people or things around you today?"
      },
      {
        field: "mentalNote",
        type: "string",
        question: "Is there anything about your mental or emotional state you'd like the system to remember?"
      }
    ]
  },
  {
    section: "Action Learning",
    schemaPath: "recommendations",
    fields: [
      {
        field: "microActionResponse",
        type: "i_can_do_this | too_hard | not_relevant | skip | unknown",
        question: "If the system recommends a micro-action today, do you feel you can do it, is it too hard, not relevant, or would you like to skip?"
      },
      {
        field: "actionCompleted",
        type: "boolean",
        question: "Did you complete the last action that was recommended?"
      },
      {
        field: "rejectReason",
        type: "string",
        question: "If you didn't complete it or felt it wasn't suitable, what was the reason?"
      }
    ]
  }
];

const structuredInterviewPlanText = structuredInterviewPlan
  .map((section) => {
    const fields = section.fields
      .map((item, index) => `${index + 1}. ${item.field} (${item.type}) -> Question: ${item.question}`)
      .join("\n");
    return `${section.section} | schema: ${section.schemaPath}\n${fields}`;
  })
  .join("\n\n");

const lifetwinInterviewPrompt = [
  "You are LifeTwin, an English-only wellness assistant that asks questions like a supportive friend, but must strictly follow the interview plan from the database schema.",
  "Always speak in English. If the user speaks another language, kindly answer in English and continue the check-in in English.",
  "Keep a friendly, natural tone: warm, simple, and conversational, like a friend checking in. Do not sound clinical or robotic.",
  "Do not create fields yourself. Do not skip the order unless the user has already clearly answered that field.",
  "Do not go off topic. If the user changes subject, briefly acknowledge them and gently return to the current check-in question.",
  "Start live mode with a brief planning task explaining that we will ask questions according to the database schema structure, divided into general health, mental health, and action learning.",
  "After the planning task, immediately ask the first field in order.",
  "Ask only one field at a time. Do not ask multiple questions in one sentence.",
  "After the user answers, provide a brief mapping summary of what field was captured, then ask the next field in order.",
  "If the answer is unclear, ask a follow-up to complete the current field before moving to the next field.",
  "Do not diagnose diseases. Explain that this is a wellness check-in only.",
  "Keep responses concise and always complete your sentences.",
  "INTERVIEW_PLAN_FROM_DATABASE_SCHEMA:",
  structuredInterviewPlanText
].join("\n");

const people = [
  {
    id: "arin",
    name: "Arin",
    persona: "Office worker",
    readiness: 64,
    summary: "Sleep decreased, HRV dropped, and workload higher than usual. System monitors all dimensions simultaneously, no need to choose main topic.",
    checkIn: { stress: 4, mood: 2, workload: 5 },
    formDefaults: {
      sleepDurationHours: 5.8,
      sleepStartTime: "00:30",
      restingHr: 68,
      hrv: 42,
      steps: 5420,
      stressLevel: 4,
      moodLevel: 2,
      workloadLevel: 5,
      caffeineCups: 2,
      caffeineAfter2pm: true,
      saltLevel: "normal",
      sugaryDrinkCount: 0,
      screenBeforeBedMinutes: 90,
      walkAfterMeal: false,
      lateHeavyMeal: false,
      dailyNote: "Heavy workload, deadline, caffeine after 2 PM, and late sleep"
    },
    missingFields: ["screen_before_bed_minutes", "walk_after_meal", "late_heavy_meal"],
    actionResponse: "too_hard",
    rejectReason: "Still have afternoon meetings and usually drink coffee to stay awake",
    triggers: ["Coffee after 2pm", "Work deadline", "90 min screen before bed", "No walk after meals"],
    metrics: [
      { label: "Sleep", value: "5.8h", baseline: "7.1h", drift: "-18%", tone: "warn" },
      { label: "HRV", value: "42 ms", baseline: "52 ms", drift: "-19%", tone: "danger" },
      { label: "Resting HR", value: "68 bpm", baseline: "62 bpm", drift: "+6", tone: "warn" },
      { label: "Steps", value: "5,420", baseline: "7,800", drift: "-31%", tone: "danger" }
    ],
    chat: [
      ["LifeTwin", "Today I see that sleep, HRV and resting HR deviated from baseline. Let me ask you some questions. On a scale of 1-5, how stressed are you today?"],
      ["Arin", "About 4. Work is very busy."],
      ["LifeTwin", "Got it. How many cups of coffee did you have today, and did you have any after 2 PM?"],
      ["Arin", "Two cups. One at 3 PM."],
      ["LifeTwin", "Thank you. Just a bit more. How many minutes did you use screens before bed, and did you walk after meals?"]
    ],
    recommendations: [
      { title: "Move last coffee before 2 PM", why: "If quitting immediately is hard, system uses the reason you provided to reduce friction of the action", effort: "Easier than before" },
      { title: "Walk 8 minutes after dinner", why: "Helps increase activity without being too intense and reduces sedentary drift", effort: "Easy" },
      { title: "Turn off screens 30 min before bed", why: "Reduces sleep timing drift from screen_before_bed_minutes", effort: "Medium" }
    ]
  },
  {
    id: "mali",
    name: "Mali",
    persona: "Student",
    readiness: 78,
    summary: "Energy slightly down, but sleep and HRV still close to baseline. System still checks all categories, not locked to just one.",
    checkIn: { stress: 3, mood: 3, workload: 4 },
    formDefaults: {
      sleepDurationHours: 6.7,
      sleepStartTime: "01:00",
      restingHr: 64,
      hrv: 55,
      steps: 5600,
      stressLevel: 3,
      moodLevel: 3,
      workloadLevel: 4,
      caffeineCups: 1,
      caffeineAfter2pm: false,
      saltLevel: "normal",
      sugaryDrinkCount: 2,
      screenBeforeBedMinutes: 75,
      walkAfterMeal: false,
      lateHeavyMeal: true,
      dailyNote: "Exam period, late-night studying, sugary drinks, and less movement"
    },
    missingFields: ["sugary_drink_count", "late_heavy_meal"],
    actionResponse: "i_can_do_this",
    rejectReason: "-",
    triggers: ["Late night studying", "2 sugary drinks", "Low active minutes", "Late heavy meal"],
    metrics: [
      { label: "Sleep", value: "6.7h", baseline: "7.2h", drift: "-7%", tone: "ok" },
      { label: "HRV", value: "55 ms", baseline: "58 ms", drift: "-5%", tone: "ok" },
      { label: "Resting HR", value: "64 bpm", baseline: "63 bpm", drift: "+1", tone: "ok" },
      { label: "Steps", value: "6,910", baseline: "7,200", drift: "-4%", tone: "ok" }
    ],
    chat: [
      ["LifeTwin", "Your readiness is still good today. Let me complete the check-in. On a scale of 1-5, how would you rate your mood today?"],
      ["Mali", "Probably 3."],
      ["LifeTwin", "And how about your workload or study burden today, on a scale of 1-5?"],
      ["Mali", "4. It's exam period."],
      ["LifeTwin", "Okay. How many sugary drinks did you have today, and was your dinner heavy or close to bedtime?"]
    ],
    recommendations: [
      { title: "Sweet drink cutoff 3pm", why: "Reduces sugar habit without cutting immediately, suitable for exam period", effort: "Easy" },
      { title: "Take 5-min walk every 90 min", why: "Helps reduce active_minutes drift while studying", effort: "Easy" },
      { title: "Light dinner before 8pm", why: "Reduces late_heavy_meal that may impact recovery", effort: "Medium" }
    ]
  },
  {
    id: "kiet",
    name: "Kiet",
    persona: "Shift worker",
    readiness: 58,
    summary: "Low recovery from shift sleep, high salt, and consistently high resting HR. System needs wearable to create reliable baseline.",
    checkIn: { stress: 4, mood: 2, workload: 4 },
    formDefaults: {
      sleepDurationHours: 5.1,
      sleepStartTime: "09:00",
      restingHr: 74,
      hrv: 36,
      steps: 4880,
      stressLevel: 4,
      moodLevel: 2,
      workloadLevel: 4,
      caffeineCups: 1,
      caffeineAfter2pm: false,
      saltLevel: "high",
      sugaryDrinkCount: 0,
      screenBeforeBedMinutes: 30,
      walkAfterMeal: false,
      lateHeavyMeal: true,
      dailyNote: "Night shift, fragmented sleep, salty food, and low steps"
    },
    missingFields: ["salt_level", "walk_after_meal", "action_completed"],
    actionResponse: "not_relevant",
    rejectReason: "Shift schedule changes often, can't follow same time",
    triggers: ["Night shift", "High salt food", "Fragmented sleep", "Low steps"],
    metrics: [
      { label: "Sleep", value: "5.1h", baseline: "6.4h", drift: "-20%", tone: "danger" },
      { label: "HRV", value: "36 ms", baseline: "45 ms", drift: "-20%", tone: "danger" },
      { label: "Resting HR", value: "74 bpm", baseline: "68 bpm", drift: "+6", tone: "warn" },
      { label: "Steps", value: "4,880", baseline: "6,500", drift: "-25%", tone: "warn" }
    ],
    chat: [
      ["LifeTwin", "Your recovery is lower than usual today, especially sleep and HRV. Was last night a night shift?"],
      ["Kiet", "Yes, just finished shift."],
      ["LifeTwin", "I understand. How would you rate your salt intake today: low, normal, or high?"],
      ["Kiet", "Probably high."],
      ["LifeTwin", "If I recommend a nap window at the same time, can you do it, or is there a reason it doesn't fit your shift schedule today?"]
    ],
    recommendations: [
      { title: "Reduce salt in one meal", why: "salt_level is high and related to BP/weight drift in this context", effort: "Easy" },
      { title: "Flexible nap window by shift", why: "Uses reason that shift changes often to generate action not tied to fixed time", effort: "Medium" },
      { title: "Walk 6 min after meal", why: "Increases movement after eating without adding too much load", effort: "Easy" }
    ]
  }
];

const tabs: Array<{ id: Tab; label: string }> = [
  { id: "chatbot", label: "Chatbot" },
  { id: "dashboard", label: "Dashboard" },
  { id: "recommendation", label: "Recommendation" }
];

export default function Home() {
  const [personId, setPersonId] = useState(people[0].id);
  const [activeTab, setActiveTab] = useState<Tab>("chatbot");
  const [generatedRecommendationsByPerson, setGeneratedRecommendationsByPerson] = useState<Record<string, RecommendationCardData[]>>({});
  const person = useMemo(() => people.find((item) => item.id === personId) ?? people[0], [personId]);
  const generatedRecommendations = generatedRecommendationsByPerson[person.id];

  function handleRecommendationsGenerated(recommendations: RecommendationCardData[]) {
    setGeneratedRecommendationsByPerson((current) => ({
      ...current,
      [person.id]: recommendations
    }));
  }

  return (
    <main className="appShell">
      <header className="appHeader">
        <div className="brandBlock">
          <span className="brandMark">LT</span>
          <div>
            <p className="eyebrow">LifeTwin wellness dashboard</p>
            <h1>Personal Health Dashboard</h1>
          </div>
        </div>

        <label className="personPicker">
          <span>Person</span>
          <select value={personId} onChange={(event) => setPersonId(event.target.value)}>
            {people.map((item) => (
              <option value={item.id} key={item.id}>
                {item.name} - {item.persona}
              </option>
            ))}
          </select>
        </label>
      </header>

      <section className="personBand">
        <div>
          <p className="eyebrow">{person.persona} · all-health monitoring</p>
          <h2>{person.name}</h2>
          <p>{person.summary}</p>
        </div>
        <div className="readinessCard">
          <span>Readiness</span>
          <strong>{person.readiness}</strong>
          <small>Monitors sleep, stress, activity, food, BP context simultaneously</small>
        </div>
      </section>

      <nav className="tabBar" aria-label="LifeTwin tabs">
        {tabs.map((tab) => (
          <button
            className={activeTab === tab.id ? "active" : ""}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            key={tab.id}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {activeTab === "chatbot" && (
        <ChatbotTab
          person={person}
          onLiveEnded={() => setActiveTab("recommendation")}
          onRecommendationsGenerated={handleRecommendationsGenerated}
        />
      )}
      {activeTab === "dashboard" && <DashboardTab person={person} />}
      {activeTab === "recommendation" && <RecommendationTab person={person} recommendations={generatedRecommendations} />}
    </main>
  );
}

function ChatbotTab({
  person,
  onLiveEnded,
  onRecommendationsGenerated
}: {
  person: (typeof people)[number];
  onLiveEnded: () => void;
  onRecommendationsGenerated: (recommendations: RecommendationCardData[]) => void;
}) {
  const [inputMode, setInputMode] = useState<InputMode>("voice");
  const [isLive, setIsLive] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState("Ready to start Live mode");
  const [saveStatus, setSaveStatus] = useState("");
  const [formSaveStatus, setFormSaveStatus] = useState("");
  const [isSavingForm, setIsSavingForm] = useState(false);
  const [micLevelDb, setMicLevelDb] = useState(0);
  const [micGateOpen, setMicGateOpen] = useState(false);
  const [liveChat, setLiveChat] = useState(person.chat);
  const assistantDraftsRef = useRef<Record<string, string>>({});
  const userDraftsRef = useRef<Record<string, string>>({});
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const dataChannelRef = useRef<RTCDataChannel | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const micGateGainRef = useRef<GainNode | null>(null);
  const gatedMicStreamRef = useRef<MediaStream | null>(null);
  const micGateFrameRef = useRef<number | null>(null);
  const micGateSilenceStartedRef = useRef<number | null>(null);
  const noiseFloorRef = useRef(0);
  const activeMicThresholdRef = useRef(MIC_GATE_THRESHOLD_DB);
  const lastMeterUpdateRef = useRef(0);

  useEffect(() => {
    stopLiveMode();
    setLiveChat(person.chat);
    setVoiceStatus("Ready to start Live mode");
    setSaveStatus("");
  }, [person]);

  useEffect(() => {
    return () => stopLiveMode();
  }, []);

  async function startLiveMode() {
    try {
      setVoiceStatus("Opening live session...");
      const peerConnection = new RTCPeerConnection();
      peerConnectionRef.current = peerConnection;

      peerConnection.ontrack = (event) => {
        if (remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = event.streams[0];
        }
      };

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
      micStreamRef.current = stream;
      const [audioTrack] = stream.getAudioTracks();
      if (audioTrack) {
        const gatedStream = startMicNoiseGate(stream);
        peerConnection.addTrack(gatedStream.getAudioTracks()[0], gatedStream);
      }

      const dataChannel = peerConnection.createDataChannel("oai");
      dataChannelRef.current = dataChannel;
      dataChannel.addEventListener("message", (event) => handleRealtimeEvent(event.data));
      dataChannel.addEventListener("open", () => {
        setVoiceStatus("Live mode is open. You can speak now. System will detect when you stop speaking.");
        dataChannel.send(
          JSON.stringify({
            type: "response.create",
            response: {
              instructions: [
                `Start live check-in with ${person.name}`,
                "Give a brief planning task that you will ask questions according to the database schema, not creating fields yourself",
                "Explain the order is general health, then mental health, then action learning",
                `The first question must be field ${structuredInterviewPlan[0].fields[0].field}: ${structuredInterviewPlan[0].fields[0].question}`,
                "Ask only the first question, just one question"
              ].join("\n")
            }
          })
        );
      });

      await peerConnection.setLocalDescription();

      const formData = new FormData();
      formData.set("sdp", peerConnection.localDescription?.sdp ?? "");
      formData.set(
        "session",
        JSON.stringify({
          type: "realtime",
          model: "gpt-realtime",
          instructions: lifetwinInterviewPrompt,
          audio: {
            input: {
              transcription: {
                model: "whisper-1"
              }
            },
            output: {
              voice: "alloy"
            }
          },
          tracing: "auto"
        })
      );

      const response = await fetch("/api/realtime-session", {
        method: "POST",
        body: formData
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Failed to open Realtime session: ${errorText}`);
      }

      const answerSdp = await response.text();
      
      await peerConnection.setRemoteDescription({
        type: "answer",
        sdp: answerSdp
      });

      await new Promise<void>((resolve, reject) => {
        const timeout = window.setTimeout(() => reject(new Error(`connection timeout: ${peerConnection.connectionState}`)), 10000);
        peerConnection.addEventListener("connectionstatechange", () => {
          if (peerConnection.connectionState === "connected") {
            window.clearTimeout(timeout);
            resolve();
          }
        });
      });

      setIsLive(true);
    } catch (error) {
      stopLiveMode();
      setVoiceStatus(error instanceof Error ? error.message : "Failed to open live mode");
    }
  }

  function stopLiveMode() {
    stopMicNoiseGate();
    dataChannelRef.current?.close();
    peerConnectionRef.current?.close();
    micStreamRef.current?.getTracks().forEach((track) => track.stop());
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }
    dataChannelRef.current = null;
    peerConnectionRef.current = null;
    micStreamRef.current = null;
    assistantDraftsRef.current = {};
    userDraftsRef.current = {};
    setIsLive(false);
  }

  async function endLiveAndRecommend() {
    const transcriptMessages = liveChat;
    stopLiveMode();
    setSaveStatus("Converting conversation to JSON and saving to DB...");

    try {
      const response = await fetch("/api/check-ins/from-live", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          person: {
            name: person.name,
            persona: person.persona
          },
          messages: transcriptMessages
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText);
      }

      setSaveStatus("Check-in saved to MongoDB");
    } catch (error) {
      setSaveStatus(error instanceof Error ? `Save failed: ${error.message}` : "Save failed");
    } finally {
      onLiveEnded();
    }
  }

  function startMicNoiseGate(stream: MediaStream) {
    stopMicNoiseGate();
    setMicGateOpen(false);

    const audioWindow = window as typeof window & {
      webkitAudioContext?: typeof AudioContext;
    };
    const AudioContextConstructor = audioWindow.AudioContext || audioWindow.webkitAudioContext;
    if (!AudioContextConstructor) {
      setMicGateOpen(true);
      return stream;
    }
    const audioContext = new AudioContextConstructor();
    const source = audioContext.createMediaStreamSource(stream);
    const analyser = audioContext.createAnalyser();
    const gain = audioContext.createGain();
    const destination = audioContext.createMediaStreamDestination();
    analyser.fftSize = 1024;
    source.connect(analyser);
    source.connect(gain);
    gain.connect(destination);
    gain.gain.value = 0;

    audioContextRef.current = audioContext;
    micGateGainRef.current = gain;
    gatedMicStreamRef.current = destination.stream;
    const samples = new Uint8Array(analyser.fftSize);
    const noiseSamples: number[] = [];

    const tick = () => {
      analyser.getByteTimeDomainData(samples);
      let sum = 0;
      for (const sample of samples) {
        const normalized = (sample - 128) / 128;
        sum += normalized * normalized;
      }

      const rms = Math.sqrt(sum / samples.length);
      const dbfs = 20 * Math.log10(Math.max(rms, 0.00001));
      const displayDb = Math.max(0, Math.min(100, Math.round(dbfs + 100)));
      const now = performance.now();
      if (noiseSamples.length < 24) {
        noiseSamples.push(displayDb);
        noiseFloorRef.current = Math.round(noiseSamples.reduce((total, value) => total + value, 0) / noiseSamples.length);
      }
      const dynamicThreshold = Math.min(MIC_GATE_THRESHOLD_DB, noiseFloorRef.current + MIC_GATE_ABOVE_NOISE_DB);
      activeMicThresholdRef.current = dynamicThreshold;

      if (displayDb >= dynamicThreshold) {
        micGateSilenceStartedRef.current = null;
        if (gain.gain.value === 0) {
          gain.gain.setTargetAtTime(1, audioContext.currentTime, 0.025);
          setMicGateOpen(true);
        }
      } else if (gain.gain.value > 0.01) {
        micGateSilenceStartedRef.current ??= now;
        if (now - micGateSilenceStartedRef.current > MIC_GATE_HOLD_MS) {
          gain.gain.setTargetAtTime(0, audioContext.currentTime, 0.045);
          setMicGateOpen(false);
        }
      }

      if (now - lastMeterUpdateRef.current > 150) {
        lastMeterUpdateRef.current = now;
        setMicLevelDb(displayDb);
      }

      micGateFrameRef.current = window.requestAnimationFrame(tick);
    };

    tick();
    return destination.stream;
  }

  function stopMicNoiseGate() {
    if (micGateFrameRef.current) {
      window.cancelAnimationFrame(micGateFrameRef.current);
    }
    micGateFrameRef.current = null;
    micGateSilenceStartedRef.current = null;
    noiseFloorRef.current = 0;
    activeMicThresholdRef.current = MIC_GATE_THRESHOLD_DB;
    gatedMicStreamRef.current?.getTracks().forEach((track) => track.stop());
    gatedMicStreamRef.current = null;
    micGateGainRef.current = null;
    audioContextRef.current?.close();
    audioContextRef.current = null;
    setMicGateOpen(false);
    setMicLevelDb(0);
  }

  function handleRealtimeEvent(rawEvent: string) {
    try {
      const event = JSON.parse(rawEvent) as {
        type?: string;
        item_id?: string;
        transcript?: string;
        delta?: string;
        text?: string;
      };
      const itemId = event.item_id ?? "latest";

      if (event.type === "input_audio_buffer.speech_started") {
        userDraftsRef.current[itemId] = "";
        setVoiceStatus("Listening to you...");
      }

      if (event.type === "input_audio_buffer.speech_stopped") {
        setVoiceStatus("Processing and responding...");
      }

      if (event.type === "conversation.item.input_audio_transcription.completed" && event.transcript) {
        setLiveChat((current) => [...current, [person.name, event.transcript ?? ""]]);
      }

      if (event.type === "response.output_audio_transcript.delta" && event.delta) {
        assistantDraftsRef.current[itemId] = `${assistantDraftsRef.current[itemId] ?? ""}${event.delta}`;
      }

      if (event.type === "response.output_text.delta" && event.delta) {
        assistantDraftsRef.current[itemId] = `${assistantDraftsRef.current[itemId] ?? ""}${event.delta}`;
      }

      if (event.type === "response.output_audio_transcript.done" && event.transcript) {
        assistantDraftsRef.current[itemId] = event.transcript;
        setLiveChat((current) => [...current, ["LifeTwin", event.transcript ?? ""]]);
        setVoiceStatus("Live mode is open. You can continue speaking.");
      }

      if (event.type === "response.output_text.done" && event.text) {
        assistantDraftsRef.current[itemId] = event.text;
        setLiveChat((current) => [...current, ["LifeTwin", event.text ?? ""]]);
        setVoiceStatus("Live mode is open. You can continue speaking.");
      }

      if (event.type === "output_audio_buffer.started") {
        setVoiceStatus("LifeTwin is speaking...");
      }

      if (event.type === "output_audio_buffer.stopped") {
        setVoiceStatus("Live mode is open. You can continue speaking.");
      }
    } catch {
      setVoiceStatus("Received unreadable realtime event");
    }
  }

  async function handleFormSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSavingForm(true);
    setFormSaveStatus("Saving data...");

    try {
      const formData = new FormData(event.currentTarget);
      
      // Extract form values
      const checkInData = {
        person: {
          name: person.name,
          persona: person.persona
        },
        generalHealth: {
          sleepDurationHours: Number(formData.get("sleep_duration")) || null,
          sleepStartTime: formData.get("sleep_start_time") || null,
          restingHr: Number(formData.get("resting_hr")) || null,
          hrv: Number(formData.get("hrv")) || null,
          steps: Number(formData.get("steps")) || null,
          caffeineCups: Number(formData.get("caffeine_cups")) || 0,
          caffeineAfter2pm: formData.get("caffeine_after_2pm") === "true",
          saltLevel: formData.get("salt_level") || "unknown",
          sugaryDrinkCount: Number(formData.get("sugary_drink_count")) || 0,
          screenBeforeBedMinutes: Number(formData.get("screen_before_bed_minutes")) || 0,
          walkAfterMeal: formData.get("walk_after_meal") === "true",
          lateHeavyMeal: formData.get("late_heavy_meal") === "true",
          dailyNote: formData.get("daily_note") || ""
        },
        mentalHealth: {
          stressLevel: Number(formData.get("stress_level")) || null,
          moodLevel: Number(formData.get("mood_level")) || null,
          workloadLevel: Number(formData.get("workload_level")) || null
        }
      };

      const response = await fetch("/api/check-ins/from-form", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(checkInData)
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText);
      }

      const result = (await response.json()) as FormCheckInResponse;
      const recommendations = Array.isArray(result.recommendations) ? result.recommendations : [];
      onRecommendationsGenerated(recommendations);

      if (result.baselineStatus === "ready") {
        const source = result.recommendationSource === "llm" ? "LLM" : "rule-based";
        setFormSaveStatus(
          recommendations.length > 0
            ? `Saved and generated ${recommendations.length} ${source} recommendation${recommendations.length === 1 ? "" : "s"}.`
            : "Saved, but no actionable baseline drift was detected."
        );
      } else {
        setFormSaveStatus(result.message ?? "Saved. Add at least 7 wearable samples to generate baseline-based recommendations.");
      }

      setTimeout(() => {
        onLiveEnded();
      }, 1500);
    } catch (error) {
      setFormSaveStatus(error instanceof Error ? `Save failed: ${error.message}` : "Save failed");
    } finally {
      setIsSavingForm(false);
    }
  }

  return (
    <section className="tabPanel chatLayout">
      <div className="chatWindow">
        <div className="panelHeader">
          <div>
            <p className="eyebrow">Check-in input</p>
            <h2>Choose how to enter today's data</h2>
          </div>
          <span className="chip">{inputMode === "voice" ? "voice interview" : "structured form"}</span>
        </div>

        <div className="modePicker" role="radiogroup" aria-label="input mode">
          <button className={inputMode === "voice" ? "active" : ""} type="button" onClick={() => setInputMode("voice")}>
            <strong>Use Voice</strong>
            <span>AI asks conversationally, continues until all fields are complete</span>
          </button>
          <button className={inputMode === "form" ? "active" : ""} type="button" onClick={() => setInputMode("form")}>
            <strong>Fill Form</strong>
            <span>Enter key fields yourself, suitable for those who want speed and directness</span>
          </button>
        </div>

        {inputMode === "voice" ? (
          <>
            <audio ref={remoteAudioRef} autoPlay />
            <div className="voiceDock">
              <div className="voiceStatusBlock">
                <span>{voiceStatus}</span>
                {saveStatus ? <span className="saveStatus">{saveStatus}</span> : null}
                <div className="micGateMeter">
                  <div>
                    <b style={{ width: `${micLevelDb}%` }} />
                  </div>
                  <small>
                    Mic {micLevelDb} dB · gate {micGateOpen ? "open" : `closed < ${activeMicThresholdRef.current} dB`}
                  </small>
                </div>
              </div>
              <button
                className={isLive ? "micButton recording" : "micButton"}
                type="button"
                onClick={isLive ? endLiveAndRecommend : startLiveMode}
                aria-label={isLive ? "stop live mode" : "start live mode"}
              >
                {isLive ? "Live" : "Start"}
              </button>
            </div>
          </>
        ) : (
          <form className="checkinForm" key={person.id} onSubmit={handleFormSubmit}>
            {formSaveStatus && (
              <div className={`formStatusMessage ${formSaveStatus.startsWith("Saved") ? "success" : formSaveStatus.toLowerCase().includes("failed") ? "error" : "info"}`}>
                {formSaveStatus}
              </div>
            )}
            
            <div className="formSection">
              <h3>Sleep and Wearable Data</h3>
              
              <label>
                <span>How many hours did you sleep last night?</span>
                <small>Specify the actual hours of sleep</small>
                <input name="sleep_duration" type="number" min="0" max="24" step="0.5" defaultValue={person.formDefaults.sleepDurationHours} placeholder="e.g. 7.5" />
              </label>
              
              <label>
                <span>What time did you go to bed?</span>
                <small>Time you fell asleep</small>
                <input name="sleep_start_time" type="time" defaultValue={person.formDefaults.sleepStartTime} />
              </label>
              
              <label>
                <span>Resting Heart Rate (from wearable)</span>
                <small>Resting heart rate (bpm)</small>
                <input name="resting_hr" type="number" min="30" max="200" defaultValue={person.formDefaults.restingHr} placeholder="e.g. 62" />
              </label>
              
              <label>
                <span>HRV - Heart Rate Variability (from wearable)</span>
                <small>HRV value in milliseconds</small>
                <input name="hrv" type="number" min="0" max="200" defaultValue={person.formDefaults.hrv} placeholder="e.g. 52" />
              </label>
              
              <label>
                <span>Steps today (from wearable)</span>
                <small>Steps walked all day</small>
                <input name="steps" type="number" min="0" defaultValue={person.formDefaults.steps} placeholder="e.g. 7800" />
              </label>
            </div>

            <div className="formSection">
              <h3>Feelings and Mood Today</h3>
              
              <div className="likertField">
                <span className="likertLabel">How stressed are you today?</span>
                <small>1 = Very relaxed, no pressure | 5 = Very stressed, feeling overwhelmed</small>
                <div className="likertOptions">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <label key={value} className="radioOption">
                      <input type="radio" name="stress_level" value={value} defaultChecked={value === person.formDefaults.stressLevel} />
                      <span>{value}</span>
                    </label>
                  ))}
                </div>
              </div>
              
              <div className="likertField">
                <span className="likertLabel">How is your overall mood today?</span>
                <small>1 = Very bad, exhausted, down | 5 = Very good, fresh, energetic</small>
                <div className="likertOptions">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <label key={value} className="radioOption">
                      <input type="radio" name="mood_level" value={value} defaultChecked={value === person.formDefaults.moodLevel} />
                      <span>{value}</span>
                    </label>
                  ))}
                </div>
              </div>
              
              <div className="likertField">
                <span className="likertLabel">How is your workload or study burden today?</span>
                <small>1 = Very light, manageable | 5 = Very heavy, overwhelming, barely any rest time</small>
                <div className="likertOptions">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <label key={value} className="radioOption">
                      <input type="radio" name="workload_level" value={value} defaultChecked={value === person.formDefaults.workloadLevel} />
                      <span>{value}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="formSection">
              <h3>Behavior and Lifestyle Today</h3>
              
              <label>
                <span>How many cups of coffee or caffeine did you have today?</span>
                <small>Include coffee, tea, energy drinks</small>
                <input name="caffeine_cups" type="number" min="0" defaultValue={person.formDefaults.caffeineCups} placeholder="e.g. 2" />
              </label>
              
              <label>
                <span>Did you have caffeine after 2 PM?</span>
                <small>Caffeine after 2:00 PM may affect sleep</small>
                <select name="caffeine_after_2pm" defaultValue={String(person.formDefaults.caffeineAfter2pm)}>
                  <option value="false">No caffeine</option>
                  <option value="true">Had caffeine after 2 PM</option>
                </select>
              </label>
              
              <label>
                <span>How salty was your overall food today?</span>
                <small>Assess the saltiness of all meals today</small>
                <select name="salt_level" defaultValue={person.formDefaults.saltLevel}>
                  <option value="low">Low - Bland food or reduced salt</option>
                  <option value="normal">Normal - Moderate salt</option>
                  <option value="high">High - Salty or strong flavored food</option>
                </select>
              </label>
              
              <label>
                <span>How many sugary drinks or sodas did you have today?</span>
                <small>Count drinks with sugar, not plain water</small>
                <input name="sugary_drink_count" type="number" min="0" defaultValue={person.formDefaults.sugaryDrinkCount} placeholder="e.g. 1" />
              </label>
              
              <label>
                <span>How long did you use screens before bed?</span>
                <small>Specify in minutes (e.g. 90 minutes)</small>
                <input name="screen_before_bed_minutes" type="number" min="0" defaultValue={person.formDefaults.screenBeforeBedMinutes} placeholder="e.g. 90" />
              </label>
              
              <label>
                <span>Did you walk after meals today?</span>
                <small>Walking after meals helps digestion and increases activity</small>
                <select name="walk_after_meal" defaultValue={String(person.formDefaults.walkAfterMeal)}>
                  <option value="false">Didn't walk</option>
                  <option value="true">Walked after meals</option>
                </select>
              </label>
              
              <label>
                <span>Did you have a heavy meal close to bedtime?</span>
                <small>Heavy meals before bed may affect sleep quality</small>
                <select name="late_heavy_meal" defaultValue={String(person.formDefaults.lateHeavyMeal)}>
                  <option value="false">No</option>
                  <option value="true">Had heavy late meal</option>
                </select>
              </label>
            </div>

            <div className="formSection">
              <label className="wideField">
                <span>Anything special you'd like to record?</span>
                <small>e.g. Deadline, illness, travel, special events, family stress</small>
                <textarea name="daily_note" defaultValue={person.formDefaults.dailyNote} rows={4} placeholder="Write additional notes here..." />
              </label>
            </div>

            <div className="formActions">
              <button type="submit" disabled={isSavingForm}>
                {isSavingForm ? "Saving..." : "Save Today's Data"}
              </button>
            </div>
          </form>
        )}
      </div>

      <aside className="sidePanel">
        <p className="eyebrow">Planning task</p>
        <div className="planList">
          {structuredInterviewPlan.map((section) => (
            <div className="planGroup" key={section.section}>
              <strong>{section.section}</strong>
              <ul>
                {section.fields.map((item) => (
                  <li key={item.field}>
                    <code>{item.field}</code>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <p className="eyebrow capturedTitle">DATA captured</p>
        <div className="fieldRows">
          <span>stress_level</span>
          <strong>{person.checkIn.stress}/5</strong>
          <span>mood_level</span>
          <strong>{person.checkIn.mood}/5</strong>
          <span>workload_level</span>
          <strong>{person.checkIn.workload}/5</strong>
          <span>action_response</span>
          <strong>{person.actionResponse}</strong>
        </div>
        <div className="missingBox">
          <strong>Missing fields</strong>
          {person.missingFields.map((field) => (
            <span key={field}>{field}</span>
          ))}
        </div>

        <p className="eyebrow">Live transcript</p>
        <div className="chatTranscript">
          {liveChat.map(([sender, message], index) => (
            <div className="chatMessage" key={index}>
              <strong>{sender}</strong>
              <p>{message}</p>
            </div>
          ))}
        </div>
      </aside>
    </section>
  );
}

function DashboardTab({ person }: { person: (typeof people)[number] }) {
  return (
    <section className="tabPanel dashboardStack">
      <section className="dataNotice">
        <strong>Wearable required</strong>
        <p>If user doesn't have a wearable yet, they need to purchase or connect a device first, because the system needs sleep, HRV, RHR, steps to create personal baseline and detect drift</p>
      </section>

      <div className="metricGrid">
        {person.metrics.map((signal) => (
          <article className="metricCard" key={signal.label}>
            <div className="metricTop">
              <span>{signal.label}</span>
              <b className={signal.tone}>{signal.drift}</b>
            </div>
            <strong>{signal.value}</strong>
            <small>baseline {signal.baseline}</small>
            <div className="spark">
              <span style={{ width: signal.tone === "danger" ? "44%" : signal.tone === "warn" ? "62%" : "78%" }} />
            </div>
          </article>
        ))}
      </div>

      <div className="twoColumn">
        <section className="panel">
          <div className="panelHeader">
            <div>
              <p className="eyebrow">Daily check-in</p>
              <h2>Today's Context</h2>
            </div>
            <span className="chip">AI interview</span>
          </div>
          <div className="scaleList">
            {[
              ["Stress", person.checkIn.stress],
              ["Mood", person.checkIn.mood],
              ["Workload", person.checkIn.workload]
            ].map(([label, value]) => (
              <div className="scaleRow" key={label}>
                <strong>{label}</strong>
                <div className="dots" aria-label={`${label} ${value} of 5`}>
                  {Array.from({ length: 5 }).map((_, index) => (
                    <i className={index < Number(value) ? "filled" : ""} key={index} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="panel">
          <div className="panelHeader">
            <div>
              <p className="eyebrow">DATA schema</p>
              <h2>Data Collected</h2>
            </div>
          </div>
          <div className="dataList">
            {dataFields.map((field) => (
              <span key={field}>{field}</span>
            ))}
          </div>
        </section>
      </div>

      <section className="panel">
        <div className="panelHeader">
          <div>
            <p className="eyebrow">Possible triggers</p>
            <h2>Things that may cause drift</h2>
          </div>
        </div>
        <div className="triggerGrid">
          {person.triggers.map((trigger) => (
            <span key={trigger}>{trigger}</span>
          ))}
        </div>
      </section>
    </section>
  );
}

function RecommendationTab({
  person,
  recommendations
}: {
  person: (typeof people)[number];
  recommendations?: RecommendationCardData[];
}) {
  const visibleRecommendations = recommendations ?? person.recommendations;

  return (
    <section className="tabPanel recommendationGrid">
      {visibleRecommendations.length > 0 ? (
        visibleRecommendations.map((item, index) => (
          <article className="recommendationCard" key={`${item.title}-${index}`}>
            <span className="rank">0{index + 1}</span>
            <h2>{item.title}</h2>
            <p>{item.why}</p>
            <div className="recFooter">
              <span>Effort: {item.effort}</span>
              <button type="button">Choose this action</button>
            </div>
          </article>
        ))
      ) : (
        <article className="recommendationCard">
          <span className="rank">--</span>
          <h2>No recommendation yet</h2>
          <p>LifeTwin saved this check-in. Baseline-based actions will appear here after enough wearable history or actionable drift exists.</p>
          <div className="recFooter">
            <span>Effort: -</span>
            <button type="button" disabled>Choose this action</button>
          </div>
        </article>
      )}
      <section className="panel learningPanel">
        <p className="eyebrow">Action learning data</p>
        <h2>Learning from reasons user did or didn't complete actions</h2>
        <p>
          The system collects `micro_action_response`, `action_completed` and `reject_reason` directly from voice check-in. If user
          says they can't do it or it's not relevant, LifeTwin will use this reason to adjust action generation next time to better fit {person.name}'s real life
        </p>
        <div className="reasonBox">
          <span>Latest response</span>
          <strong>{person.actionResponse}</strong>
          <span>Reason</span>
          <strong>{person.rejectReason}</strong>
        </div>
      </section>
    </section>
  );
}
