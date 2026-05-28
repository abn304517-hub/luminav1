// sessionEngine.ts

import AsyncStorage from "@react-native-async-storage/async-storage";

import {
  Question,
  selectNextQuestion,
  StudentModel,
  updateStudentModel,
} from "./adaptiveEngine";

// ----------------------------
// TYPES
// ----------------------------
export interface SessionState {
  studentId: string;
  model: StudentModel;
  usedQuestionIds: Set<number>;
  currentSubject: string;
  currentQuestion?: Question;

  totalAnswered: number;
  totalCorrect: number;
}

// ----------------------------
// STORAGE
// ----------------------------
const SESSION_KEY_PREFIX = "session_";

// ----------------------------
// INIT SESSION
// ----------------------------
export function initializeSession(
  studentId: string,
  subject: string,
  model?: StudentModel,
): SessionState {
  return {
    studentId,
    model: model || {
      topicStats: {},
      recentAnswers: [],
      confidenceHistory: [],
      timePerQuestionHistory: [],
      consistency: "medium",

      knowledgeProbability: {},
      forgettingCurve: {},
      learningVelocity: {},
      errorPattern: {},
      exposureCount: {},
    },
    usedQuestionIds: new Set<number>(),
    currentSubject: subject,
    currentQuestion: undefined,
    totalAnswered: 0,
    totalCorrect: 0,
  };
}

// ----------------------------
// SAVE SESSION
// ----------------------------
export async function saveSession(session: SessionState) {
  try {
    const serializable = {
      ...session,
      usedQuestionIds: Array.from(session.usedQuestionIds),
    };

    await AsyncStorage.setItem(
      SESSION_KEY_PREFIX + session.studentId,
      JSON.stringify(serializable),
    );
  } catch (err) {
    console.error("Error saving session:", err);
  }
}

// ----------------------------
// LOAD SESSION
// ----------------------------
export async function loadSession(
  studentId: string,
): Promise<SessionState | null> {
  try {
    const data = await AsyncStorage.getItem(
      SESSION_KEY_PREFIX + studentId,
    );
    if (!data) return null;

    const parsed = JSON.parse(data);

    return {
      ...parsed,
      usedQuestionIds: new Set(parsed.usedQuestionIds),
    };
  } catch (err) {
    console.error("Error loading session:", err);
    return null;
  }
}

// ----------------------------
// SMART WEIGHT BOOSTER
// ----------------------------
function applySessionIntelligence(
  question: Question,
  model: StudentModel,
): number {
  let weight = 0;

  const topic = question.topic;

  const kp = model.knowledgeProbability?.[topic] ?? 0.5;
  const velocity = model.learningVelocity?.[topic] ?? 0.5;
  const forgetting = model.forgettingCurve?.[topic] ?? 1;
  const error = model.errorPattern?.[topic];

  const confidenceHistory = model.confidenceHistory || [];
  const timeHistory = model.timePerQuestionHistory || [];

  const avgConfidence =
    confidenceHistory.length > 0
      ? confidenceHistory.reduce((a, b) => a + b, 0) /
        confidenceHistory.length
      : 1;

  const avgTime =
    timeHistory.length > 0
      ? timeHistory.reduce((a, b) => a + b, 0) /
        timeHistory.length
      : 15;

  // weak knowledge
  weight += (1 - kp) * 3;

  // slow learner
  weight += (1 - velocity) * 2;

  // forgetting
  weight += forgetting * 2;

  // error patterns
  if (error === "conceptual") weight += 3;
  if (error === "careless") weight += 1;

  // confidence + time adaptation
  if (avgConfidence < 1 && question.difficulty === "easy") weight += 2;
  if (avgTime < 10 && question.difficulty !== "easy") weight += 2;
  if (avgTime > 18 && question.difficulty === "easy") weight += 2;

  return weight;
}

// ----------------------------
// GET NEXT QUESTION (FULLY ADAPTIVE)
// ----------------------------
export function getNextSessionQuestion(
  session: SessionState,
  questionPool: Question[],
): Question | null {
  const baseQuestion = selectNextQuestion(
    questionPool,
    session.model,
    session.usedQuestionIds,
    session.currentSubject,
  );

  if (!baseQuestion) return null;

  const candidates = questionPool.filter(
    (q) =>
      q.subject === session.currentSubject &&
      !session.usedQuestionIds.has(q.id),
  );

  if (candidates.length === 0) {
    session.usedQuestionIds.add(baseQuestion.id);
    session.currentQuestion = baseQuestion;
    return baseQuestion;
  }

  // ----------------------------
  // APPLY SESSION INTELLIGENCE
  // ----------------------------
  const weighted = candidates.map((q) => {
    const baseWeight = q.weight || 1;
    const sessionBoost = applySessionIntelligence(q, session.model);

    return {
      question: q,
      weight: baseWeight + sessionBoost,
    };
  });

  // ----------------------------
  // 🔥 FULLY ADAPTIVE SELECTION (NO RANDOMNESS)
  // ----------------------------
  const best = weighted.reduce((max, curr) =>
    curr.weight > max.weight ? curr : max
  );

  session.usedQuestionIds.add(best.question.id);
  session.currentQuestion = best.question;

  return best.question;
}

// ----------------------------
// SUBMIT ANSWER
// ----------------------------
export async function submitAnswer(
  session: SessionState,
  isCorrect: boolean,
  confidenceLevel?: 0 | 1 | 2,
  timeTaken?: number,
): Promise<void> {
  if (!session.currentQuestion) return;

  session.totalAnswered += 1;
  if (isCorrect) session.totalCorrect += 1;

  session.model = updateStudentModel(
    session.model,
    session.currentQuestion,
    isCorrect,
    confidenceLevel,
    timeTaken,
  );

  session.currentQuestion = undefined;

  await saveSession(session);
}

// ----------------------------
// SESSION SUMMARY
// ----------------------------
export function getSessionSummary(session: SessionState) {
  const totalQuestions = session.totalAnswered;
  const correctAnswers = session.totalCorrect;

  const accuracy =
    totalQuestions > 0
      ? Math.round((correctAnswers / totalQuestions) * 100)
      : 0;

  return {
    studentId: session.studentId,
    totalQuestions,
    correctAnswers,
    accuracy,
    currentConsistency: session.model.consistency,

    weakTopic:
      session.model && session.model.topicStats
        ? Object.keys(session.model.topicStats).reduce(
            (weak, t) => {
              const stat = session.model.topicStats[t];
              const acc = stat.total
                ? (stat.correct / stat.total) * 100
                : 100;
              return acc < 50 ? t : weak;
            },
            null as string | null,
          )
        : null,
  };
}