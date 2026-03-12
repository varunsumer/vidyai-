import { useState, useRef, useCallback, useEffect } from "react";

// ─── storage helpers ──────────────────────────────────────────────────────────
async function loadData() {
  try {
    const raw = localStorage.getItem("vidyai_data");
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}
async function saveData(data) {
  try { localStorage.setItem("vidyai_data", JSON.stringify(data)); } catch {}
}
function freshData() {
  return { concepts: {}, sessions: [], totalQuestions: 0, totalCorrect: 0, streak: 0, lastDate: null, srsCards: {}, examDate: null, drillDoneDate: null };
}


// ─── spaced repetition helpers ───────────────────────────────────────────────
const SRS_INTERVALS = [1, 3, 7, 14, 30]; // days
function todayStr() { return new Date().toDateString(); }
function addDays(n) { return new Date(Date.now() + n * 86400000).toDateString(); }
function isDue(card) { return !card.nextReview || new Date(card.nextReview) <= new Date(); }

function scheduleCard(card, correct) {
  if (correct) {
    const next = Math.min((card.intervalIdx || 0) + 1, SRS_INTERVALS.length - 1);
    return { ...card, intervalIdx: next, streak: (card.streak || 0) + 1, nextReview: addDays(SRS_INTERVALS[next]), lastSeen: todayStr() };
  } else {
    return { ...card, intervalIdx: 0, streak: 0, nextReview: addDays(SRS_INTERVALS[0]), lastSeen: todayStr() };
  }
}

function cardFromQuestion(q, subject, difficulty) {
  return { id: `${subject}_${q.id}_${Date.now()}`, question: q.question, options: q.options, correct: q.correct, concept: q.concept, subject, difficulty, explanation: q.explanation, intervalIdx: 0, streak: 0, nextReview: addDays(1), lastSeen: todayStr() };
}


// ─── JEE paper pattern database ──────────────────────────────────────────────
const JEE_PATTERNS = {
  // PHYSICS
  "Mechanics - Kinematics":           { appearances: 30, avgQs: 2.1, marks: 8,  priority: "high",   trend: "stable",  types: ["Numerical","Conceptual"] },
  "Mechanics - Laws of Motion":       { appearances: 29, avgQs: 2.3, marks: 9,  priority: "high",   trend: "stable",  types: ["Application","Numerical"] },
  "Mechanics - Work Energy Power":    { appearances: 28, avgQs: 1.8, marks: 7,  priority: "high",   trend: "rising",  types: ["Numerical","Conceptual"] },
  "Mechanics - Rotational Motion":    { appearances: 28, avgQs: 2.0, marks: 8,  priority: "high",   trend: "rising",  types: ["Numerical","Derivation"] },
  "Mechanics - Gravitation":          { appearances: 25, avgQs: 1.5, marks: 6,  priority: "medium", trend: "stable",  types: ["Conceptual","Numerical"] },
  "Thermodynamics":                   { appearances: 29, avgQs: 2.4, marks: 9,  priority: "high",   trend: "rising",  types: ["Numerical","Graph-based"] },
  "Waves and Oscillations":           { appearances: 27, avgQs: 1.9, marks: 7,  priority: "high",   trend: "stable",  types: ["Numerical","Conceptual"] },
  "Electrostatics":                   { appearances: 30, avgQs: 2.8, marks: 11, priority: "high",   trend: "rising",  types: ["Numerical","Conceptual"] },
  "Current Electricity":              { appearances: 30, avgQs: 2.5, marks: 10, priority: "high",   trend: "stable",  types: ["Circuit","Numerical"] },
  "Magnetism":                        { appearances: 29, avgQs: 2.2, marks: 9,  priority: "high",   trend: "stable",  types: ["Numerical","Conceptual"] },
  "Electromagnetic Induction":        { appearances: 27, avgQs: 1.8, marks: 7,  priority: "high",   trend: "rising",  types: ["Numerical","Application"] },
  "Optics":                           { appearances: 28, avgQs: 2.1, marks: 8,  priority: "high",   trend: "stable",  types: ["Ray diagram","Numerical"] },
  "Modern Physics":                   { appearances: 30, avgQs: 2.6, marks: 10, priority: "high",   trend: "rising",  types: ["Numerical","Conceptual"] },
  "Semiconductors":                   { appearances: 22, avgQs: 1.2, marks: 5,  priority: "medium", trend: "stable",  types: ["Conceptual","Circuit"] },
  "Fluid Mechanics":                  { appearances: 20, avgQs: 1.3, marks: 5,  priority: "medium", trend: "stable",  types: ["Numerical","Application"] },
  // CHEMISTRY
  "Atomic Structure":                 { appearances: 27, avgQs: 1.8, marks: 7,  priority: "high",   trend: "stable",  types: ["Conceptual","Numerical"] },
  "Chemical Bonding":                 { appearances: 28, avgQs: 2.0, marks: 8,  priority: "high",   trend: "stable",  types: ["Conceptual","Structure"] },
  "Equilibrium":                      { appearances: 27, avgQs: 1.9, marks: 7,  priority: "high",   trend: "rising",  types: ["Numerical","Conceptual"] },
  "Thermochemistry":                  { appearances: 25, avgQs: 1.6, marks: 6,  priority: "medium", trend: "stable",  types: ["Numerical","Conceptual"] },
  "Electrochemistry":                 { appearances: 28, avgQs: 2.1, marks: 8,  priority: "high",   trend: "rising",  types: ["Numerical","Nernst Eq"] },
  "Chemical Kinetics":                { appearances: 26, avgQs: 1.7, marks: 7,  priority: "high",   trend: "stable",  types: ["Numerical","Graph-based"] },
  "Coordination Chemistry":           { appearances: 26, avgQs: 1.8, marks: 7,  priority: "high",   trend: "rising",  types: ["Naming","CFSE","Isomerism"] },
  "p-Block Elements":                 { appearances: 27, avgQs: 2.2, marks: 9,  priority: "high",   trend: "stable",  types: ["Factual","Reaction"] },
  "d and f Block Elements":           { appearances: 22, avgQs: 1.4, marks: 5,  priority: "medium", trend: "stable",  types: ["Factual","Conceptual"] },
  "Organic - General Principles":     { appearances: 24, avgQs: 1.5, marks: 6,  priority: "medium", trend: "stable",  types: ["Mechanism","Conceptual"] },
  "Hydrocarbons":                     { appearances: 23, avgQs: 1.6, marks: 6,  priority: "medium", trend: "stable",  types: ["Reaction","Mechanism"] },
  "Alcohols Phenols Ethers":          { appearances: 24, avgQs: 1.7, marks: 7,  priority: "high",   trend: "rising",  types: ["Reaction","Mechanism"] },
  "Carbonyl Compounds":               { appearances: 26, avgQs: 2.0, marks: 8,  priority: "high",   trend: "rising",  types: ["Reaction","Mechanism","Named reactions"] },
  "Amines":                           { appearances: 22, avgQs: 1.4, marks: 5,  priority: "medium", trend: "stable",  types: ["Reaction","Basicity"] },
  "Biomolecules and Polymers":        { appearances: 20, avgQs: 1.2, marks: 5,  priority: "medium", trend: "stable",  types: ["Factual","Conceptual"] },
  "Solid State":                      { appearances: 24, avgQs: 1.6, marks: 6,  priority: "medium", trend: "stable",  types: ["Numerical","Conceptual"] },
  "Solutions":                        { appearances: 25, avgQs: 1.7, marks: 7,  priority: "high",   trend: "stable",  types: ["Numerical","Colligative"] },
  "Surface Chemistry":                { appearances: 18, avgQs: 1.1, marks: 4,  priority: "low",    trend: "stable",  types: ["Factual"] },
  // MATHEMATICS
  "Complex Numbers":                  { appearances: 27, avgQs: 1.8, marks: 7,  priority: "high",   trend: "stable",  types: ["Algebraic","Geometric"] },
  "Quadratic Equations":              { appearances: 26, avgQs: 1.6, marks: 6,  priority: "high",   trend: "stable",  types: ["Algebraic","Conceptual"] },
  "Sequences and Series":             { appearances: 26, avgQs: 1.7, marks: 7,  priority: "high",   trend: "stable",  types: ["AP/GP","Summation"] },
  "Matrices and Determinants":        { appearances: 27, avgQs: 2.0, marks: 8,  priority: "high",   trend: "rising",  types: ["Computation","Properties"] },
  "Permutations and Combinations":    { appearances: 24, avgQs: 1.5, marks: 6,  priority: "medium", trend: "stable",  types: ["Counting","Application"] },
  "Probability":                      { appearances: 26, avgQs: 1.8, marks: 7,  priority: "high",   trend: "rising",  types: ["Conditional","Bayes","Distribution"] },
  "Trigonometry":                     { appearances: 27, avgQs: 2.1, marks: 8,  priority: "high",   trend: "stable",  types: ["Identities","Equations","Inverse"] },
  "Coordinate Geometry - Straight Lines": { appearances: 25, avgQs: 1.6, marks: 6, priority: "medium", trend: "stable", types: ["Equation","Distance","Angle"] },
  "Coordinate Geometry - Circles":    { appearances: 26, avgQs: 1.8, marks: 7,  priority: "high",   trend: "stable",  types: ["Equation","Tangent","Chord"] },
  "Coordinate Geometry - Conics":     { appearances: 27, avgQs: 2.2, marks: 9,  priority: "high",   trend: "rising",  types: ["Parabola","Ellipse","Hyperbola"] },
  "Limits and Continuity":            { appearances: 25, avgQs: 1.7, marks: 7,  priority: "high",   trend: "stable",  types: ["Evaluation","L'Hopital"] },
  "Differentiation":                  { appearances: 27, avgQs: 2.0, marks: 8,  priority: "high",   trend: "stable",  types: ["Application","Chain rule"] },
  "Application of Derivatives":       { appearances: 27, avgQs: 2.1, marks: 8,  priority: "high",   trend: "rising",  types: ["Maxima/Minima","Tangent/Normal"] },
  "Integration":                      { appearances: 29, avgQs: 2.5, marks: 10, priority: "high",   trend: "rising",  types: ["Definite","Indefinite","By parts"] },
  "Differential Equations":           { appearances: 24, avgQs: 1.6, marks: 6,  priority: "medium", trend: "stable",  types: ["Formation","Solution"] },
  "Vectors":                          { appearances: 26, avgQs: 1.8, marks: 7,  priority: "high",   trend: "stable",  types: ["Operations","3D","Dot/Cross product"] },
  "3D Geometry":                      { appearances: 26, avgQs: 1.9, marks: 7,  priority: "high",   trend: "rising",  types: ["Line","Plane","Angle/Distance"] },
  "Mathematical Reasoning":           { appearances: 18, avgQs: 1.0, marks: 4,  priority: "low",    trend: "stable",  types: ["Logic","Statements"] },
  "Statistics":                       { appearances: 20, avgQs: 1.2, marks: 5,  priority: "low",    trend: "stable",  types: ["Mean","Variance","SD"] },
};

const TOTAL_PAPERS = 30; // last 30 JEE Main papers

async function detectChapterPattern(text, subject) {
  const chapterList = Object.keys(JEE_PATTERNS).join(", ");
  const sys = `You are a JEE curriculum expert. Given a snippet of study material, identify which JEE chapter it belongs to.

Choose ONLY from this exact list: ${chapterList}

Respond with ONLY a JSON object, no markdown:
{"chapter": "exact chapter name from list", "confidence": "high|medium|low", "topics": ["specific topic 1", "specific topic 2", "specific topic 3"]}

If you cannot identify the chapter, return: {"chapter": null, "confidence": "low", "topics": []}`;

  const preview = text.slice(0, 800);
  const res = await fetch("/api/claude", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 150,
      system: sys,
      messages: [{ role: "user", content: `Subject: ${subject}\n\nMaterial preview:\n${preview}` }]
    })
  });
  const data = await res.json();
  if (data.error) return null;
  const raw = data.content.map(b => b.text || "").join("").trim().replace(/```json|```/g, "").trim();
  const parsed = JSON.parse(raw);
  if (!parsed.chapter || !JEE_PATTERNS[parsed.chapter]) return null;
  return { ...JEE_PATTERNS[parsed.chapter], chapter: parsed.chapter, topics: parsed.topics, confidence: parsed.confidence };
}

// ─── file helpers ─────────────────────────────────────────────────────────────
function fileToBase64(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result.split(",")[1]);
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}
function fileToText(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsText(file);
  });
}

