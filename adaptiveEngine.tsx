import AsyncStorage from "@react-native-async-storage/async-storage";

// ─────────────────────────────────────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────────────────────────────────────
export type Difficulty = "easy" | "medium" | "hard";

export interface StudentModel {
  // ── Core topic stats ───────────────────────────────────────────────────────
  topicStats: Record<string, { correct: number; total: number }>;
  recentAnswers: boolean[];
  consistency: "low" | "medium" | "high";

  // ── Time & confidence history ───────────────────────────────────────────────
  confidenceHistory: number[];
  timePerQuestionHistory: number[];

  // ── Full 4-parameter Bayesian Knowledge Tracing ────────────────────────────
  // P(L)  = probability student currently knows the concept
  // P(T)  = probability of learning (transitioning unknown→known) per attempt
  // P(S)  = slip probability (knows concept but gets wrong)
  // P(G)  = guess probability (doesn't know but gets right)
  bktKnowledge: Record<string, number>;    // P(L_n)  per topic
  bktLearn: Record<string, number>;        // P(T)    per topic (adapts over sessions)
  bktSlip: Record<string, number>;         // P(S)    per topic
  bktGuess: Record<string, number>;        // P(G)    per topic

  // ── Adaptive half-life spaced repetition (SM-2 inspired) ───────────────────
  memoryHalfLife: Record<string, number>;  // half-life in seconds, doubles on recall
  lastSeenTimestamp: Record<string, number>;
  srRepCount: Record<string, number>;      // number of successful recalls (for half-life calc)

  // ── IRT ability estimation ─────────────────────────────────────────────────
  // theta = overall ability on [-3, 3] scale; starts at 0
  theta: number;

  // ── Learning velocity (momentum-weighted) ──────────────────────────────────
  learningVelocity: Record<string, number>;   // EMA of accuracy per topic
  learningAcceleration: Record<string, number>; // velocity delta — are they speeding up?

  // ── Error pattern ─────────────────────────────────────────────────────────
  errorPattern: Record<string, "conceptual" | "careless" | "none">;
  conceptMastery: Record<string, "weak" | "fluent" | "mastered">;

  // ── Confidence calibration ─────────────────────────────────────────────────
  // calibrationScore: positive = overconfident, negative = underconfident
  calibrationScore: number;
  confidenceAccuracyHistory: { confidence: number; correct: boolean }[];

  // ── Session fatigue detection ──────────────────────────────────────────────
  sessionResponseTimes: number[];   // last 15 response times in this session
  fatigueScore: number;             // 0 = fresh, 1 = very fatigued

  // ── Miscellaneous ─────────────────────────────────────────────────────────
  exposureCount: Record<string, number>;
  needsTransferTest: Record<string, boolean>;
  fastCorrectStreak: Record<string, number>;

  // ── Legacy compatibility (kept so existing reads don't break) ─────────────
  knowledgeProbability?: Record<string, number>;
  forgettingCurve?: Record<string, number>;
  rewardSignal?: Record<string, number>;
  difficultyMemory?: Record<string, number>;
  bayesianAlpha?: Record<string, number>;
  bayesianBeta?: Record<string, number>;
}

export interface Question {
  id: number;
  // ── JAMB identification ──────────────────────────────────────────────────
  year?: number;             // e.g. 1993 — which exam year this came from
  question_number?: number;  // original JAMB question number (1-50)
  // ── Classification ───────────────────────────────────────────────────────
  subject: string;
  topic: string;             // primary grouping (= subtopic from DB)
  subtopic: string;          // JAMB syllabus subtopic, e.g. "Genetics & Evolution"
  difficulty: Difficulty;
  // ── Content ──────────────────────────────────────────────────────────────
  question: string;
  options: Record<string, string>;
  correctAnswer: string | null;  // null = not yet set by teacher
  explanation?: string;
  images?: string[];             // image file paths if question has diagrams
  // ── Engine metadata ───────────────────────────────────────────────────────
  type?: "normal" | "transfer" | "inverse" | "multi-step";
  weight?: number;
  [key: string]: any;
}

// ─────────────────────────────────────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────────────────────────────────────

