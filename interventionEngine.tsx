// interventionEngine.tsx — Enhanced with 5-tier severity, fatigue awareness, calibration
import { Question } from "./adaptiveEngine";
import { SessionState } from "./sessionEngine";

// ─────────────────────────────────────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────────────────────────────────────
export interface Intervention {
  topic: string;
  message: string;
  triggeredAtQuestionId: number;
  severity: 1 | 2 | 3 | 4 | 5;  // 1=info, 2=tip, 3=warning, 4=alert, 5=critical
  type: "struggle" | "fatigue" | "calibration" | "mastery" | "speed";
  actionHint: string;            // short suggested action for the UI
}

// ─────────────────────────────────────────────────────────────────────────────
// CONFIG
// ─────────────────────────────────────────────────────────────────────────────
const RECENT_WINDOW = 8;
const DECAY_FACTOR = 0.55;
const FAST_THRESHOLD_MS = 9;    // seconds — below this = rushing
const SLOW_THRESHOLD_MS = 22;   // seconds — above this = struggling
const CONFIDENCE_HIGH = 1.6;    // on 0–2 scale
const CONFIDENCE_LOW = 0.5;
const MISTAKE_THRESHOLD = 2;
const FATIGUE_THRESHOLD = 0.55;
const CALIBRATION_OVER = 0.3;   // overconfidence threshold
const CALIBRATION_UNDER = -0.3; // underconfidence threshold

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────
function average(arr: number[]): number {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN INTERVENTION TRACKER
// ─────────────────────────────────────────────────────────────────────────────
export function trackTopicStruggle(
  session: SessionState,
  question: Question,
  isCorrect: boolean,
  threshold: number = MISTAKE_THRESHOLD,
): Intervention | null {
  if (!session.model) return null;

  // ── Init trackers ──────────────────────────────────────────────────────────
  if (!(session as any).topicMistakes) {
    (session as any).topicMistakes = {} as Record<string, number>;
  }
  if (!(session as any).recentPerformance) {
    (session as any).recentPerformance = [] as {
      topic: string; correct: boolean; time: number; confidence: number;
    }[];
  }

  const topicMistakes = (session as any).topicMistakes as Record<string, number>;
  const recentPerformance = (session as any).recentPerformance as {
    topic: string; correct: boolean; time: number; confidence: number;
  }[];

  // ── A. Check for FATIGUE first (session-wide signal) ─────────────────────
  const fatigue = session.model.fatigueScore ?? 0;
  if (fatigue >= FATIGUE_THRESHOLD) {
    // Only trigger fatigue message once per session (use a flag)
    if (!(session as any).fatigueFired) {
      (session as any).fatigueFired = true;
      return {
        topic: question.topic,
        triggeredAtQuestionId: question.id,
        severity: 3,
        type: "fatigue",
        message:
          "Your response times are slowing down — you may be getting tired. " +
          "Take a 5-minute break, stretch, and come back fresh. " +
          "Studying tired encodes weaker memories.",
        actionHint: "Take a short break",
      };
    }
  } else {
    // Reset flag if fatigue drops
    (session as any).fatigueFired = false;
  }

  // ── B. Check CALIBRATION (confidence vs accuracy mismatch) ─────────────
  const calibration = session.model.calibrationScore ?? 0;
  if (!(session as any).calibrationFired && Math.abs(calibration) > CALIBRATION_OVER) {
    (session as any).calibrationFired = true;
    if (calibration > CALIBRATION_OVER) {
      return {
        topic: question.topic,
        triggeredAtQuestionId: question.id,
        severity: 2,
        type: "calibration",
        message:
          "Your confidence levels are higher than your accuracy suggests. " +
          "This is called overconfidence and can lead to careless mistakes. " +
          "Slow down, re-read each option before choosing.",
        actionHint: "Double-check before answering",
      };
    } else if (calibration < CALIBRATION_UNDER) {
      return {
        topic: question.topic,
        triggeredAtQuestionId: question.id,
        severity: 1,
        type: "calibration",
        message:
          "You're underestimating yourself — your accuracy is actually better than your confidence. " +
          "Trust your preparation. Low confidence can slow you down in timed exams.",
        actionHint: "Trust your knowledge",
      };
    }
  }

  // ── C. Record current question ─────────────────────────────────────────────
  const lastConf = session.model.confidenceHistory?.slice(-1)[0] ?? 1;
  const lastTime = session.model.timePerQuestionHistory?.slice(-1)[0] ?? 15;

  recentPerformance.push({ topic: question.topic, correct: isCorrect, time: lastTime, confidence: lastConf });
  if (recentPerformance.length > RECENT_WINDOW) recentPerformance.shift();

  // ── D. Update mistake counter ──────────────────────────────────────────────
  if (isCorrect) {
    topicMistakes[question.topic] = (topicMistakes[question.topic] || 0) * DECAY_FACTOR;

    // ── E. Mastery celebration (first time reaching mastered) ──────────────
    const mastery = session.model.conceptMastery?.[question.topic];
    const prevMastery = (session as any).prevMastery?.[question.topic];
    if (mastery === "mastered" && prevMastery !== "mastered") {
      if (!(session as any).prevMastery) (session as any).prevMastery = {};
      (session as any).prevMastery[question.topic] = "mastered";
      return {
        topic: question.topic,
        triggeredAtQuestionId: question.id,
        severity: 1,
        type: "mastery",
        message:
          `You've reached MASTERY level in "${question.topic}"! ` +
          "The system will now space out reviews to lock this in long-term memory. " +
          "Move on to weaker topics while confidence is high.",
        actionHint: "Well done! — Focus on weaker topics",
      };
    }
    return null;
  }

  topicMistakes[question.topic] = (topicMistakes[question.topic] || 0) + 1;

  // ── F. Trigger struggle intervention ──────────────────────────────────────
  if (topicMistakes[question.topic] < threshold) return null;

  topicMistakes[question.topic] *= DECAY_FACTOR; // decay after trigger

  const topicRecent = recentPerformance.filter((r) => r.topic === question.topic);
  const avgConf = average(topicRecent.map((r) => r.confidence ?? 1));
  const avgTime = average(topicRecent.map((r) => r.time ?? 15));
  const mastery = session.model.conceptMastery?.[question.topic] ?? "weak";
  const bktScore = session.model.bktKnowledge?.[question.topic] ?? 0;
  const errorType = session.model.errorPattern?.[question.topic] ?? "none";
  const mistakeCount = topicMistakes[question.topic];

  // Determine severity (1–5)
  let severity: 1 | 2 | 3 | 4 | 5;
  if (bktScore < 0.2) severity = 5;         // very low knowledge
  else if (bktScore < 0.35) severity = 4;   // low knowledge
  else if (bktScore < 0.5) severity = 3;    // moderate struggle
  else if (bktScore < 0.65) severity = 2;   // mild struggle
  else severity = 1;                          // near-fluent, minor error

  // Build a specific, actionable message
  let message = "";
  let actionHint = "";
  let type: Intervention["type"] = "struggle";

  if (errorType === "careless" && avgConf > CONFIDENCE_HIGH) {
    // High confidence + fast + wrong = careless
    type = "speed";
    severity = Math.min(severity + 1, 5) as any;
    message =
      `You're answering "${question.topic}" too quickly. ` +
      `You clearly know the material (BKT: ${Math.round(bktScore * 100)}%) ` +
      `but speed is causing errors. In JAMB you have ~90 seconds per question — use it. ` +
      `Read every option before choosing.`;
    actionHint = "Slow down — read all options";

  } else if (errorType === "careless" && avgConf <= CONFIDENCE_HIGH) {
    type = "struggle";
    message =
      `You're making careless errors in "${question.topic}". ` +
      `Your instincts are partially right but something is catching you off guard. ` +
      `Identify the distractor patterns: JAMB often uses "near-miss" options that seem right but are slightly off.`;
    actionHint = "Watch for distractor traps";

  } else if (avgTime > SLOW_THRESHOLD_MS && mastery === "weak") {
    type = "struggle";
    severity = Math.max(severity, 3) as any;
    message =
      `You're spending too much time on "${question.topic}" and still getting it wrong. ` +
      `This signals a conceptual gap — not just exam anxiety. ` +
      `You need to go back to the basics. Review the core definition, then do 5 simpler questions before harder ones.`;
    actionHint = "Review basics — build from scratch";

  } else if (avgTime < FAST_THRESHOLD_MS && mastery !== "mastered") {
    type = "speed";
    message =
      `You're rushing "${question.topic}" but it's not yet mastered (BKT: ${Math.round(bktScore * 100)}%). ` +
      `Taking time to think costs you accuracy. Slow down by 5–8 seconds per question on this topic.`;
    actionHint = "Add 5 more seconds per question";

  } else if (mastery === "fluent" && bktScore > 0.65) {
    type = "struggle";
    message =
      `You're fluent in "${question.topic}" but making unexpected errors. ` +
      `This may be a recall failure under pressure. ` +
      `Try to verbalize the concept before picking an answer — "self-explanation" strengthens memory.`;
    actionHint = "Self-explain before answering";

  } else if (avgConf < CONFIDENCE_LOW) {
    type = "struggle";
    message =
      `You seem unsure about "${question.topic}". ` +
      `Low confidence + errors is a clear sign this topic needs structured revision. ` +
      `Break it into subtopics, master each one, then attempt full questions.`;
    actionHint = "Structured subtopic revision needed";

  } else {
    type = "struggle";
    message =
      `You're struggling with "${question.topic}" (${Math.round(bktScore * 100)}% mastery). ` +
      `The adaptive engine will keep serving related questions. ` +
      `After this session, revisit your textbook or class notes on this topic specifically.`;
    actionHint = "Review topic after this session";
  }

  return {
    topic: question.topic,
    message,
    triggeredAtQuestionId: question.id,
    severity: clamp(severity, 1, 5) as 1 | 2 | 3 | 4 | 5,
    type,
    actionHint,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// SIMPLE GETTER (for backward compat)
// ─────────────────────────────────────────────────────────────────────────────
export function getInterventionMessage(intervention: Intervention | null): string | null {
  if (!intervention) return null;
  return intervention.message;
}