// ─── API ──────────────────────────────────────────────────────────────────────
async function generateQuestions({ contentType, content, subject, count, difficulty }) {
  const sys = `You are an expert JEE question setter with 20 years of experience creating JEE Main and Advanced MCQs.

Generate exactly ${count} JEE-style MCQ questions from the provided material.

Rules:
- Questions must come directly from the content
- Each question has exactly 4 options (A, B, C, D), one correct
- Include a concise explanation for the correct answer
- Difficulty: ${difficulty} | Subject: ${subject}
- Tag each question with a specific concept name (granular, e.g. "Newton's Third Law", "Electrochemistry - Nernst Equation", "Integration by Parts") NOT just the subject name

Respond ONLY with a raw JSON array, no markdown, no backticks:
[{"id":1,"concept":"specific concept","question":"...","options":{"A":"...","B":"...","C":"...","D":"..."},"correct":"A","explanation":"..."}]`;

  const messages = contentType === "pdf"
    ? [{ role: "user", content: [
        { type: "document", source: { type: "base64", media_type: "application/pdf", data: content } },
        { type: "text", text: "Generate JEE MCQ questions from this document." }
      ]}]
    : [{ role: "user", content: `Study material:\n\n${content}\n\nGenerate JEE MCQs.` }];

  const res = await fetch("/api/claude", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: "claude-sonnet-4-20250514", max_tokens: 4000, system: sys, messages })
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
  const text = data.content.map(b => b.text || "").join("").trim().replace(/```json|```/g, "").trim();
  return JSON.parse(text);
}

// ─── explain differently API ─────────────────────────────────────────────────
async function explainDifferently({ question, concept, correctOption, explanation, subject, attempt }) {
  const approaches = [
    "Use a real-world analogy or everyday example a student would recognise.",
    "Break it down step-by-step as if explaining to someone hearing this for the first time. Use numbered steps.",
    "Explain the underlying principle first, then show why it applies to this question. Use plain language, no jargon.",
    "Draw a comparison — what does this concept have in common with something simpler? What makes it different?"
  ];
  const approach = approaches[(attempt - 1) % approaches.length];

  const sys = `You are an expert JEE tutor known for making hard concepts click instantly. A student got a question wrong and still doesn't understand the explanation. Your job is to make it finally make sense.

${approach}

Keep your response under 120 words. Be direct. No fluff. End with one sentence that summarises the key insight to remember.`;

  const res = await fetch("/api/claude", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 300,
      system: sys,
      messages: [{ role: "user", content: `Subject: ${subject}\nConcept: ${concept}\nQuestion: ${question}\nCorrect answer: ${correctOption}\nOriginal explanation: ${explanation}\n\nExplain this differently.` }]
    })
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
  return data.content.map(b => b.text || "").join("").trim();
}


// ─── daily drill API ─────────────────────────────────────────────────────────
async function generateDrillQuestions({ focusConcepts, daysUntilExam }) {
  const urgency = daysUntilExam <= 30 ? "EXAM IS VERY CLOSE — focus only on high-weightage, high-difficulty concepts"
    : daysUntilExam <= 90 ? "Exam is approaching — balance concept building with exam-style practice"
    : "Plenty of time — focus on deep conceptual understanding";

  const conceptList = focusConcepts.map((c, i) =>
    `${i+1}. ${c.concept} (${c.subject}) — student accuracy: ${c.acc}%`
  ).join("\n");

  const sys = `You are Vidyai's daily drill engine. Generate exactly 5 JEE-style MCQ questions for a personalised daily drill.

Student's weak concepts to drill:
${conceptList}

Context: ${urgency}. Days until exam: ${daysUntilExam}.

Rules:
- Distribute questions across the concepts listed (don't put all 5 on one concept)
- Each question has exactly 4 options (A, B, C, D), one correct
- Include a concise explanation
- Tag each with the specific concept name
- Difficulty: match to exam proximity (closer = harder, more JEE Advanced style)
- Make questions that genuinely test understanding, not recall

Respond ONLY with a raw JSON array, no markdown, no backticks:
[{"id":1,"concept":"concept name","subject":"Physics|Chemistry|Mathematics","question":"...","options":{"A":"...","B":"...","C":"...","D":"..."},"correct":"A","explanation":"..."}]`;

  const res = await fetch("/api/claude", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 3000,
      system: sys,
      messages: [{ role: "user", content: "Generate today's personalised drill." }]
    })
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
  const text = data.content.map(b => b.text || "").join("").trim().replace(/```json|```/g, "").trim();
  return JSON.parse(text);
}

// pick best drill concepts: weakness × JEE priority × exam urgency
function pickDrillConcepts(concepts, examDate, limit = 4) {
  const days = examDate ? Math.max(1, Math.ceil((new Date(examDate) - Date.now()) / 86400000)) : 180;
  const urgencyBoost = days <= 30 ? 2.0 : days <= 90 ? 1.4 : 1.0;

  return concepts
    .filter(c => c.total >= 1)
    .map(c => {
      const weakness = (100 - c.acc) / 100;           // 0–1, higher = weaker
      const chapterKey = Object.keys(JEE_PATTERNS).find(k =>
        c.concept.toLowerCase().includes(k.toLowerCase().split(" ")[0]) ||
        k.toLowerCase().includes(c.concept.toLowerCase().split(" ")[0])
      );
      const jeeWeight = chapterKey ? (JEE_PATTERNS[chapterKey].appearances / 30) : 0.7;
      const priorityMult = chapterKey && JEE_PATTERNS[chapterKey].priority === "high" ? urgencyBoost : 1.0;
      const score = weakness * jeeWeight * priorityMult;
      return { ...c, drillScore: score };
    })
    .sort((a, b) => b.drillScore - a.drillScore)
    .slice(0, limit);
}


// ─── topic explainer API ──────────────────────────────────────────────────────
async function explainTopic({ contentType, content, subject }) {
  const sys = `You are Vidyai's expert JEE tutor. A student has just uploaded their study notes. 
Your job is to give them the clearest, most helpful summary of what they've uploaded.

Structure your response as follows — use these exact section markers:
[GIST] One sentence: what this topic is fundamentally about.
[KEY_CONCEPTS] Exactly 3-5 bullet points. Each bullet: concept name — one-line explanation. No fluff.
[JEE_ANGLE] 2-3 sentences on how JEE tests this topic: what types of questions appear, what traps students fall into, what they must absolutely know.
[MEMORY_HOOK] One vivid analogy, mnemonic, or mental model that makes this topic stick.

Keep total response under 280 words. Be sharp, specific, and exam-focused. No generic advice.`;

  const userMsg = contentType === "pdf"
    ? [{ type: "document", source: { type: "base64", media_type: "application/pdf", data: content } }, { type: "text", text: `Subject: ${subject}. Explain this material.` }]
    : [{ type: "text", text: `Subject: ${subject}

Notes:
${content.slice(0, 3000)}

Explain this material.` }];

  const res = await fetch("/api/claude", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 600,
      system: sys,
      messages: [{ role: "user", content: userMsg }]
    })
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
  const raw = data.content.map(b => b.text || "").join("").trim();

  // parse sections
  const extract = (tag) => {
    const m = raw.match(new RegExp(`\[${tag}\]([\s\S]*?)(?=\[|$)`));
    return m ? m[1].trim() : "";
  };
  return {
    gist: extract("GIST"),
    keyConcepts: extract("KEY_CONCEPTS").split("\n").map(l => l.replace(/^[-•*]\s*/, "").trim()).filter(Boolean),
    jeeAngle: extract("JEE_ANGLE"),
    memoryHook: extract("MEMORY_HOOK"),
  };
}

// ─── constants ────────────────────────────────────────────────────────────────
const C = {
  bg: "#080c18",
  surface: "rgba(255,255,255,0.03)",
  surfaceHover: "rgba(255,255,255,0.055)",
  border: "rgba(255,255,255,0.07)",
  orange: "#ff6b00",
  orangeLight: "#ff9040",
  text: "#e8eaf0",
  textMid: "#8892aa",
  textDim: "#3d4560",
  green: "#22c55e",
  greenDim: "rgba(34,197,94,0.1)",
  red: "#ef4444",
  redDim: "rgba(239,68,68,0.1)",
  gold: "#f59e0b",
};
const font = "'Sora', system-ui, sans-serif";
const serif = "'DM Serif Display', Georgia, serif";

function accColor(acc) {
  if (acc >= 70) return C.green;
  if (acc >= 40) return C.gold;
  return C.red;
}

// ─── sub-components ───────────────────────────────────────────────────────────
function Tag({ children, color }) {
  const col = color || C.orange;
  return (
    <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", color: col, background: col + "18", border: `1px solid ${col}30`, borderRadius: 6, padding: "2px 8px" }}>
      {children}
    </span>
  );
}

function StatBox({ num, label, color, sub }) {
  return (
    <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 14, padding: "18px 14px", textAlign: "center", flex: 1 }}>
      <div style={{ fontFamily: serif, fontSize: 32, fontWeight: 700, color: color || C.text, lineHeight: 1 }}>{num}</div>
      {sub && <div style={{ fontSize: 11, color: C.orange, fontWeight: 600, marginTop: 3 }}>{sub}</div>}
      <div style={{ fontSize: 10, color: C.textDim, marginTop: 5, textTransform: "uppercase", letterSpacing: "0.07em" }}>{label}</div>
    </div>
  );
}

function ConceptBar({ c }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: C.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.concept}</div>
        <div style={{ fontSize: 10, color: C.textDim }}>{c.subject} · {c.total} attempts</div>
      </div>
      <div style={{ width: 64, height: 4, background: C.border, borderRadius: 2, overflow: "hidden", flexShrink: 0 }}>
        <div style={{ width: `${c.acc}%`, height: "100%", background: accColor(c.acc), borderRadius: 2 }} />
      </div>
      <div style={{ fontSize: 12, fontWeight: 700, color: accColor(c.acc), minWidth: 32, textAlign: "right" }}>{c.acc}%</div>
    </div>
  );
}

function ConceptChip({ c }) {
  const col = accColor(c.acc);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6, background: col + "12", border: `1px solid ${col}30`, borderRadius: 8, padding: "5px 10px", fontSize: 12 }}>
      <span style={{ color: C.textMid, maxWidth: 150, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.concept}</span>
      <span style={{ fontWeight: 700, color: col, flexShrink: 0 }}>{c.acc}%</span>
    </div>
  );
}