// BKT defaults per difficulty level
const BKT_DEFAULTS: Record<Difficulty, { pT: number; pS: number; pG: number }> = {
  easy:   { pT: 0.35, pS: 0.08, pG: 0.25 },
  medium: { pT: 0.20, pS: 0.12, pG: 0.20 },
  hard:   { pT: 0.10, pS: 0.15, pG: 0.15 },
};

// IRT difficulty mapping: b parameter on [-3,3] scale
const IRT_DIFFICULTY: Record<Difficulty, number> = {
  easy: -1.0,
  medium: 0.0,
  hard: 1.2,
};

// IRT discrimination: a parameter (how sharply it separates ability levels)
const IRT_DISCRIMINATION: Record<Difficulty, number> = {
  easy: 0.8,
  medium: 1.2,
  hard: 1.6,
};

// IRT guessing parameter: c (lower asymptote for multiple choice)
const IRT_GUESS_PARAM = 0.2; // 1/5 options

// Spaced repetition base half-lives (seconds)
const BASE_HALF_LIFE: Record<Difficulty, number> = {
  easy: 86400,     // 1 day
  medium: 172800,  // 2 days
  hard: 259200,    // 3 days
};

// ZPD target: we want to serve questions where predicted P(correct) ≈ 0.65
const ZPD_TARGET = 0.65;