// ─── app ──────────────────────────────────────────────────────────────────────
export default function App() {
  const [screen, setScreen] = useState("home");
  const [appData, setAppData] = useState(null);
  const [loaded, setLoaded] = useState(false);

  const [file, setFile] = useState(null);
  const [pastedText, setPastedText] = useState("");
  const [dragging, setDragging] = useState(false);
  const [subject, setSubject] = useState("Physics");
  const [count, setCount] = useState("8");
  const [difficulty, setDifficulty] = useState("JEE Main level");

  const [questions, setQuestions] = useState([]);
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState({});
  const [revealed, setRevealed] = useState({});
  const [loadingMsg, setLoadingMsg] = useState("");
  const [error, setError] = useState("");
  const [resultsSaved, setResultsSaved] = useState(false);
  const [reexplain, setReexplain] = useState({}); // { [qId]: { loading, text, attempt } }
  const [reviewCards, setReviewCards] = useState([]); // cards for current review session
  const [reviewIdx, setReviewIdx] = useState(0);
  const [reviewAnswers, setReviewAnswers] = useState({}); // { idx: letter }
  const [reviewRevealed, setReviewRevealed] = useState({});
  const [reviewReexplain, setReviewReexplain] = useState({});
  const [chapterPattern, setChapterPattern] = useState(null); // { chapter, appearances, avgQs, marks, priority, trend, types, topics, confidence }
  const [patternLoading, setPatternLoading] = useState(false);
  const [patternDebounce, setPatternDebounce] = useState(null);
  const [topicExplain, setTopicExplain] = useState(null); // { gist, keyConcepts, jeeAngle, memoryHook }
  const [topicExplainLoading, setTopicExplainLoading] = useState(false);
  const [drillQuestions, setDrillQuestions] = useState([]);
  const [drillCurrent, setDrillCurrent] = useState(0);
  const [drillAnswers, setDrillAnswers] = useState({});
  const [drillRevealed, setDrillRevealed] = useState({});
  const [drillReexplain, setDrillReexplain] = useState({});
  const [drillLoading, setDrillLoading] = useState(false);
  const [showExamSetup, setShowExamSetup] = useState(false);
  const [examDateInput, setExamDateInput] = useState("");
  const fileRef = useRef();

  useEffect(() => {
    loadData().then(d => { setAppData(d || freshData()); setLoaded(true); });
  }, []);

  const persist = useCallback(async (d) => { setAppData(d); await saveData(d); }, []);

  const generate = async () => {
    setError(""); setScreen("loading"); setLoadingMsg("Reading material…");
    setChapterPattern(null); setTopicExplain(null);
    try {
      let ct, content;
      if (file) {
        if (file.type === "application/pdf") { setLoadingMsg("Processing PDF…"); ct = "pdf"; content = await fileToBase64(file); }
        else { ct = "text"; content = await fileToText(file); }
      } else { ct = "text"; content = pastedText; }
      setLoadingMsg("AI crafting JEE questions…");
      const qs = await generateQuestions({ contentType: ct, content, subject, count: parseInt(count), difficulty });
      if (!Array.isArray(qs) || !qs.length) throw new Error("No questions generated. Try more content.");
      setQuestions(qs); setAnswers({}); setRevealed({}); setCurrent(0); setResultsSaved(false); setReexplain({});
      setScreen("quiz");
    } catch (e) {
      setError(e.message || "Something went wrong."); setScreen("upload");
    }
  };

  const selectAnswer = (qId, letter) => {
    if (answers[qId]) return;
    setAnswers(a => ({ ...a, [qId]: letter }));
    setRevealed(r => ({ ...r, [qId]: true }));
  };

  const saveSession = useCallback(async () => {
    if (!appData || resultsSaved || questions.length === 0) return;
    setResultsSaved(true);
    const newConcepts = { ...appData.concepts };
    let correct = 0;
    questions.forEach(q => {
      const ok = answers[q.id] === q.correct;
      if (ok) correct++;
      const key = `${subject}::${q.concept}`;
      if (!newConcepts[key]) newConcepts[key] = { concept: q.concept, subject, correct: 0, wrong: 0 };
      if (ok) newConcepts[key].correct++; else newConcepts[key].wrong++;
    });
    const today = new Date().toDateString();
    const yesterday = new Date(Date.now() - 86400000).toDateString();
    const streak = appData.lastDate === yesterday ? appData.streak + 1 : appData.lastDate === today ? appData.streak : 1;
    // update SRS cards
    const newSrs = { ...(appData.srsCards || {}) };
    questions.forEach(q => {
      const ok = answers[q.id] === q.correct;
      const cardKey = `${subject}::${q.concept}::${q.question.slice(0,40)}`;
      if (!ok) {
        // wrong answer → add/reset card
        newSrs[cardKey] = cardFromQuestion(q, subject, difficulty);
      } else if (newSrs[cardKey]) {
        // was a known weak card, got it right from upload session → small progress
        newSrs[cardKey] = scheduleCard(newSrs[cardKey], true);
      }
    });

    await persist({
      ...appData,
      concepts: newConcepts,
      srsCards: newSrs,
      sessions: [{ date: today, subject, difficulty, total: questions.length, correct, score: Math.round(correct/questions.length*100), concepts: [...new Set(questions.map(q => q.concept))] }, ...appData.sessions].slice(0, 20),
      totalQuestions: appData.totalQuestions + questions.length,
      totalCorrect: appData.totalCorrect + correct,
      streak, lastDate: today,
    });
  }, [appData, questions, answers, subject, difficulty, persist, resultsSaved]);

  const goResults = useCallback(() => { setScreen("results"); }, []);

  const startReview = useCallback(() => {
    if (!appData) return;
    const due = Object.values(appData.srsCards || {}).filter(isDue);
    if (!due.length) return;
    setReviewCards(due.slice(0, 10)); // max 10 per session
    setReviewIdx(0);
    setReviewAnswers({});
    setReviewRevealed({});
    setReviewReexplain({});
    setScreen("review");
  }, [appData]);

  const finishReview = useCallback(async () => {
    if (!appData) return;
    const newSrs = { ...(appData.srsCards || {}) };
    let correct = 0;
    reviewCards.forEach((card, idx) => {
      const ok = reviewAnswers[idx] === card.correct;
      if (ok) correct++;
      // find the key for this card
      const key = Object.keys(newSrs).find(k => newSrs[k].question === card.question);
      if (key) newSrs[key] = scheduleCard(newSrs[key], ok);
    });
    await persist({ ...appData, srsCards: newSrs });
    setScreen("reviewResults");
  }, [appData, reviewCards, reviewAnswers, persist]);

  const startDrill = useCallback(async () => {
    if (!appData) return;
    if (!appData.examDate) { setShowExamSetup(true); return; }
    const concepts = Object.values(appData.concepts).map(v => ({
      ...v, total: v.correct + v.wrong, acc: Math.round(v.correct / (v.correct + v.wrong) * 100)
    }));
    if (concepts.length < 2) { setError("Complete at least 2 practice sessions first so Vidyai knows your weak spots."); setScreen("upload"); return; }
    const daysUntil = Math.max(1, Math.ceil((new Date(appData.examDate) - Date.now()) / 86400000));
    const focusConcepts = pickDrillConcepts(concepts, appData.examDate, 4);
    setDrillLoading(true);
    setScreen("drillLoading");
    try {
      const qs = await generateDrillQuestions({ focusConcepts, daysUntilExam: daysUntil });
      setDrillQuestions(qs); setDrillCurrent(0); setDrillAnswers({}); setDrillRevealed({}); setDrillReexplain({});
      setScreen("drill");
    } catch (e) {
      setError("Couldn't generate drill. Try again."); setScreen("home");
    } finally { setDrillLoading(false); }
  }, [appData]);

  const finishDrill = useCallback(async () => {
    if (!appData) return;
    const newConcepts = { ...appData.concepts };
    const newSrs = { ...(appData.srsCards || {}) };
    let correct = 0;
    drillQuestions.forEach(q => {
      const ok = drillAnswers[q.id] === q.correct;
      if (ok) correct++;
      const key = `${q.subject}::${q.concept}`;
      if (!newConcepts[key]) newConcepts[key] = { concept: q.concept, subject: q.subject, correct: 0, wrong: 0 };
      if (ok) newConcepts[key].correct++; else {
        newConcepts[key].wrong++;
        newSrs[key + "_drill"] = cardFromQuestion(q, q.subject, "JEE Main level");
      }
    });
    const today = todayStr();
    const yesterday = new Date(Date.now() - 86400000).toDateString();
    const streak = appData.lastDate === yesterday ? appData.streak + 1 : appData.lastDate === today ? appData.streak : 1;
    await persist({ ...appData, concepts: newConcepts, srsCards: newSrs, drillDoneDate: today, streak, lastDate: today,
      totalQuestions: appData.totalQuestions + drillQuestions.length,
      totalCorrect: appData.totalCorrect + correct });
    setScreen("drillResults");
  }, [appData, drillQuestions, drillAnswers, persist]);

  useEffect(() => { if (screen === "results") saveSession(); }, [screen]);

  const score = questions.filter(q => answers[q.id] === q.correct).length;
  const accuracy = appData && appData.totalQuestions > 0 ? Math.round(appData.totalCorrect / appData.totalQuestions * 100) : 0;
  const allConcepts = appData
    ? Object.values(appData.concepts).map(v => ({ ...v, total: v.correct + v.wrong, acc: Math.round(v.correct / (v.correct + v.wrong) * 100) })).filter(c => c.total >= 1).sort((a, b) => a.acc - b.acc)
    : [];
  const dueCards = appData ? Object.values(appData.srsCards || {}).filter(isDue) : [];
  const daysUntilExam = appData && appData.examDate ? Math.max(0, Math.ceil((new Date(appData.examDate) - Date.now()) / 86400000)) : null;
  const drillDoneToday = appData && appData.drillDoneDate === todayStr();
  const drillConcepts = appData ? pickDrillConcepts(Object.values(appData.concepts).map(v => ({ ...v, total: v.correct + v.wrong, acc: Math.round(v.correct / (v.correct + v.wrong) * 100) })), appData.examDate, 3) : [];
  const topWeak = allConcepts.filter(c => c.acc < 70).slice(0, 6);
  const topStrong = [...allConcepts].sort((a, b) => b.acc - a.acc).filter(c => c.acc >= 70).slice(0, 6);

  if (!loaded) return (
    <div style={{ background: C.bg, minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ width: 40, height: 40, border: `3px solid ${C.orange}25`, borderTop: `3px solid ${C.orange}`, borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
      <style>{"@keyframes spin{to{transform:rotate(360deg)}}"}</style>
    </div>
  );

  return (
    <div style={{ minHeight: "100vh", background: C.bg, backgroundImage: `radial-gradient(ellipse at 15% 10%, ${C.orange}08 0%, transparent 55%), radial-gradient(ellipse at 85% 85%, rgba(80,120,255,0.06) 0%, transparent 55%)`, fontFamily: font, color: C.text }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Sora:wght@400;500;600;700;800&family=DM+Serif+Display&display=swap');
        @keyframes spin{to{transform:rotate(360deg)}}
        @keyframes fadeUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:0.45}}
        *{box-sizing:border-box;margin:0;padding:0}
        textarea::placeholder{color:${C.textDim}}
        textarea:focus{outline:none;border-color:${C.orange}55!important}
        select:focus{outline:none}
        select option{background:#131829}
        .fade{animation:fadeUp 0.3s ease forwards}
        .bhover:hover{opacity:0.82;transform:translateY(-1px)}
        .opt:hover:not(:disabled){border-color:${C.orange}55!important;background:${C.orange}0a!important}
        ::-webkit-scrollbar{width:4px}
        ::-webkit-scrollbar-thumb{background:${C.textDim};border-radius:2px}
      `}</style>

      {/* ── EXAM SETUP MODAL ── */}
      {showExamSetup && (
        <div style={{ position:"fixed", inset:0, background:"rgba(0,0,0,0.75)", zIndex:100, display:"flex", alignItems:"center", justifyContent:"center", padding:20 }}>
          <div style={{ background:"#0e1220", border:`1.5px solid ${C.border}`, borderRadius:20, padding:"32px 28px", maxWidth:400, width:"100%" }}>
            <div style={{ fontFamily:serif, fontSize:24, fontWeight:700, color:"#fff", marginBottom:8 }}>When is your JEE exam?</div>
            <div style={{ fontSize:14, color:C.textMid, marginBottom:24, lineHeight:1.6 }}>Vidyai uses your exam date to prioritise daily drills — closer to exam means more focus on high-weightage weak concepts.</div>
            <input
              type="date"
              value={examDateInput}
              onChange={e => setExamDateInput(e.target.value)}
              min={new Date().toISOString().split("T")[0]}
              style={{ width:"100%", background:"#131829", border:`1.5px solid ${C.border}`, borderRadius:10, padding:"12px 14px", color:C.text, fontSize:14, fontFamily:font, marginBottom:16, colorScheme:"dark" }}
            />
            <div style={{ display:"flex", gap:10 }}>
              <button onClick={() => setShowExamSetup(false)} style={{ flex:1, background:C.surface, border:`1px solid ${C.border}`, color:C.textMid, borderRadius:10, padding:"12px", fontSize:14, fontWeight:600, cursor:"pointer", fontFamily:font }}>Cancel</button>
              <button
                disabled={!examDateInput}
                onClick={async () => {
                  await persist({ ...appData, examDate: examDateInput });
                  setShowExamSetup(false);
                  setTimeout(() => startDrill(), 100);
                }}
                style={{ flex:2, background:examDateInput ? `linear-gradient(135deg,${C.orange},${C.orangeLight})` : C.surface, color:examDateInput ? "#fff" : C.textDim, border:"none", borderRadius:10, padding:"12px", fontSize:14, fontWeight:700, cursor:examDateInput ? "pointer" : "not-allowed", fontFamily:font }}
              >
                Set Date & Start Drill →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── NAV ── */}
      <nav style={{ padding: "15px 24px", borderBottom: `1px solid ${C.border}`, display: "flex", alignItems: "center", justifyContent: "space-between", background: "rgba(8,12,24,0.85)", backdropFilter: "blur(12px)", position: "sticky", top: 0, zIndex: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }} onClick={() => setScreen("home")}>
          <div style={{ width: 32, height: 32, background: `linear-gradient(135deg,${C.orange},${C.orangeLight})`, borderRadius: 9, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: serif, fontSize: 17, fontWeight: 800, color: "#fff" }}>V</div>
          <span style={{ fontFamily: serif, fontSize: 18, fontWeight: 700, color: "#fff" }}>Vidyai</span>
          <Tag color={C.textDim}>JEE</Tag>
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          {[["home","Dashboard"],["upload","Practice"],["review_nav","Review"],["drill_nav","Daily Drill"]].map(([s, label]) => (
            <button key={s} onClick={() => s === "review_nav" ? startReview() : s === "drill_nav" ? startDrill() : setScreen(s)} style={{ background: (screen === s || (s === "review_nav" && screen === "review")) ? `${C.orange}18` : "transparent", border: `1px solid ${(screen === s || (s === "review_nav" && screen === "review")) ? C.orange+"40" : "transparent"}`, color: (screen === s || (s === "review_nav" && screen === "review")) ? C.orangeLight : C.textMid, borderRadius: 8, padding: "6px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: font, transition: "all 0.15s", position: "relative" }}>
              {label}
              {s === "review_nav" && dueCards.length > 0 && <span style={{ position:"absolute", top:-4, right:-4, background:C.red, color:"#fff", fontSize:9, fontWeight:800, borderRadius:"50%", width:16, height:16, display:"flex", alignItems:"center", justifyContent:"center" }}>{dueCards.length > 9 ? "9+" : dueCards.length}</span>}
              {s === "drill_nav" && !drillDoneToday && appData && appData.totalQuestions > 0 && <span style={{ position:"absolute", top:-4, right:-4, background:C.green, color:"#fff", fontSize:9, fontWeight:800, borderRadius:"50%", width:16, height:16, display:"flex", alignItems:"center", justifyContent:"center" }}>!</span>}
            </button>
          ))}
        </div>
      </nav>

      <div style={{ maxWidth: 760, margin: "0 auto", padding: "32px 20px 64px" }}>

        {/* ══ HOME ══ */}
        {screen === "home" && (
          <div className="fade">
            <div style={{ marginBottom: 32 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                {appData.streak > 0 && <span style={{ fontSize: 12, fontWeight: 700, color: C.gold, background: `${C.gold}15`, border: `1px solid ${C.gold}30`, borderRadius: 8, padding: "3px 10px" }}>🔥 {appData.streak} day streak</span>}
                <Tag>Beta</Tag>
              </div>
              <h1 style={{ fontFamily: serif, fontSize: 34, fontWeight: 700, color: "#fff", letterSpacing: "-0.5px", lineHeight: 1.25, marginBottom: 8 }}>
                {appData.totalQuestions === 0 ? "Turn your notes into\nJEE practice." : "Your JEE Dashboard"}
              </h1>
              <p style={{ fontSize: 14, color: C.textMid, lineHeight: 1.7 }}>
                {appData.totalQuestions === 0
                  ? "Upload any chapter notes. AI generates JEE-style questions and tracks your concept-level weaknesses over time."
                  : `${appData.totalQuestions} questions answered · ${Object.keys(appData.concepts).length} concepts tracked · ${appData.sessions.length} sessions completed`}
              </p>
            </div>

            {/* daily drill widget */}
            {appData.totalQuestions > 0 && (
              <div
                onClick={drillDoneToday ? undefined : startDrill}
                style={{ background: drillDoneToday ? "rgba(34,197,94,0.06)" : `linear-gradient(135deg, rgba(255,107,0,0.12), rgba(255,144,64,0.06))`, border: `1.5px solid ${drillDoneToday ? C.green+"40" : C.orange+"40"}`, borderRadius: 16, padding: "18px 20px", marginBottom: 16, cursor: drillDoneToday ? "default" : "pointer", transition: "all 0.2s" }}
              >
                <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between" }}>
                  <div style={{ display:"flex", alignItems:"center", gap:14 }}>
                    <div style={{ fontSize:30 }}>{drillDoneToday ? "✅" : "⚡"}</div>
                    <div>
                      <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:2 }}>
                        <div style={{ fontSize:15, fontWeight:700, color:"#fff" }}>{drillDoneToday ? "Today's drill done!" : "Daily Drill ready"}</div>
                        {daysUntilExam !== null && <span style={{ fontSize:10, fontWeight:700, color: daysUntilExam <= 30 ? C.red : daysUntilExam <= 90 ? C.gold : C.green, background: (daysUntilExam <= 30 ? C.red : daysUntilExam <= 90 ? C.gold : C.green) + "18", border:`1px solid ${(daysUntilExam <= 30 ? C.red : daysUntilExam <= 90 ? C.gold : C.green)}30`, borderRadius:5, padding:"2px 7px" }}>{daysUntilExam}d to exam</span>}
                      </div>
                      <div style={{ fontSize:12, color:C.textMid, marginBottom: drillConcepts.length ? 8 : 0 }}>
                        {drillDoneToday ? "Come back tomorrow for your next drill." : "5 questions · ~10 mins · personalised to your weak spots"}
                      </div>
                      {!drillDoneToday && drillConcepts.length > 0 && (
                        <div style={{ display:"flex", gap:5, flexWrap:"wrap" }}>
                          {drillConcepts.map((c,i) => (
                            <span key={i} style={{ fontSize:10, fontWeight:600, color:C.orangeLight, background:`${C.orange}12`, border:`1px solid ${C.orange}25`, borderRadius:5, padding:"2px 7px" }}>{c.concept}</span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  {!drillDoneToday && <div style={{ fontSize:13, fontWeight:700, color:C.orangeLight, whiteSpace:"nowrap", marginLeft:12 }}>Start →</div>}
                </div>
              </div>
            )}

            {/* due today widget */}
            {dueCards.length > 0 && (
              <div onClick={startReview} style={{ background: `linear-gradient(135deg, rgba(239,68,68,0.12), rgba(239,68,68,0.06))`, border: `1.5px solid rgba(239,68,68,0.3)`, borderRadius: 16, padding: "18px 20px", marginBottom: 20, cursor: "pointer", transition: "all 0.2s", display:"flex", alignItems:"center", justifyContent:"space-between" }}>
                <div style={{ display:"flex", alignItems:"center", gap:14 }}>
                  <div style={{ fontSize:32 }}>🔁</div>
                  <div>
                    <div style={{ fontSize:15, fontWeight:700, color:"#fff", marginBottom:2 }}>{dueCards.length} card{dueCards.length > 1 ? "s" : ""} due for review today</div>
                    <div style={{ fontSize:12, color:C.textMid }}>Questions you got wrong — time to test yourself again</div>
                    <div style={{ display:"flex", gap:6, marginTop:8, flexWrap:"wrap" }}>
                      {[...new Set(dueCards.map(c => c.concept))].slice(0,3).map((c,i) => (
                        <span key={i} style={{ fontSize:10, fontWeight:600, color:"#f87171", background:"rgba(239,68,68,0.12)", border:"1px solid rgba(239,68,68,0.25)", borderRadius:5, padding:"2px 7px" }}>{c}</span>
                      ))}
                      {dueCards.length > 3 && <span style={{ fontSize:10, color:C.textDim }}>+{dueCards.length-3} more</span>}
                    </div>
                  </div>
                </div>
                <div style={{ fontSize:13, fontWeight:700, color:"#f87171", whiteSpace:"nowrap", marginLeft:12 }}>Start →</div>
              </div>
            )}

            {/* stats */}
            {appData.totalQuestions > 0 && (
              <div style={{ display: "flex", gap: 10, marginBottom: 24 }}>
                <StatBox num={appData.totalQuestions} label="Questions" />
                <StatBox num={`${accuracy}%`} label="Accuracy" color={accColor(accuracy)} sub={accuracy >= 70 ? "Strong" : accuracy >= 40 ? "Improving" : "Needs work"} />
                <StatBox num={appData.sessions.length} label="Sessions" />
                <StatBox num={allConcepts.length} label="Concepts" />
              </div>
            )}

            {/* weak + strong */}
            {allConcepts.length > 0 && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 20 }}>
                <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 18, padding: "20px 18px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
                    <span style={{ fontSize: 18 }}>⚠️</span>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: C.text }}>Needs Work</div>
                      <div style={{ fontSize: 11, color: C.textDim }}>Focus here first</div>
                    </div>
                  </div>
                  {topWeak.length === 0
                    ? <div style={{ fontSize: 12, color: C.textDim, padding: "8px 0" }}>No weak spots yet — keep practising!</div>
                    : topWeak.map((c, i) => <ConceptBar key={i} c={c} />)
                  }
                </div>
                <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 18, padding: "20px 18px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
                    <span style={{ fontSize: 18 }}>💪</span>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: C.text }}>Strong Concepts</div>
                      <div style={{ fontSize: 11, color: C.textDim }}>Keep maintaining</div>
                    </div>
                  </div>
                  {topStrong.length === 0
                    ? <div style={{ fontSize: 12, color: C.textDim, padding: "8px 0" }}>Complete more sessions to see strengths.</div>
                    : topStrong.map((c, i) => <ConceptBar key={i} c={c} />)
                  }
                </div>
              </div>
            )}

            {/* all concepts chip cloud */}
            {allConcepts.length > 0 && (
              <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 18, padding: "20px", marginBottom: 20 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: C.text, marginBottom: 4 }}>All Tracked Concepts</div>
                <div style={{ fontSize: 11, color: C.textDim, marginBottom: 14 }}>Weakest first — red below 40%, amber 40–70%, green above 70%</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
                  {allConcepts.map((c, i) => <ConceptChip key={i} c={c} />)}
                </div>
              </div>
            )}

            {/* sessions */}
            {appData.sessions.length > 0 && (
              <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 18, padding: "20px", marginBottom: 20 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: C.text, marginBottom: 14 }}>Recent Sessions</div>
                {appData.sessions.slice(0, 5).map((s, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 0", borderBottom: i < Math.min(4, appData.sessions.length - 1) ? `1px solid ${C.border}` : "none" }}>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: C.text }}>{s.subject} · {s.difficulty.replace(" level","")}</div>
                      <div style={{ fontSize: 11, color: C.textDim, marginTop: 2 }}>{s.date} · {s.concepts.slice(0,2).join(", ")}{s.concepts.length > 2 ? "…" : ""}</div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontFamily: serif, fontSize: 22, fontWeight: 700, color: accColor(s.score) }}>{s.score}%</div>
                      <div style={{ fontSize: 11, color: C.textDim }}>{s.correct}/{s.total}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* CTA */}
            <button className="bhover" onClick={() => setScreen("upload")} style={{ width: "100%", background: `linear-gradient(135deg,${C.orange},${C.orangeLight})`, color: "#fff", border: "none", borderRadius: 14, padding: "16px", fontSize: 15, fontWeight: 700, cursor: "pointer", fontFamily: font, transition: "all 0.2s", letterSpacing: "0.01em" }}>
              {appData.totalQuestions === 0 ? "Start Your First Session →" : "Start New Session →"}
            </button>

            {appData.totalQuestions === 0 && (
              <div style={{ marginTop: 20, background: `${C.orange}08`, border: `1px solid ${C.orange}20`, borderRadius: 14, padding: "18px 20px" }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: C.orangeLight, marginBottom: 10 }}>How it works</div>
                {["Upload any JEE notes, PDF, or paste chapter text", "AI generates questions tagged to specific sub-concepts", "Answer and see your accuracy per concept instantly", "Dashboard tracks your weaknesses across all sessions"].map((s, i) => (
                  <div key={i} style={{ fontSize: 13, color: C.textMid, display: "flex", gap: 10, marginBottom: 7 }}>
                    <span style={{ color: C.orange, fontWeight: 700, minWidth: 16 }}>{i+1}.</span>{s}
                  </div>
                ))}
              </div>
            )}

            {appData.totalQuestions > 0 && (
              <button onClick={async () => { await persist(freshData()); }} style={{ background: "none", border: "none", color: C.textDim, fontSize: 12, cursor: "pointer", marginTop: 14, display: "block", marginLeft: "auto", fontFamily: font, padding: "4px 0" }}>
                Reset all data
              </button>
            )}
          </div>
        )}

        {/* ══ UPLOAD ══ */}
        {screen === "upload" && (
          <div className="fade">
            <button onClick={() => setScreen("home")} style={{ background: "none", border: "none", color: C.textMid, fontSize: 13, cursor: "pointer", fontFamily: font, marginBottom: 22, display: "flex", alignItems: "center", gap: 6, padding: 0 }}>
              ← Dashboard
            </button>
            <h2 style={{ fontFamily: serif, fontSize: 27, fontWeight: 700, color: "#fff", marginBottom: 6, letterSpacing: "-0.3px" }}>Upload Study Material</h2>
            <p style={{ fontSize: 14, color: C.textMid, marginBottom: 26 }}>PDF, text file, or paste notes. AI generates JEE questions with concept tags.</p>

            {error && <div style={{ background: `${C.red}15`, border: `1px solid ${C.red}35`, borderRadius: 10, padding: "12px 16px", marginBottom: 18, fontSize: 14, color: "#f87171" }}>⚠️ {error}</div>}

            {file && (
              <div style={{ display: "inline-flex", alignItems: "center", gap: 8, background: `${C.orange}15`, border: `1px solid ${C.orange}35`, borderRadius: 8, padding: "7px 13px", fontSize: 13, color: C.orangeLight, marginBottom: 10 }}>
                📄 {file.name}
                <span onClick={() => setFile(null)} style={{ cursor: "pointer", opacity: 0.6 }}>✕</span>
              </div>
            )}

            <div
              onDragOver={e => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={e => { e.preventDefault(); setDragging(false); if (e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]); }}
              onClick={() => fileRef.current.click()}
              style={{ border: `2px dashed ${dragging ? C.orange : C.border}`, borderRadius: 16, padding: "38px 24px", textAlign: "center", cursor: "pointer", background: dragging ? `${C.orange}06` : C.surface, transition: "all 0.2s", marginBottom: 14 }}
            >
              <div style={{ fontSize: 34, marginBottom: 9 }}>📂</div>
              <div style={{ fontSize: 14, fontWeight: 600, color: C.text, marginBottom: 4 }}>Drop your notes here</div>
              <div style={{ fontSize: 12, color: C.textDim }}>PDF or TXT · Click to browse</div>
              <input ref={fileRef} type="file" accept=".pdf,.txt,.md" style={{ display: "none" }} onChange={e => { if (e.target.files[0]) setFile(e.target.files[0]); }} />
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 12, margin: "14px 0", color: C.textDim, fontSize: 12 }}>
              <div style={{ flex: 1, height: 1, background: C.border }} /> or paste text <div style={{ flex: 1, height: 1, background: C.border }} />
            </div>

            <textarea
              style={{ width: "100%", minHeight: 140, background: C.surface, border: `1.5px solid ${C.border}`, borderRadius: 12, padding: "13px 15px", color: C.text, fontSize: 14, lineHeight: 1.65, resize: "vertical", fontFamily: font }}
              placeholder="Paste chapter notes, theory, derivations, formulas… (min ~100 characters)"
              value={pastedText}
              onChange={e => {
                const val = e.target.value;
                setPastedText(val);
                // debounce pattern detection
                if (patternDebounce) clearTimeout(patternDebounce);
                if (val.trim().length > 200) {
                  const t = setTimeout(async () => {
                    setPatternLoading(true);
                    try { const p = await detectChapterPattern(val, subject); setChapterPattern(p); }
                    catch {} finally { setPatternLoading(false); }
                  }, 1200);
                  setPatternDebounce(t);
                } else {
                  setChapterPattern(null); setTopicExplain(null);
                }
              }}
            />

            <div style={{ display: "flex", gap: 9, marginTop: 14, flexWrap: "wrap" }}>
              {[
                { val: subject, set: setSubject, opts: ["Physics","Chemistry","Mathematics"] },
                { val: count, set: setCount, opts: [["5","5 Questions"],["8","8 Questions"],["10","10 Questions"]] },
                { val: difficulty, set: setDifficulty, opts: ["JEE Main level","JEE Advanced level","Mixed difficulty"] },
              ].map(({ val, set, opts }, idx) => (
                <select key={idx} value={val} onChange={e => set(e.target.value)} style={{ flex: 1, minWidth: 128, background: "#0e1220", border: `1.5px solid ${C.border}`, borderRadius: 10, padding: "10px 12px", color: C.text, fontSize: 13, fontFamily: font, cursor: "pointer" }}>
                  {opts.map(o => Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o}>{o}</option>)}
                </select>
              ))}
            </div>

            {/* pattern card */}
            {patternLoading && (
              <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: "14px 16px", marginTop: 14, display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ width: 14, height: 14, border: `2px solid ${C.orange}30`, borderTop: `2px solid ${C.orange}`, borderRadius: "50%", animation: "spin 0.8s linear infinite", flexShrink: 0 }} />
                <span style={{ fontSize: 13, color: C.textDim }}>Analysing chapter…</span>
              </div>
            )}

            {chapterPattern && !patternLoading && (() => {
              const p = chapterPattern;
              const pctAppeared = Math.round((p.appearances / TOTAL_PAPERS) * 100);
              const priColor = p.priority === "high" ? C.orange : p.priority === "medium" ? C.gold : C.textMid;
              const priLabel = p.priority === "high" ? "🔥 High Priority" : p.priority === "medium" ? "⚡ Medium Priority" : "📌 Low Priority";
              const trendIcon = p.trend === "rising" ? "↗ Rising" : p.trend === "stable" ? "→ Stable" : "↘ Declining";
              const trendColor = p.trend === "rising" ? C.green : p.trend === "stable" ? C.textMid : C.red;
              return (
                <div style={{ background: `${priColor}08`, border: `1.5px solid ${priColor}30`, borderRadius: 16, padding: "18px 18px 16px", marginTop: 14 }}>
                  <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 14 }}>
                    <div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: priColor, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 4 }}>{priLabel}</div>
                      <div style={{ fontSize: 15, fontWeight: 700, color: "#fff" }}>{p.chapter}</div>
                    </div>
                    <span style={{ fontSize: 10, fontWeight: 600, color: trendColor, background: trendColor + "18", border: `1px solid ${trendColor}30`, borderRadius: 6, padding: "3px 8px", whiteSpace: "nowrap", marginLeft: 10 }}>{trendIcon}</span>
                  </div>

                  {/* main stats */}
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 14 }}>
                    {[
                      { val: `${p.appearances}/${TOTAL_PAPERS}`, label: "Papers appeared", color: priColor },
                      { val: `~${p.avgQs} Qs`, label: "Avg questions", color: C.text },
                      { val: `~${p.marks} marks`, label: "Avg marks", color: C.text },
                    ].map((s, i) => (
                      <div key={i} style={{ background: "rgba(255,255,255,0.04)", borderRadius: 10, padding: "10px 10px", textAlign: "center" }}>
                        <div style={{ fontFamily: serif, fontSize: 18, fontWeight: 700, color: s.color }}>{s.val}</div>
                        <div style={{ fontSize: 10, color: C.textDim, marginTop: 3 }}>{s.label}</div>
                      </div>
                    ))}
                  </div>

                  {/* frequency bar */}
                  <div style={{ marginBottom: 12 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: C.textDim, marginBottom: 5 }}>
                      <span>Frequency in last {TOTAL_PAPERS} papers</span>
                      <span style={{ fontWeight: 700, color: priColor }}>{pctAppeared}%</span>
                    </div>
                    <div style={{ height: 6, background: C.border, borderRadius: 3, overflow: "hidden" }}>
                      <div style={{ width: `${pctAppeared}%`, height: "100%", background: `linear-gradient(90deg, ${priColor}, ${priColor}88)`, borderRadius: 3, transition: "width 0.8s ease" }} />
                    </div>
                  </div>

                  {/* question types */}
                  <div style={{ marginBottom: p.topics && p.topics.length ? 10 : 0 }}>
                    <div style={{ fontSize: 11, color: C.textDim, marginBottom: 6 }}>Common question types</div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                      {p.types.map((t, i) => (
                        <span key={i} style={{ fontSize: 11, fontWeight: 600, color: C.textMid, background: "rgba(255,255,255,0.05)", border: `1px solid ${C.border}`, borderRadius: 6, padding: "2px 8px" }}>{t}</span>
                      ))}
                    </div>
                  </div>

                  {/* detected topics */}
                  {p.topics && p.topics.length > 0 && (
                    <div style={{ marginTop: 10, paddingTop: 10, borderTop: `1px solid ${C.border}` }}>
                      <div style={{ fontSize: 11, color: C.textDim, marginBottom: 6 }}>Detected topics in your notes</div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                        {p.topics.map((t, i) => (
                          <span key={i} style={{ fontSize: 11, fontWeight: 600, color: priColor, background: priColor + "12", border: `1px solid ${priColor}30`, borderRadius: 6, padding: "2px 8px" }}>{t}</span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* topic explainer */}
            {(file || pastedText.trim().length > 100) && (
              <div style={{ marginTop: 14 }}>
                {!topicExplain && (
                  <button
                    className="bhover"
                    disabled={topicExplainLoading}
                    onClick={async () => {
                      setTopicExplainLoading(true);
                      try {
                        let ct, ct_content;
                        if (file) {
                          if (file.type === "application/pdf") { ct = "pdf"; ct_content = await fileToBase64(file); }
                          else { ct = "text"; ct_content = await fileToText(file); }
                        } else { ct = "text"; ct_content = pastedText; }
                        const result = await explainTopic({ contentType: ct, content: ct_content, subject });
                        setTopicExplain(result);
                      } catch { } finally { setTopicExplainLoading(false); }
                    }}
                    style={{ width:"100%", display:"flex", alignItems:"center", justifyContent:"center", gap:9, background:topicExplainLoading ? C.surface : "rgba(99,102,241,0.1)", border:`1.5px solid ${topicExplainLoading ? C.border : "rgba(99,102,241,0.35)"}`, borderRadius:12, padding:"11px 16px", fontSize:13, fontWeight:700, color:topicExplainLoading ? C.textDim : "#a5b4fc", cursor:topicExplainLoading?"default":"pointer", fontFamily:font, transition:"all 0.2s" }}
                  >
                    {topicExplainLoading
                      ? <><span style={{ width:13, height:13, border:"2px solid rgba(99,102,241,0.25)", borderTop:"2px solid #818cf8", borderRadius:"50%", display:"inline-block", animation:"spin 0.7s linear infinite" }} />Analysing notes…</>
                      : <>📖 Explain this topic</>
                    }
                  </button>
                )}

                {topicExplain && (
                  <div style={{ background:"rgba(99,102,241,0.06)", border:"1.5px solid rgba(99,102,241,0.25)", borderRadius:16, padding:"20px 18px" }}>
                    <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:14 }}>
                      <div style={{ fontSize:11, fontWeight:700, color:"#818cf8", textTransform:"uppercase", letterSpacing:"0.08em" }}>📖 Topic Breakdown</div>
                      <button onClick={() => setTopicExplain(null)} style={{ background:"none", border:"none", color:C.textDim, fontSize:13, cursor:"pointer", padding:"0 2px" }}>✕</button>
                    </div>

                    {/* gist */}
                    {topicExplain.gist && (
                      <div style={{ background:"rgba(99,102,241,0.1)", border:"1px solid rgba(99,102,241,0.2)", borderRadius:10, padding:"12px 14px", marginBottom:14, fontSize:14, fontWeight:600, color:"#c7d2fe", lineHeight:1.6 }}>
                        {topicExplain.gist}
                      </div>
                    )}

                    {/* key concepts */}
                    {topicExplain.keyConcepts && topicExplain.keyConcepts.length > 0 && (
                      <div style={{ marginBottom:14 }}>
                        <div style={{ fontSize:11, fontWeight:700, color:"#818cf8", marginBottom:8, textTransform:"uppercase", letterSpacing:"0.07em" }}>Core Concepts</div>
                        {topicExplain.keyConcepts.map((c, i) => {
                          const [name, ...rest] = c.split("—").map(s => s.trim());
                          const desc = rest.join("—").trim();
                          return (
                            <div key={i} style={{ display:"flex", gap:10, marginBottom:8, alignItems:"flex-start" }}>
                              <span style={{ minWidth:22, height:22, background:"rgba(99,102,241,0.2)", borderRadius:6, display:"flex", alignItems:"center", justifyContent:"center", fontSize:11, fontWeight:800, color:"#a5b4fc", flexShrink:0 }}>{i+1}</span>
                              <div style={{ fontSize:13, color:C.text, lineHeight:1.55 }}>
                                {desc ? <><strong style={{ color:"#c7d2fe" }}>{name}</strong> — {desc}</> : name}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* jee angle */}
                    {topicExplain.jeeAngle && (
                      <div style={{ marginBottom:14, paddingTop:12, borderTop:"1px solid rgba(99,102,241,0.15)" }}>
                        <div style={{ fontSize:11, fontWeight:700, color:C.orange, marginBottom:7, textTransform:"uppercase", letterSpacing:"0.07em" }}>🎯 How JEE Tests This</div>
                        <div style={{ fontSize:13, color:C.textMid, lineHeight:1.7 }}>{topicExplain.jeeAngle}</div>
                      </div>
                    )}

                    {/* memory hook */}
                    {topicExplain.memoryHook && (
                      <div style={{ background:`${C.gold}0d`, border:`1px solid ${C.gold}25`, borderRadius:10, padding:"12px 14px" }}>
                        <div style={{ fontSize:11, fontWeight:700, color:C.gold, marginBottom:5, textTransform:"uppercase", letterSpacing:"0.07em" }}>💡 Memory Hook</div>
                        <div style={{ fontSize:13, color:"#fde68a", lineHeight:1.65 }}>{topicExplain.memoryHook}</div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <button
              className="bhover"
              disabled={!(file || pastedText.trim().length > 100)}
              onClick={generate}
              style={{ width: "100%", marginTop: 18, background: (file || pastedText.trim().length > 100) ? `linear-gradient(135deg,${C.orange},${C.orangeLight})` : C.surface, color: (file || pastedText.trim().length > 100) ? "#fff" : C.textDim, border: "none", borderRadius: 13, padding: "14px", fontSize: 15, fontWeight: 700, cursor: (file || pastedText.trim().length > 100) ? "pointer" : "not-allowed", fontFamily: font, transition: "all 0.2s" }}
            >
              Generate Questions →
            </button>
          </div>
        )}

        {/* ══ LOADING ══ */}
        {screen === "loading" && (
          <div className="fade" style={{ textAlign: "center", padding: "80px 0" }}>
            <div style={{ width: 48, height: 48, border: `3px solid ${C.orange}20`, borderTop: `3px solid ${C.orange}`, borderRadius: "50%", margin: "0 auto 22px", animation: "spin 0.8s linear infinite" }} />
            <div style={{ fontFamily: serif, fontSize: 22, color: "#fff", marginBottom: 8 }}>Generating Questions</div>
            <div style={{ fontSize: 14, color: C.textMid, animation: "pulse 1.5s ease infinite" }}>{loadingMsg}</div>
            <div style={{ marginTop: 26, fontSize: 12, color: C.textDim }}>Analysing content · Tagging concepts · Crafting JEE-style MCQs</div>
          </div>
        )}

        {/* ══ QUIZ ══ */}
        {screen === "quiz" && questions.length > 0 && (() => {
          const q = questions[current];
          const userAns = answers[q.id];
          const isRevealed = revealed[q.id];
          const allDone = Object.keys(answers).length === questions.length;
          return (
            <div className="fade">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <div style={{ fontSize: 13, color: C.textMid, fontWeight: 600 }}>Q{current+1} / {questions.length}</div>
                <div style={{ display: "flex", gap: 6 }}>
                  <Tag color={C.textMid}>{subject}</Tag>
                  <Tag>{difficulty.replace(" level","")}</Tag>
                </div>
              </div>

              <div style={{ height: 3, background: C.border, borderRadius: 2, marginBottom: 22, overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${((current+1)/questions.length)*100}%`, background: `linear-gradient(90deg,${C.orange},${C.orangeLight})`, transition: "width 0.4s ease" }} />
              </div>

              <div style={{ background: C.surface, border: `1.5px solid ${C.border}`, borderRadius: 20, padding: "22px 22px 18px", marginBottom: 14 }}>
                <div style={{ marginBottom: 12 }}>
                  <span style={{ fontSize: 11, fontWeight: 700, color: C.orange, background: `${C.orange}15`, border: `1px solid ${C.orange}30`, borderRadius: 6, padding: "3px 10px", letterSpacing: "0.06em" }}>📌 {q.concept}</span>
                </div>
                <div style={{ fontSize: 16, lineHeight: 1.75, color: C.text, fontWeight: 500 }}>{q.question}</div>

                <div style={{ marginTop: 16 }}>
                  {Object.entries(q.options).map(([letter, text]) => {
                    const st = isRevealed ? (letter === q.correct ? "correct" : letter === userAns ? "wrong" : "dim") : null;
                    return (
                      <button key={letter} className="opt" disabled={!!userAns} onClick={() => selectAnswer(q.id, letter)} style={{ width: "100%", textAlign: "left", display: "flex", alignItems: "flex-start", gap: 11, background: st === "correct" ? "rgba(34,197,94,0.1)" : st === "wrong" ? "rgba(239,68,68,0.1)" : C.surface, border: `1.5px solid ${st === "correct" ? C.green+"55" : st === "wrong" ? C.red+"55" : C.border}`, borderRadius: 12, padding: "12px 13px", marginTop: 8, color: st === "correct" ? "#4ade80" : st === "wrong" ? "#f87171" : C.text, fontSize: 14, cursor: userAns ? "default" : "pointer", fontFamily: font, fontWeight: 500, transition: "all 0.15s", opacity: st === "dim" ? 0.45 : 1 }}>
                        <span style={{ minWidth: 26, height: 26, border: "1.5px solid currentColor", borderRadius: 7, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 800, flexShrink: 0 }}>{letter}</span>
                        <span style={{ flex: 1, lineHeight: 1.55, paddingTop: 2 }}>{text}</span>
                        {st === "correct" && <span>✓</span>}
                        {st === "wrong" && <span>✗</span>}
                      </button>
                    );
                  })}
                </div>

                {isRevealed && (() => {
                  const rx = reexplain[q.id] || {};
                  const handleExplain = async () => {
                    const attempt = (rx.attempt || 0) + 1;
                    setReexplain(r => ({ ...r, [q.id]: { ...r[q.id], loading: true, attempt } }));
                    try {
                      const text = await explainDifferently({ question: q.question, concept: q.concept, correctOption: `${q.correct}: ${q.options[q.correct]}`, explanation: q.explanation, subject, attempt });
                      setReexplain(r => ({ ...r, [q.id]: { loading: false, text, attempt } }));
                    } catch {
                      setReexplain(r => ({ ...r, [q.id]: { loading: false, text: "Couldn\'t load explanation. Try again.", attempt } }));
                    }
                  };
                  return (
                    <div style={{ marginTop: 13 }}>
                      <div style={{ background: "rgba(34,197,94,0.08)", border: `1px solid ${C.green}30`, borderRadius: 12, padding: "12px 14px", fontSize: 13, lineHeight: 1.65, color: "#86efac" }}>
                        <strong>💡 Explanation:</strong> {q.explanation}
                      </div>
                      {rx.text && (
                        <div style={{ background: "rgba(99,102,241,0.08)", border: "1px solid rgba(99,102,241,0.3)", borderRadius: 12, padding: "12px 14px", marginTop: 8, fontSize: 13, lineHeight: 1.7, color: "#a5b4fc" }}>
                          <div style={{ fontSize: 11, fontWeight: 700, color: "#818cf8", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.07em" }}>🔄 Alternative Explanation #{rx.attempt}</div>
                          {rx.text}
                        </div>
                      )}
                      <button
                        onClick={handleExplain}
                        disabled={rx.loading}
                        style={{ marginTop: 8, background: "transparent", border: `1px solid rgba(99,102,241,0.35)`, color: rx.loading ? "rgba(99,102,241,0.4)" : "#818cf8", borderRadius: 9, padding: "7px 14px", fontSize: 12, fontWeight: 600, cursor: rx.loading ? "default" : "pointer", fontFamily: font, display: "flex", alignItems: "center", gap: 7, transition: "all 0.15s" }}
                      >
                        {rx.loading
                          ? <><span style={{ width: 12, height: 12, border: "2px solid rgba(99,102,241,0.3)", borderTop: "2px solid #818cf8", borderRadius: "50%", display: "inline-block", animation: "spin 0.7s linear infinite" }} /> Thinking…</>
                          : <>{rx.text ? "🔄 Try another approach" : "🤔 Still don\'t get it? Explain differently"}</>
                        }
                      </button>
                    </div>
                  );
                })()}
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <button onClick={() => setCurrent(c => c-1)} style={{ visibility: current > 0 ? "visible" : "hidden", background: C.surface, border: `1px solid ${C.border}`, color: C.text, borderRadius: 10, padding: "8px 16px", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: font }}>← Prev</button>
                <div style={{ display: "flex", gap: 5 }}>
                  {questions.map((_, i) => <div key={i} onClick={() => setCurrent(i)} style={{ width: 8, height: 8, borderRadius: "50%", cursor: "pointer", transition: "background 0.2s", background: i === current ? C.orange : answers[questions[i].id] === questions[i].correct ? C.green : answers[questions[i].id] ? C.red : C.border }} />)}
                </div>
                {current < questions.length - 1
                  ? <button onClick={() => setCurrent(c => c+1)} style={{ background: C.surface, border: `1px solid ${C.border}`, color: C.text, borderRadius: 10, padding: "8px 16px", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: font }}>Next →</button>
                  : <button onClick={goResults} style={{ background: `${C.orange}20`, border: `1px solid ${C.orange}40`, color: C.orangeLight, borderRadius: 10, padding: "8px 16px", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: font }}>Results →</button>
                }
              </div>
              {allDone && current < questions.length - 1 && <div style={{ textAlign: "center", marginTop: 10, fontSize: 13, color: C.textDim }}>All done — <span style={{ color: C.orangeLight, cursor: "pointer" }} onClick={goResults}>see results</span></div>}
            </div>
          );
        })()}

        {/* ══ DRILL LOADING ══ */}
        {screen === "drillLoading" && (
          <div className="fade" style={{ textAlign:"center", padding:"80px 0" }}>
            <div style={{ width:48, height:48, border:`3px solid ${C.orange}20`, borderTop:`3px solid ${C.orange}`, borderRadius:"50%", margin:"0 auto 22px", animation:"spin 0.8s linear infinite" }} />
            <div style={{ fontFamily:serif, fontSize:22, color:"#fff", marginBottom:8 }}>Building your drill…</div>
            <div style={{ fontSize:14, color:C.textMid, animation:"pulse 1.5s ease infinite" }}>Analysing weak spots · Checking exam proximity · Selecting questions</div>
            {daysUntilExam !== null && <div style={{ marginTop:20, fontSize:13, color:C.orange, fontWeight:600 }}>{daysUntilExam} days until your exam</div>}
          </div>
        )}

        {/* ══ DRILL ══ */}
        {screen === "drill" && drillQuestions.length > 0 && (() => {
          const q = drillQuestions[drillCurrent];
          const userAns = drillAnswers[q.id];
          const isRev = drillRevealed[q.id];
          const rx = drillReexplain[q.id] || {};
          const allDone = Object.keys(drillAnswers).length === drillQuestions.length;

          const selDrill = (letter) => {
            if (drillAnswers[q.id]) return;
            setDrillAnswers(a => ({ ...a, [q.id]: letter }));
            setDrillRevealed(r => ({ ...r, [q.id]: true }));
          };

          const handleDrillExplain = async () => {
            const attempt = (rx.attempt || 0) + 1;
            setDrillReexplain(r => ({ ...r, [q.id]: { ...r[q.id], loading: true, attempt } }));
            try {
              const text = await explainDifferently({ question: q.question, concept: q.concept, correctOption: `${q.correct}: ${q.options[q.correct]}`, explanation: q.explanation, subject: q.subject, attempt });
              setDrillReexplain(r => ({ ...r, [q.id]: { loading: false, text, attempt } }));
            } catch {
              setDrillReexplain(r => ({ ...r, [q.id]: { loading: false, text: "Couldn\'t load. Try again.", attempt } }));
            }
          };

          return (
            <div className="fade">
              {/* header */}
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:12 }}>
                <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                  <span style={{ fontSize:11, fontWeight:700, color:C.orange, background:`${C.orange}18`, border:`1px solid ${C.orange}30`, borderRadius:6, padding:"2px 8px", textTransform:"uppercase", letterSpacing:"0.08em" }}>⚡ Daily Drill</span>
                  <span style={{ fontSize:13, color:C.textMid, fontWeight:600 }}>{drillCurrent+1} / {drillQuestions.length}</span>
                </div>
                <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                  {daysUntilExam !== null && <span style={{ fontSize:11, fontWeight:700, color: daysUntilExam <= 30 ? C.red : daysUntilExam <= 90 ? C.gold : C.green }}>{daysUntilExam}d to exam</span>}
                  <button onClick={() => setScreen("home")} style={{ background:"none", border:"none", color:C.textDim, fontSize:12, cursor:"pointer", fontFamily:font }}>✕</button>
                </div>
              </div>

              <div style={{ height:3, background:C.border, borderRadius:2, marginBottom:22, overflow:"hidden" }}>
                <div style={{ height:"100%", width:`${((drillCurrent+1)/drillQuestions.length)*100}%`, background:`linear-gradient(90deg,${C.orange},${C.orangeLight})`, transition:"width 0.4s ease" }} />
              </div>

              <div style={{ background:C.surface, border:`1.5px solid ${C.border}`, borderRadius:20, padding:"22px 22px 18px", marginBottom:14 }}>
                <div style={{ display:"flex", gap:6, marginBottom:12, flexWrap:"wrap" }}>
                  <span style={{ fontSize:11, fontWeight:700, color:C.orange, background:`${C.orange}15`, border:`1px solid ${C.orange}30`, borderRadius:6, padding:"3px 10px", letterSpacing:"0.06em" }}>📌 {q.concept}</span>
                  <span style={{ fontSize:11, fontWeight:600, color:C.textDim, background:C.surface, border:`1px solid ${C.border}`, borderRadius:6, padding:"3px 10px" }}>{q.subject}</span>
                </div>
                <div style={{ fontSize:16, lineHeight:1.75, color:C.text, fontWeight:500 }}>{q.question}</div>

                <div style={{ marginTop:16 }}>
                  {Object.entries(q.options).map(([letter, text]) => {
                    const st = isRev ? (letter === q.correct ? "correct" : letter === userAns ? "wrong" : "dim") : null;
                    return (
                      <button key={letter} className="opt" disabled={!!userAns} onClick={() => selDrill(letter)} style={{ width:"100%", textAlign:"left", display:"flex", alignItems:"flex-start", gap:11, background: st==="correct" ? "rgba(34,197,94,0.1)" : st==="wrong" ? "rgba(239,68,68,0.1)" : C.surface, border:`1.5px solid ${st==="correct" ? C.green+"55" : st==="wrong" ? C.red+"55" : C.border}`, borderRadius:12, padding:"12px 13px", marginTop:8, color: st==="correct" ? "#4ade80" : st==="wrong" ? "#f87171" : C.text, fontSize:14, cursor:userAns?"default":"pointer", fontFamily:font, fontWeight:500, transition:"all 0.15s", opacity: st==="dim" ? 0.45 : 1 }}>
                        <span style={{ minWidth:26, height:26, border:"1.5px solid currentColor", borderRadius:7, display:"flex", alignItems:"center", justifyContent:"center", fontSize:11, fontWeight:800, flexShrink:0 }}>{letter}</span>
                        <span style={{ flex:1, lineHeight:1.55, paddingTop:2 }}>{text}</span>
                        {st==="correct" && <span>✓</span>}
                        {st==="wrong" && <span>✗</span>}
                      </button>
                    );
                  })}
                </div>

                {isRev && (
                  <div style={{ marginTop:13 }}>
                    <div style={{ background:"rgba(34,197,94,0.08)", border:`1px solid ${C.green}30`, borderRadius:12, padding:"12px 14px", fontSize:13, lineHeight:1.65, color:"#86efac" }}>
                      <strong>💡</strong> {q.explanation}
                    </div>
                    {rx.text && (
                      <div style={{ background:"rgba(99,102,241,0.08)", border:"1px solid rgba(99,102,241,0.3)", borderRadius:12, padding:"12px 14px", marginTop:8, fontSize:13, lineHeight:1.7, color:"#a5b4fc" }}>
                        <div style={{ fontSize:11, fontWeight:700, color:"#818cf8", marginBottom:6, textTransform:"uppercase", letterSpacing:"0.07em" }}>🔄 Alternative #{rx.attempt}</div>
                        {rx.text}
                      </div>
                    )}
                    <button onClick={handleDrillExplain} disabled={rx.loading} style={{ marginTop:8, background:"transparent", border:`1px solid rgba(99,102,241,0.35)`, color:rx.loading?"rgba(99,102,241,0.4)":"#818cf8", borderRadius:9, padding:"7px 14px", fontSize:12, fontWeight:600, cursor:rx.loading?"default":"pointer", fontFamily:font, display:"flex", alignItems:"center", gap:7 }}>
                      {rx.loading ? <><span style={{ width:12, height:12, border:"2px solid rgba(99,102,241,0.3)", borderTop:"2px solid #818cf8", borderRadius:"50%", display:"inline-block", animation:"spin 0.7s linear infinite" }} />Thinking…</> : <>{rx.text ? "🔄 Another approach" : "🤔 Explain differently"}</>}
                    </button>
                  </div>
                )}
              </div>

              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                <button onClick={() => setDrillCurrent(i => i-1)} style={{ visibility:drillCurrent > 0 ? "visible":"hidden", background:C.surface, border:`1px solid ${C.border}`, color:C.text, borderRadius:10, padding:"8px 16px", fontSize:13, fontWeight:600, cursor:"pointer", fontFamily:font }}>← Prev</button>
                <div style={{ display:"flex", gap:5 }}>
                  {drillQuestions.map((_,i) => <div key={i} onClick={() => setDrillCurrent(i)} style={{ width:8, height:8, borderRadius:"50%", cursor:"pointer", background: i===drillCurrent ? C.orange : drillAnswers[drillQuestions[i].id]===drillQuestions[i].correct ? C.green : drillAnswers[drillQuestions[i].id] ? C.red : C.border }} />)}
                </div>
                {drillCurrent < drillQuestions.length - 1
                  ? <button onClick={() => setDrillCurrent(i => i+1)} style={{ background:C.surface, border:`1px solid ${C.border}`, color:C.text, borderRadius:10, padding:"8px 16px", fontSize:13, fontWeight:600, cursor:"pointer", fontFamily:font }}>Next →</button>
                  : <button onClick={finishDrill} style={{ background:`${C.orange}20`, border:`1px solid ${C.orange}40`, color:C.orangeLight, borderRadius:10, padding:"8px 16px", fontSize:13, fontWeight:600, cursor:"pointer", fontFamily:font }}>Finish →</button>
                }
              </div>
              {allDone && drillCurrent < drillQuestions.length - 1 && (
                <div style={{ textAlign:"center", marginTop:10, fontSize:13, color:C.textDim }}>All done — <span style={{ color:C.orangeLight, cursor:"pointer" }} onClick={finishDrill}>see results</span></div>
              )}
            </div>
          );
        })()}

        {/* ══ DRILL RESULTS ══ */}
        {screen === "drillResults" && (() => {
          const correct = drillQuestions.filter(q => drillAnswers[q.id] === q.correct).length;
          const pct = Math.round(correct / drillQuestions.length * 100);
          const nextDrillMsg = daysUntilExam !== null
            ? daysUntilExam <= 30 ? "You're in the final stretch. Same time tomorrow — no days off now."
            : daysUntilExam <= 90 ? "Good session. Come back tomorrow to keep the streak going."
            : "Steady progress. See you tomorrow."
            : "Come back tomorrow for your next drill.";
          return (
            <div className="fade">
              <div style={{ background:C.surface, border:`1.5px solid ${C.border}`, borderRadius:22, padding:"34px 26px", textAlign:"center", marginBottom:18 }}>
                <div style={{ fontSize:13, fontWeight:700, color:C.orange, marginBottom:10, textTransform:"uppercase", letterSpacing:"0.08em" }}>⚡ Drill Complete</div>
                <div style={{ fontFamily:serif, fontSize:72, fontWeight:700, background:`linear-gradient(135deg,${C.orange},${C.orangeLight})`, WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent", lineHeight:1 }}>{correct}</div>
                <div style={{ fontSize:15, color:C.textMid, marginBottom:8 }}>out of {drillQuestions.length}</div>
                {daysUntilExam !== null && (
                  <div style={{ fontSize:13, fontWeight:700, color: daysUntilExam <= 30 ? C.red : daysUntilExam <= 90 ? C.gold : C.green, marginBottom:10 }}>
                    {daysUntilExam} days until exam
                  </div>
                )}
                <div style={{ fontSize:15, color:C.text, fontWeight:600 }}>
                  {pct >= 80 ? "🔥 Strong drill. These concepts are sticking." : pct >= 60 ? "💪 Good work. Keep drilling daily." : "📚 These need more attention — they'll come back in review."}
                </div>
                <div style={{ fontSize:13, color:C.textDim, marginTop:8 }}>{nextDrillMsg}</div>
              </div>

              <div style={{ display:"flex", gap:10, marginBottom:18 }}>
                <StatBox num={correct} label="Correct" color={C.green} />
                <StatBox num={drillQuestions.length - correct} label="Wrong" color={C.red} />
                <StatBox num={`${pct}%`} label="Score" color={accColor(pct)} />
              </div>

              {/* per-concept breakdown */}
              <div style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:18, padding:"18px", marginBottom:18 }}>
                <div style={{ fontSize:13, fontWeight:700, color:C.text, marginBottom:14 }}>Concept Breakdown</div>
                {(() => {
                  const map = {};
                  drillQuestions.forEach(q => { if (!map[q.concept]) map[q.concept] = { correct:0, total:0, subject:q.subject }; map[q.concept].total++; if (drillAnswers[q.id] === q.correct) map[q.concept].correct++; });
                  return Object.entries(map).map(([concept, { correct: c, total, subject: sub }], i) => {
                    const acc = Math.round(c/total*100);
                    return (
                      <div key={i} style={{ display:"flex", alignItems:"center", gap:12, marginBottom:10 }}>
                        <div style={{ flex:1, minWidth:0 }}>
                          <div style={{ fontSize:13, color:C.text, fontWeight:500, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{concept}</div>
                          <div style={{ fontSize:11, color:C.textDim }}>{sub} · {c}/{total} correct</div>
                        </div>
                        <div style={{ width:80, height:5, background:C.border, borderRadius:3, overflow:"hidden" }}>
                          <div style={{ width:`${acc}%`, height:"100%", background:accColor(acc), borderRadius:3 }} />
                        </div>
                        <div style={{ fontSize:13, fontWeight:700, color:accColor(acc), minWidth:34, textAlign:"right" }}>{acc}%</div>
                      </div>
                    );
                  });
                })()}
              </div>

              <div style={{ display:"flex", gap:10 }}>
                <button onClick={() => setScreen("home")} style={{ flex:1, background:C.surface, border:`1px solid ${C.border}`, color:C.text, borderRadius:12, padding:"13px", fontSize:14, fontWeight:600, cursor:"pointer", fontFamily:font }}>Dashboard</button>
                <button className="bhover" onClick={() => setScreen("upload")} style={{ flex:1.3, background:`linear-gradient(135deg,${C.orange},${C.orangeLight})`, color:"#fff", border:"none", borderRadius:12, padding:"13px", fontSize:14, fontWeight:700, cursor:"pointer", fontFamily:font, transition:"all 0.2s" }}>Practice More →</button>
              </div>
            </div>
          );
        })()}

        {/* ══ REVIEW (spaced repetition) ══ */}
        {screen === "review" && reviewCards.length > 0 && (() => {
          const card = reviewCards[reviewIdx];
          const userAns = reviewAnswers[reviewIdx];
          const isRev = reviewRevealed[reviewIdx];
          const rx = reviewReexplain[reviewIdx] || {};
          const allDone = Object.keys(reviewAnswers).length === reviewCards.length;

          const selectRev = (letter) => {
            if (reviewAnswers[reviewIdx] !== undefined) return;
            setReviewAnswers(a => ({ ...a, [reviewIdx]: letter }));
            setReviewRevealed(r => ({ ...r, [reviewIdx]: true }));
          };

          const handleRevExplain = async () => {
            const attempt = (rx.attempt || 0) + 1;
            setReviewReexplain(r => ({ ...r, [reviewIdx]: { ...r[reviewIdx], loading: true, attempt } }));
            try {
              const text = await explainDifferently({ question: card.question, concept: card.concept, correctOption: `${card.correct}: ${card.options[card.correct]}`, explanation: card.explanation, subject: card.subject, attempt });
              setReviewReexplain(r => ({ ...r, [reviewIdx]: { loading: false, text, attempt } }));
            } catch {
              setReviewReexplain(r => ({ ...r, [reviewIdx]: { loading: false, text: "Couldn't load. Try again.", attempt } }));
            }
          };

          const daysUntilNext = (intervalIdx) => {
            const days = SRS_INTERVALS[Math.min((intervalIdx || 0) + 1, SRS_INTERVALS.length - 1)];
            return days === 1 ? "tomorrow" : `in ${days} days`;
          };

          return (
            <div className="fade">
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:12 }}>
                <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                  <span style={{ fontSize:11, fontWeight:700, color:C.red, background:`${C.red}18`, border:`1px solid ${C.red}30`, borderRadius:6, padding:"2px 8px", textTransform:"uppercase", letterSpacing:"0.08em" }}>🔁 Review</span>
                  <span style={{ fontSize:13, color:C.textMid, fontWeight:600 }}>{reviewIdx+1} / {reviewCards.length}</span>
                </div>
                <button onClick={() => setScreen("home")} style={{ background:"none", border:"none", color:C.textDim, fontSize:12, cursor:"pointer", fontFamily:font }}>✕ Exit</button>
              </div>

              <div style={{ height:3, background:C.border, borderRadius:2, marginBottom:22, overflow:"hidden" }}>
                <div style={{ height:"100%", width:`${((reviewIdx+1)/reviewCards.length)*100}%`, background:`linear-gradient(90deg,${C.red},#f97316)`, transition:"width 0.4s ease" }} />
              </div>

              <div style={{ background:C.surface, border:`1.5px solid ${C.border}`, borderRadius:20, padding:"22px 22px 18px", marginBottom:14 }}>
                <div style={{ display:"flex", gap:6, marginBottom:12, flexWrap:"wrap" }}>
                  <span style={{ fontSize:11, fontWeight:700, color:C.red, background:`${C.red}15`, border:`1px solid ${C.red}30`, borderRadius:6, padding:"3px 10px", letterSpacing:"0.06em" }}>📌 {card.concept}</span>
                  <span style={{ fontSize:11, fontWeight:600, color:C.textDim, background:C.surface, border:`1px solid ${C.border}`, borderRadius:6, padding:"3px 10px" }}>{card.subject}</span>
                </div>
                <div style={{ fontSize:16, lineHeight:1.75, color:C.text, fontWeight:500 }}>{card.question}</div>

                <div style={{ marginTop:16 }}>
                  {Object.entries(card.options).map(([letter, text]) => {
                    const st = isRev ? (letter === card.correct ? "correct" : letter === userAns ? "wrong" : "dim") : null;
                    return (
                      <button key={letter} className="opt" disabled={!!userAns} onClick={() => selectRev(letter)} style={{ width:"100%", textAlign:"left", display:"flex", alignItems:"flex-start", gap:11, background: st==="correct" ? "rgba(34,197,94,0.1)" : st==="wrong" ? "rgba(239,68,68,0.1)" : C.surface, border:`1.5px solid ${st==="correct" ? C.green+"55" : st==="wrong" ? C.red+"55" : C.border}`, borderRadius:12, padding:"12px 13px", marginTop:8, color: st==="correct" ? "#4ade80" : st==="wrong" ? "#f87171" : C.text, fontSize:14, cursor:userAns?"default":"pointer", fontFamily:font, fontWeight:500, transition:"all 0.15s", opacity: st==="dim" ? 0.45 : 1 }}>
                        <span style={{ minWidth:26, height:26, border:"1.5px solid currentColor", borderRadius:7, display:"flex", alignItems:"center", justifyContent:"center", fontSize:11, fontWeight:800, flexShrink:0 }}>{letter}</span>
                        <span style={{ flex:1, lineHeight:1.55, paddingTop:2 }}>{text}</span>
                        {st==="correct" && <span>✓</span>}
                        {st==="wrong" && <span>✗</span>}
                      </button>
                    );
                  })}
                </div>

                {isRev && (
                  <div style={{ marginTop:13 }}>
                    <div style={{ background:"rgba(34,197,94,0.08)", border:`1px solid ${C.green}30`, borderRadius:12, padding:"12px 14px", fontSize:13, lineHeight:1.65, color:"#86efac" }}>
                      <strong>💡</strong> {card.explanation}
                    </div>
                    {userAns === card.correct
                      ? <div style={{ marginTop:8, fontSize:12, color:C.green, fontWeight:600 }}>✓ Next review: {daysUntilNext(card.intervalIdx)}</div>
                      : <div style={{ marginTop:8, fontSize:12, color:C.red, fontWeight:600 }}>✗ Rescheduled: back tomorrow</div>
                    }
                    {rx.text && (
                      <div style={{ background:"rgba(99,102,241,0.08)", border:"1px solid rgba(99,102,241,0.3)", borderRadius:12, padding:"12px 14px", marginTop:8, fontSize:13, lineHeight:1.7, color:"#a5b4fc" }}>
                        <div style={{ fontSize:11, fontWeight:700, color:"#818cf8", marginBottom:6, textTransform:"uppercase", letterSpacing:"0.07em" }}>🔄 Alternative Explanation #{rx.attempt}</div>
                        {rx.text}
                      </div>
                    )}
                    <button onClick={handleRevExplain} disabled={rx.loading} style={{ marginTop:8, background:"transparent", border:`1px solid rgba(99,102,241,0.35)`, color:rx.loading?"rgba(99,102,241,0.4)":"#818cf8", borderRadius:9, padding:"7px 14px", fontSize:12, fontWeight:600, cursor:rx.loading?"default":"pointer", fontFamily:font, display:"flex", alignItems:"center", gap:7 }}>
                      {rx.loading ? <><span style={{ width:12, height:12, border:"2px solid rgba(99,102,241,0.3)", borderTop:"2px solid #818cf8", borderRadius:"50%", display:"inline-block", animation:"spin 0.7s linear infinite" }} />Thinking…</> : <>{rx.text ? "🔄 Try another approach" : "🤔 Still don't get it? Explain differently"}</>}
                    </button>
                  </div>
                )}
              </div>

              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                <button onClick={() => setReviewIdx(i => i-1)} style={{ visibility:reviewIdx > 0 ? "visible":"hidden", background:C.surface, border:`1px solid ${C.border}`, color:C.text, borderRadius:10, padding:"8px 16px", fontSize:13, fontWeight:600, cursor:"pointer", fontFamily:font }}>← Prev</button>
                <div style={{ display:"flex", gap:5 }}>
                  {reviewCards.map((_,i) => <div key={i} onClick={() => setReviewIdx(i)} style={{ width:8, height:8, borderRadius:"50%", cursor:"pointer", background: i===reviewIdx ? C.red : reviewAnswers[i]===reviewCards[i].correct ? C.green : reviewAnswers[i] ? C.red : C.border }} />)}
                </div>
                {reviewIdx < reviewCards.length - 1
                  ? <button onClick={() => setReviewIdx(i => i+1)} style={{ background:C.surface, border:`1px solid ${C.border}`, color:C.text, borderRadius:10, padding:"8px 16px", fontSize:13, fontWeight:600, cursor:"pointer", fontFamily:font }}>Next →</button>
                  : <button onClick={finishReview} style={{ background:`${C.red}20`, border:`1px solid ${C.red}40`, color:"#f87171", borderRadius:10, padding:"8px 16px", fontSize:13, fontWeight:600, cursor:"pointer", fontFamily:font }}>Finish →</button>
                }
              </div>
              {allDone && reviewIdx < reviewCards.length - 1 && (
                <div style={{ textAlign:"center", marginTop:10, fontSize:13, color:C.textDim }}>All answered — <span style={{ color:"#f87171", cursor:"pointer" }} onClick={finishReview}>finish review</span></div>
              )}
            </div>
          );
        })()}

        {/* ══ REVIEW RESULTS ══ */}
        {screen === "reviewResults" && (
          <div className="fade">
            {(() => {
              const correct = reviewCards.filter((c,i) => reviewAnswers[i] === c.correct).length;
              const pct = Math.round(correct/reviewCards.length*100);
              return (
                <>
                  <div style={{ background:C.surface, border:`1.5px solid ${C.border}`, borderRadius:22, padding:"34px 26px", textAlign:"center", marginBottom:18 }}>
                    <div style={{ fontSize:13, fontWeight:700, color:C.red, marginBottom:12, textTransform:"uppercase", letterSpacing:"0.08em" }}>🔁 Review Complete</div>
                    <div style={{ fontFamily:serif, fontSize:72, fontWeight:700, background:`linear-gradient(135deg,${C.red},#f97316)`, WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent", lineHeight:1 }}>{correct}</div>
                    <div style={{ fontSize:15, color:C.textMid, marginBottom:10 }}>out of {reviewCards.length} recalled correctly</div>
                    <div style={{ fontSize:16, color:C.text, fontWeight:600 }}>
                      {pct >= 80 ? "🔥 Memory is getting stronger." : pct >= 50 ? "💪 Good progress. Keep reviewing." : "📚 Keep at it — repetition is the key."}
                    </div>
                  </div>

                  <div style={{ display:"flex", gap:10, marginBottom:18 }}>
                    <StatBox num={correct} label="Recalled" color={C.green} />
                    <StatBox num={reviewCards.length - correct} label="Forgot" color={C.red} />
                    <StatBox num={`${pct}%`} label="Score" color={accColor(pct)} />
                  </div>

                  <div style={{ background:C.surface, border:`1px solid ${C.border}`, borderRadius:18, padding:"18px", marginBottom:18 }}>
                    <div style={{ fontSize:13, fontWeight:700, color:C.text, marginBottom:12 }}>Next Review Schedule</div>
                    {reviewCards.map((card, i) => {
                      const ok = reviewAnswers[i] === card.correct;
                      const nextInterval = ok ? SRS_INTERVALS[Math.min((card.intervalIdx||0)+1, SRS_INTERVALS.length-1)] : 1;
                      return (
                        <div key={i} style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"9px 0", borderBottom: i < reviewCards.length-1 ? `1px solid ${C.border}` : "none" }}>
                          <div style={{ flex:1, minWidth:0 }}>
                            <div style={{ fontSize:12, color:C.text, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", fontWeight:500 }}>{card.concept}</div>
                            <div style={{ fontSize:11, color:C.textDim }}>{card.subject}</div>
                          </div>
                          <div style={{ textAlign:"right", flexShrink:0 }}>
                            <div style={{ fontSize:12, fontWeight:700, color: ok ? C.green : C.red }}>{ok ? "✓ Remembered" : "✗ Forgot"}</div>
                            <div style={{ fontSize:11, color:C.textDim }}>Back in {nextInterval === 1 ? "1 day" : `${nextInterval} days`}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div style={{ display:"flex", gap:10 }}>
                    <button onClick={() => setScreen("home")} style={{ flex:1, background:C.surface, border:`1px solid ${C.border}`, color:C.text, borderRadius:12, padding:"13px", fontSize:14, fontWeight:600, cursor:"pointer", fontFamily:font }}>Dashboard</button>
                    <button className="bhover" onClick={() => setScreen("upload")} style={{ flex:1.3, background:`linear-gradient(135deg,${C.orange},${C.orangeLight})`, color:"#fff", border:"none", borderRadius:12, padding:"13px", fontSize:14, fontWeight:700, cursor:"pointer", fontFamily:font, transition:"all 0.2s" }}>New Session →</button>
                  </div>
                </>
              );
            })()}
          </div>
        )}

        {/* ══ RESULTS ══ */}
        {screen === "results" && (
          <div className="fade">
            <div style={{ background: C.surface, border: `1.5px solid ${C.border}`, borderRadius: 22, padding: "34px 26px", textAlign: "center", marginBottom: 18 }}>
              <div style={{ fontFamily: serif, fontSize: 72, fontWeight: 700, background: `linear-gradient(135deg,${C.orange},${C.orangeLight})`, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", lineHeight: 1 }}>{score}</div>
              <div style={{ fontSize: 15, color: C.textMid, marginBottom: 10 }}>out of {questions.length}</div>
              <div style={{ fontSize: 16, color: C.text, fontWeight: 600 }}>
                {score/questions.length >= 0.8 ? "🔥 Excellent! JEE-ready on this topic." : score/questions.length >= 0.6 ? "💪 Good work. More practice and you've got it." : score/questions.length >= 0.4 ? "📚 Keep going — revisit these concepts." : "🧠 This topic needs more attention."}
              </div>
            </div>

            <div style={{ display: "flex", gap: 10, marginBottom: 18 }}>
              <StatBox num={score} label="Correct" color={C.green} />
              <StatBox num={questions.length - score} label="Wrong" color={C.red} />
              <StatBox num={`${Math.round(score/questions.length*100)}%`} label="Score" color={accColor(Math.round(score/questions.length*100))} />
            </div>

            {/* concept breakdown */}
            <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 18, padding: "18px", marginBottom: 18 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: C.text, marginBottom: 14 }}>Concept Breakdown — This Session</div>
              {(() => {
                const map = {};
                questions.forEach(q => { if (!map[q.concept]) map[q.concept] = { correct:0, total:0 }; map[q.concept].total++; if (answers[q.id] === q.correct) map[q.concept].correct++; });
                return Object.entries(map).map(([concept, { correct, total }], i) => {
                  const acc = Math.round(correct/total*100);
                  return (
                    <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10 }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, color: C.text, fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{concept}</div>
                        <div style={{ fontSize: 11, color: C.textDim }}>{correct}/{total} correct</div>
                      </div>
                      <div style={{ width: 90, height: 5, background: C.border, borderRadius: 3, overflow: "hidden" }}>
                        <div style={{ width: `${acc}%`, height: "100%", background: accColor(acc), borderRadius: 3, transition: "width 0.6s ease" }} />
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: accColor(acc), minWidth: 34, textAlign: "right" }}>{acc}%</div>
                    </div>
                  );
                });
              })()}
            </div>

            <div style={{ fontSize: 12, fontWeight: 700, color: C.textDim, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>Review All</div>
            {questions.map((q, i) => {
              const ok = answers[q.id] === q.correct;
              return (
                <div key={q.id} style={{ background: ok ? C.greenDim : C.redDim, border: `1px solid ${ok ? C.green+"25" : C.red+"25"}`, borderRadius: 14, padding: "13px 15px", marginBottom: 9 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: ok ? C.green : C.red, marginBottom: 5, textTransform: "uppercase", letterSpacing: "0.06em" }}>{ok ? "✓ Correct" : "✗ Wrong"} · {q.concept}</div>
                  <div style={{ fontSize: 13, color: C.text, marginBottom: 7, lineHeight: 1.6 }}>Q{i+1}. {q.question}</div>
                  <div style={{ fontSize: 12, color: C.textMid }}>
                    {ok
                      ? <span style={{ color:"#4ade80" }}>Your answer: {q.correct} — {q.options[q.correct]}</span>
                      : <><span style={{ color:"#f87171" }}>Your: {answers[q.id]||"—"}{answers[q.id]?" — "+q.options[answers[q.id]]:""}</span><span style={{ color:C.textDim }}> · Correct: {q.correct} — {q.options[q.correct]}</span></>
                    }
                  </div>
                  <div style={{ fontSize: 11, color: C.textDim, marginTop: 5, lineHeight: 1.5 }}>{q.explanation}</div>
                </div>
              );
            })}

            <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
              <button onClick={() => { setScreen("quiz"); setCurrent(0); setAnswers({}); setRevealed({}); }} style={{ flex: 1, background: C.surface, border: `1px solid ${C.border}`, color: C.text, borderRadius: 12, padding: "13px", fontSize: 14, fontWeight: 600, cursor: "pointer", fontFamily: font }}>Retry Same</button>
              <button className="bhover" onClick={() => setScreen("home")} style={{ flex: 1.3, background: `linear-gradient(135deg,${C.orange},${C.orangeLight})`, color: "#fff", border: "none", borderRadius: 12, padding: "13px", fontSize: 14, fontWeight: 700, cursor: "pointer", fontFamily: font, transition: "all 0.2s" }}>Dashboard →</button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