// EMA alpha
const EMA_ALPHA = 0.3;

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────
function ema(previous: number, current: number, alpha = EMA_ALPHA): number {
  return previous === 0 ? current : alpha * current + (1 - alpha) * previous;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function average(arr: number[]): number {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

// ─────────────────────────────────────────────────────────────────────────────
// FULL BAYESIAN KNOWLEDGE TRACING (4-parameter)
// Based on: Corbett & Anderson (1994) BKT model
// ─────────────────────────────────────────────────────────────────────────────
function bktUpdate(
  pL: number,          // prior P(L) — probability student knows it
  pT: number,          // P(T) — probability of learning per step
  pS: number,          // P(S) — slip (knows but gets wrong)
  pG: number,          // P(G) — guess (doesn't know but gets right)
  isCorrect: boolean,
): number {
  // Step 1: Update belief given observation
  let pLGivenObs: number;
  if (isCorrect) {
    const numerator = pL * (1 - pS);
    const denominator = pL * (1 - pS) + (1 - pL) * pG;
    pLGivenObs = denominator > 0 ? numerator / denominator : pL;
  } else {
    const numerator = pL * pS;
    const denominator = pL * pS + (1 - pL) * (1 - pG);
    pLGivenObs = denominator > 0 ? numerator / denominator : pL;
  }

  // Step 2: Apply learning transition
  const pLNext = pLGivenObs + (1 - pLGivenObs) * pT;

  return clamp(pLNext, 0.001, 0.999);
}

// Adapt BKT parameters based on observed performance
// The more data we have, the more we trust empirical slip/guess rates
function adaptBKTParams(
  difficulty: Difficulty,
  exposures: number,
  recentSlips: number,
  recentGuesses: number,
): { pT: number; pS: number; pG: number } {
  const defaults = BKT_DEFAULTS[difficulty];

  if (exposures < 5) return defaults;

  const blendFactor = clamp((exposures - 5) / 20, 0, 0.7);
  const empiricalSlip = clamp(recentSlips / Math.max(exposures, 1), 0.01, 0.4);
  const empiricalGuess = clamp(recentGuesses / Math.max(exposures, 1), 0.01, 0.4);

  return {
    pT: defaults.pT,
    pS: (1 - blendFactor) * defaults.pS + blendFactor * empiricalSlip,
    pG: (1 - blendFactor) * defaults.pG + blendFactor * empiricalGuess,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// ITEM RESPONSE THEORY — 3PL model
// P(correct | theta, a, b, c) = c + (1-c) / (1 + exp(-a*(theta-b)))
// ─────────────────────────────────────────────────────────────────────────────
function irtProbCorrect(theta: number, difficulty: Difficulty): number {
  const a = IRT_DISCRIMINATION[difficulty];
  const b = IRT_DIFFICULTY[difficulty];
  const c = IRT_GUESS_PARAM;
  return c + (1 - c) / (1 + Math.exp(-a * (theta - b)));
}

// Update theta using simplified MLE step (gradient ascent)
function updateTheta(theta: number, difficulty: Difficulty, isCorrect: boolean): number {
  const p = irtProbCorrect(theta, difficulty);
  const a = IRT_DISCRIMINATION[difficulty];
  // Gradient of log-likelihood with respect to theta
  const gradient = isCorrect ? a * (1 - p) : -a * p;
  const learningRate = 0.15;
  return clamp(theta + learningRate * gradient, -3.5, 3.5);
}

// ─────────────────────────────────────────────────────────────────────────────
// ADAPTIVE HALF-LIFE SPACED REPETITION
// Based on Half-Life Regression (Settles & Meeder, 2016)
// ─────────────────────────────────────────────────────────────────────────────
function computeMemoryStrength(halfLife: number, secondsSinceSeen: number): number {
  // m(t) = 2^(-t/h)  →  1.0 when just seen, → 0 as time passes
  return Math.pow(2, -secondsSinceSeen / Math.max(halfLife, 1));
}

function updateHalfLife(
  currentHalfLife: number,
  isCorrect: boolean,
  difficulty: Difficulty,
  repCount: number,
): number {
  const base = BASE_HALF_LIFE[difficulty];
  if (isCorrect) {
    // Each successful recall extends the half-life (spaced repetition effect)
    // Multiplier grows with rep count: 2^(repCount/5)
    const multiplier = Math.pow(2, clamp(repCount / 5, 0, 3));
    return Math.min(currentHalfLife * multiplier, base * 16); // cap at 16x base
  } else {
    // Incorrect: reset toward base, with partial credit for existing reps
    return Math.max(currentHalfLife * 0.5, base * 0.25);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// FATIGUE DETECTION
// Detects if response times are trending upward (student getting tired)
// ─────────────────────────────────────────────────────────────────────────────
function computeFatigue(sessionTimes: number[]): number {
  if (sessionTimes.length < 6) return 0;

  const recent = sessionTimes.slice(-6);
  const early = recent.slice(0, 3);
  const late = recent.slice(3);

  const avgEarly = average(early);
  const avgLate = average(late);

  if (avgEarly <= 0) return 0;

  // Fatigue = how much slower are recent responses vs earlier ones?
  const slowdownRatio = (avgLate - avgEarly) / avgEarly;
  return clamp(slowdownRatio, 0, 1); // 0 = no fatigue, 1 = very fatigued
}

// ─────────────────────────────────────────────────────────────────────────────
// CONFIDENCE CALIBRATION
// Positive score = overconfident, negative = underconfident
// ─────────────────────────────────────────────────────────────────────────────
function computeCalibration(
  history: { confidence: number; correct: boolean }[],
): number {
  if (history.length < 5) return 0;

  const recent = history.slice(-20);
  const avgConfidence = average(recent.map((h) => h.confidence)) / 2; // normalize to [0,1]
  const avgAccuracy = recent.filter((h) => h.correct).length / recent.length;

  // calibration = confidence - accuracy
  // > 0 means they think they know more than they do
  return clamp(avgConfidence - avgAccuracy, -1, 1);
}

// ─────────────────────────────────────────────────────────────────────────────
// INITIALIZE STUDENT MODEL
// ─────────────────────────────────────────────────────────────────────────────
export function initializeStudentModel(): StudentModel {
  return {
    topicStats: {},
    recentAnswers: [],
    consistency: "medium",
    confidenceHistory: [],
    timePerQuestionHistory: [],

    bktKnowledge: {},
    bktLearn: {},
    bktSlip: {},
    bktGuess: {},

    memoryHalfLife: {},
    lastSeenTimestamp: {},
    srRepCount: {},

    theta: 0,

    learningVelocity: {},
    learningAcceleration: {},

    errorPattern: {},
    conceptMastery: {},

    calibrationScore: 0,
    confidenceAccuracyHistory: [],

    sessionResponseTimes: [],
    fatigueScore: 0,

    exposureCount: {},
    needsTransferTest: {},
    fastCorrectStreak: {},

    // Legacy fields
    knowledgeProbability: {},
    forgettingCurve: {},
    rewardSignal: {},
    difficultyMemory: {},
    bayesianAlpha: {},
    bayesianBeta: {},
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// STORAGE
// ─────────────────────────────────────────────────────────────────────────────
const STORAGE_KEY_PREFIX = "studentModel_v3_"; // v3 = added year/subtopic support

export async function saveStudentModel(studentId: string, model: StudentModel) {
  try {
    await AsyncStorage.setItem(STORAGE_KEY_PREFIX + studentId, JSON.stringify(model));
  } catch (err) {
    console.error("Error saving student model:", err);
  }
}

export async function loadStudentModel(studentId: string): Promise<StudentModel> {
  try {
    // Try v2 first
    const data = await AsyncStorage.getItem(STORAGE_KEY_PREFIX + studentId);
    if (data) {
      const parsed = JSON.parse(data);
      // Merge with defaults to handle missing fields from older saves
      return { ...initializeStudentModel(), ...parsed };
    }
    // Try legacy v1
    const legacy = await AsyncStorage.getItem("studentModel_" + studentId);
    if (legacy) {
      const parsed = JSON.parse(legacy);
      const fresh = initializeStudentModel();
      // Migrate legacy fields
      return {
        ...fresh,
        topicStats: parsed.topicStats || {},
        recentAnswers: parsed.recentAnswers || [],
        theta: 0,
      };
    }
  } catch (err) {
    console.error("Error loading student model:", err);
  }
  return initializeStudentModel();
}

// ─────────────────────────────────────────────────────────────────────────────
// UPDATE STUDENT MODEL (called after every answer)
// ─────────────────────────────────────────────────────────────────────────────
export function updateStudentModel(
  model: StudentModel,
  question: Question,
  isCorrect: boolean,
  confidenceLevel?: 0 | 1 | 2,
  timeTaken?: number,
): StudentModel {
  const m = { ...model };
  const topic = question.topic;
  const now = Date.now();

  // ── 1. Basic topic stats ────────────────────────────────────────────────────
  if (!m.topicStats[topic]) m.topicStats[topic] = { correct: 0, total: 0 };
  m.topicStats[topic].total++;
  if (isCorrect) m.topicStats[topic].correct++;

  // ── 2. Recent answer window (last 5) ───────────────────────────────────────
  m.recentAnswers = [...m.recentAnswers, isCorrect].slice(-5);
  const correctInWindow = m.recentAnswers.filter(Boolean).length;
  m.consistency =
    correctInWindow >= 4 ? "high" : correctInWindow >= 2 ? "medium" : "low";

  // ── 3. Time & confidence history ───────────────────────────────────────────
  m.timePerQuestionHistory = m.timePerQuestionHistory || [];
  m.confidenceHistory = m.confidenceHistory || [];

  const prevAvgTime = m.timePerQuestionHistory.slice(-1)[0] ?? 15;
  const stableTime = timeTaken != null ? ema(prevAvgTime, timeTaken) : prevAvgTime;
  m.timePerQuestionHistory = [...m.timePerQuestionHistory, stableTime].slice(-15);

  if (confidenceLevel != null) {
    m.confidenceHistory = [...m.confidenceHistory, confidenceLevel].slice(-15);
    m.confidenceAccuracyHistory = [
      ...m.confidenceAccuracyHistory,
      { confidence: confidenceLevel, correct: isCorrect },
    ].slice(-30);
  }

  // ── 4. Session fatigue ─────────────────────────────────────────────────────
  if (timeTaken != null) {
    m.sessionResponseTimes = [...(m.sessionResponseTimes || []), timeTaken].slice(-15);
    m.fatigueScore = computeFatigue(m.sessionResponseTimes);
  }

  // ── 5. Exposure count ──────────────────────────────────────────────────────
  m.exposureCount = m.exposureCount || {};
  m.exposureCount[topic] = (m.exposureCount[topic] || 0) + 1;
  const exposures = m.exposureCount[topic];

  // ── 6. Full BKT update ─────────────────────────────────────────────────────
  m.bktKnowledge = m.bktKnowledge || {};
  m.bktLearn = m.bktLearn || {};
  m.bktSlip = m.bktSlip || {};
  m.bktGuess = m.bktGuess || {};

  const pL0 = m.bktKnowledge[topic] ?? 0.3;
  const defaults = BKT_DEFAULTS[question.difficulty];

  // Estimate slip/guess from empirical data
  const stat = m.topicStats[topic];
  const overallAccuracy = stat.total > 0 ? stat.correct / stat.total : 0.5;
  // Rough empirical slip/guess estimation
  const empSlip = clamp(1 - overallAccuracy, 0.01, 0.4);
  const empGuess = clamp(overallAccuracy * 0.3, 0.01, 0.35);

  const params = adaptBKTParams(
    question.difficulty,
    exposures,
    Math.round(empSlip * exposures),
    Math.round(empGuess * exposures),
  );

  m.bktLearn[topic] = params.pT;
  m.bktSlip[topic] = params.pS;
  m.bktGuess[topic] = params.pG;

  const pLNew = bktUpdate(pL0, params.pT, params.pS, params.pG, isCorrect);
  m.bktKnowledge[topic] = pLNew;

  // Sync legacy field for backward compatibility
  m.knowledgeProbability = m.knowledgeProbability || {};
  m.knowledgeProbability[topic] = pLNew;

  // ── 7. IRT theta update ────────────────────────────────────────────────────
  m.theta = updateTheta(m.theta ?? 0, question.difficulty, isCorrect);

  // ── 8. Adaptive half-life spaced repetition ────────────────────────────────
  m.memoryHalfLife = m.memoryHalfLife || {};
  m.lastSeenTimestamp = m.lastSeenTimestamp || {};
  m.srRepCount = m.srRepCount || {};

  const prevHalfLife = m.memoryHalfLife[topic] ?? BASE_HALF_LIFE[question.difficulty];
  const repCount = m.srRepCount[topic] ?? 0;

  m.memoryHalfLife[topic] = updateHalfLife(prevHalfLife, isCorrect, question.difficulty, repCount);
  m.lastSeenTimestamp[topic] = now;
  m.srRepCount[topic] = isCorrect ? repCount + 1 : Math.max(0, repCount - 1);

  // Sync legacy forgetting curve
  m.forgettingCurve = m.forgettingCurve || {};
  const secondsSinceSeen = 1; // just answered, so memory is fresh
  m.forgettingCurve[topic] = computeMemoryStrength(m.memoryHalfLife[topic], secondsSinceSeen);

  // ── 9. Learning velocity (momentum-weighted) ───────────────────────────────
  m.learningVelocity = m.learningVelocity || {};
  m.learningAcceleration = m.learningAcceleration || {};

  const prevVelocity = m.learningVelocity[topic] ?? 0.5;
  const newVelocity = ema(prevVelocity, isCorrect ? 1 : 0);
  m.learningVelocity[topic] = newVelocity;
  m.learningAcceleration[topic] = newVelocity - prevVelocity; // positive = improving

  // ── 10. Error pattern classification ──────────────────────────────────────
  m.errorPattern = m.errorPattern || {};
  const avgTime = average(m.timePerQuestionHistory);
  const avgConf = average(m.confidenceHistory);

  if (!isCorrect) {
    if (avgConf > 1.5 && avgTime < 12) {
      m.errorPattern[topic] = "careless";   // confident + fast + wrong
    } else {
      m.errorPattern[topic] = "conceptual"; // slow + unsure + wrong
    }
  } else if (m.errorPattern[topic] !== "conceptual") {
    m.errorPattern[topic] = "none";
  }

  // ── 11. Concept mastery (BKT-driven, not just accuracy) ───────────────────
  m.conceptMastery = m.conceptMastery || {};
  const bktScore = m.bktKnowledge[topic];
  if (bktScore > 0.85) {
    m.conceptMastery[topic] = "mastered";
  } else if (bktScore > 0.65) {
    m.conceptMastery[topic] = "fluent";
  } else {
    m.conceptMastery[topic] = "weak";
  }

  // ── 12. Transfer test flag ─────────────────────────────────────────────────
  m.fastCorrectStreak = m.fastCorrectStreak || {};
  m.needsTransferTest = m.needsTransferTest || {};

  if (isCorrect && avgTime < 10 && avgConf >= 1.5) {
    m.fastCorrectStreak[topic] = (m.fastCorrectStreak[topic] || 0) + 1;
  } else {
    m.fastCorrectStreak[topic] = 0;
  }

  if ((m.fastCorrectStreak[topic] || 0) >= 3 && m.consistency === "high") {
    m.needsTransferTest[topic] = true;
  }

  // ── 13. Confidence calibration ─────────────────────────────────────────────
  m.calibrationScore = computeCalibration(m.confidenceAccuracyHistory);

  // ── 14. Reward signal (legacy compat) ─────────────────────────────────────
  m.rewardSignal = m.rewardSignal || {};
  m.rewardSignal[topic] = ema(m.rewardSignal[topic] ?? 0, isCorrect ? 1 : -1);

  return m;
}

// ─────────────────────────────────────────────────────────────────────────────
// SELECT NEXT QUESTION
// Uses ZPD + BKT + memory strength + IRT to pick the optimal next question
// ─────────────────────────────────────────────────────────────────────────────
export function selectNextQuestion(
  pool: Question[],
  model: StudentModel,
  usedQuestionIds: Set<number>,
  subject: string,
  urgencyMap?: Record<string, number>,
): Question | null {
  const now = Date.now();
  const candidates = pool.filter(
    (q) => q.subject === subject && !usedQuestionIds.has(q.id),
  );

  if (candidates.length === 0) return null;

  // If student is fatigued, prioritize easier/fluent topics to maintain confidence
  const fatigue = model.fatigueScore ?? 0;

  const weightedCandidates = candidates.map((q) => {
    let weight = 1;

    // ── A. BKT Knowledge weight ──────────────────────────────────────────────
    const pL = model.bktKnowledge?.[q.topic] ?? 0.3;
    // We want to focus on topics where P(L) is low-to-medium (not mastered, not hopeless)
    // Sweet spot: pL around 0.4–0.7 → maximum learning potential
    const bktLearningPotential = pL < 0.4
      ? 3.5       // needs urgent attention
      : pL < 0.7
      ? 2.5       // active learning zone
      : 0.5;      // mastered — de-prioritize
    weight += bktLearningPotential;

    // ── B. ZPD — IRT predicted probability of getting this question right ────
    const theta = model.theta ?? 0;
    const pCorrect = irtProbCorrect(theta, q.difficulty);
    // Distance from ZPD target (0.65): questions at 0.65 are ideal
    // Questions too easy (pCorrect > 0.85) or too hard (pCorrect < 0.35) are penalized
    const zdpDistance = Math.abs(pCorrect - ZPD_TARGET);
    weight += (1 - zdpDistance) * 3; // maximum +3 for perfect ZPD match

    // ── C. Spaced repetition — due for review? ────────────────────────────────
    const lastSeen = model.lastSeenTimestamp?.[q.topic] ?? 0;
    const secondsSinceSeen = lastSeen > 0 ? (now - lastSeen) / 1000 : 999999;
    const halfLife = model.memoryHalfLife?.[q.topic] ?? BASE_HALF_LIFE[q.difficulty];
    const memStrength = computeMemoryStrength(halfLife, secondsSinceSeen);
    // Low memory strength = overdue for review → high weight
    weight += (1 - memStrength) * 4;

    // ── D. Learning velocity — struggling topics need more attention ──────────
    const velocity = model.learningVelocity?.[q.topic] ?? 0.5;
    weight += (1 - velocity) * 2;

    // ── E. Acceleration — if improving rapidly, slight boost ─────────────────
    const accel = model.learningAcceleration?.[q.topic] ?? 0;
    if (accel < -0.05) weight += 1.5; // declining performance → priority
    if (accel > 0.1) weight -= 0.5;   // improving fast → can back off slightly

    // ── F. Analytics urgency bridge ──────────────────────────────────────────
    if (urgencyMap?.[q.topic] != null) {
      weight += urgencyMap[q.topic] * 5; // max +5 for urgency=1
    }

    // ── G. Error pattern boost ───────────────────────────────────────────────
    const errPattern = model.errorPattern?.[q.topic];
    if (errPattern === "conceptual") weight += 2.5;
    if (errPattern === "careless") weight += 0.8;

    // ── H. Fatigue adjustment ─────────────────────────────────────────────────
    if (fatigue > 0.5) {
      // When fatigued: prefer easier questions to avoid demoralizing the student
      if (q.difficulty === "easy") weight += 2;
      if (q.difficulty === "hard") weight -= 1.5;
    }

    // ── I. Transfer test flag ─────────────────────────────────────────────────
    if (model.needsTransferTest?.[q.topic] && q.type === "transfer") {
      weight += 3;
    }

    // ── J. Anti-bias: penalize topics already well-practiced this session ─────
    const exposure = model.exposureCount?.[q.topic] ?? 0;
    if (exposure > 10) weight -= 1; // prevent over-drilling one topic

    // ── K. Question's own weight ──────────────────────────────────────────────
    weight += q.weight ?? 1;

    return { question: q, weight: Math.max(weight, 0.01) };
  });

  // Weighted probabilistic selection (not purely deterministic, to avoid staleness)
  return weightedPick(
    weightedCandidates.map((c) => c.question),
    weightedCandidates.map((c) => c.weight),
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// WEIGHTED PROBABILISTIC PICK
// ─────────────────────────────────────────────────────────────────────────────
function weightedPick<T>(items: T[], weights: number[]): T | null {
  const total = weights.reduce((a, b) => a + b, 0);
  if (total === 0) return null;

  let r = Math.random() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[0];
}

// ─────────────────────────────────────────────────────────────────────────────
// EXAM READINESS SCORE
// Returns 0–100 overall readiness, factoring BKT, theta, memory strength
// ─────────────────────────────────────────────────────────────────────────────
export function computeExamReadiness(model: StudentModel, subject: string): number {
  const now = Date.now();
  const topics = Object.keys(model.bktKnowledge ?? {});

  if (topics.length === 0) return 0;

  let totalWeight = 0;
  let weightedScore = 0;

  topics.forEach((topic) => {
    const pL = model.bktKnowledge?.[topic] ?? 0;
    const lastSeen = model.lastSeenTimestamp?.[topic] ?? 0;
    const halfLife = model.memoryHalfLife?.[topic] ?? BASE_HALF_LIFE.medium;
    const secondsSinceSeen = lastSeen > 0 ? (now - lastSeen) / 1000 : 86400;
    const memStr = computeMemoryStrength(halfLife, secondsSinceSeen);

    // Effective readiness = BKT knowledge × memory retention
    const effective = pL * memStr;

    // Weight by exposure (more-practiced topics count more)
    const exposure = model.exposureCount?.[topic] ?? 1;
    totalWeight += exposure;
    weightedScore += effective * exposure;
  });

  // IRT contribution: theta normalized from [-3.5, 3.5] to [0, 1]
  const thetaNorm = clamp((model.theta + 3.5) / 7, 0, 1);

  const bktReadiness = totalWeight > 0 ? weightedScore / totalWeight : 0;

  // Final score: 60% BKT × memory, 40% IRT ability
  const rawScore = bktReadiness * 0.6 + thetaNorm * 0.4;

  return Math.round(rawScore * 100);
}

// ─────────────────────────────────────────────────────────────────────────────
// TOPIC DIAGNOSTICS (for Performance Dashboard)
// ─────────────────────────────────────────────────────────────────────────────
export interface TopicDiagnostic {
  topic: string;
  bktKnowledge: number;       // 0–1
  memoryStrength: number;     // 0–1
  mastery: "weak" | "fluent" | "mastered";
  errorType: string;
  overdueForReview: boolean;
  dueInSeconds: number;       // when the next review is scheduled
  learningVelocity: number;
  isAccelerating: boolean;
}

export function getTopicDiagnostics(model: StudentModel): TopicDiagnostic[] {
  const now = Date.now();
  return Object.keys(model.topicStats ?? {}).map((topic) => {
    const pL = model.bktKnowledge?.[topic] ?? 0;
    const lastSeen = model.lastSeenTimestamp?.[topic] ?? 0;
    const halfLife = model.memoryHalfLife?.[topic] ?? BASE_HALF_LIFE.medium;
    const secondsSinceSeen = lastSeen > 0 ? (now - lastSeen) / 1000 : 86400;
    const memStr = computeMemoryStrength(halfLife, secondsSinceSeen);
    const dueInSeconds = halfLife - secondsSinceSeen;

    return {
      topic,
      bktKnowledge: Math.round(pL * 100) / 100,
      memoryStrength: Math.round(memStr * 100) / 100,
      mastery: model.conceptMastery?.[topic] ?? "weak",
      errorType: model.errorPattern?.[topic] ?? "none",
      overdueForReview: memStr < 0.5,
      dueInSeconds: Math.round(dueInSeconds),
      learningVelocity: Math.round((model.learningVelocity?.[topic] ?? 0) * 100) / 100,
      isAccelerating: (model.learningAcceleration?.[topic] ?? 0) > 0.02,
    };
  });
}