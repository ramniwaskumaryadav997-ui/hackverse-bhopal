import "dotenv/config";
import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { GoogleGenAI } from "@google/genai";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
const port = Number(process.env.PORT) || 3000;
const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const apiKey = process.env.GEMINI_API_KEY;
const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;
const categories = ["Electricity", "Water", "Internet", "Cleanliness", "Infrastructure"];
const __dirname = path.dirname(fileURLToPath(import.meta.url));

app.disable("x-powered-by");
app.use(helmet());
app.use(express.json({ limit: "20kb" }));
app.use("/api", rateLimit({
  windowMs: 60_000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many requests. Please wait a minute and try again." }
}));

function text(value, maxLength) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function requireText(value, label, maxLength) {
  const result = typeof value === "string" ? value.trim() : "";
  if (!result) {
    const error = new Error(`${label} is required.`);
    error.status = 400;
    throw error;
  }
  if (result.length > maxLength) {
    const error = new Error(`${label} must be ${maxLength} characters or fewer.`);
    error.status = 400;
    throw error;
  }
  return result;
}

function requireGemini() {
  if (!ai) {
    const error = new Error("Gemini is not configured. Add GEMINI_API_KEY to your .env file and restart the server.");
    error.status = 503;
    throw error;
  }
}

async function generate(contents, config) {
  requireGemini();
  let result;
  try {
    result = await ai.models.generateContent({ model, contents, config });
  } catch (error) {
    const failure = new Error("The AI service is temporarily unavailable. Please try again shortly.");
    failure.status = 502;
    failure.cause = error;
    throw failure;
  }
  const answer = result.text?.trim();
  if (!answer) {
    const error = new Error("Gemini returned an empty response. Please try again.");
    error.status = 502;
    throw error;
  }
  return answer;
}

async function generateJson(contents, schema) {
  const answer = await generate(contents, {
    responseMimeType: "application/json",
    responseSchema: schema,
    temperature: 0.4
  });
  try {
    return JSON.parse(answer);
  } catch {
    const error = new Error("Gemini returned an unreadable response. Please try again.");
    error.status = 502;
    throw error;
  }
}

app.post("/api/chat", async (req, res, next) => {
  try {
    const message = requireText(req.body?.message, "Your question", 2000);
    const language = req.body?.language === "Hindi" ? "Hindi" : "English";
    const history = Array.isArray(req.body?.history)
      ? req.body.history.slice(-8).filter((turn) =>
        ["user", "model"].includes(turn?.role) && typeof turn?.text === "string"
      ).map((turn) => ({ role: turn.role, parts: [{ text: turn.text.slice(0, 2000) }] }))
      : [];
    const reply = await generate([
      ...history,
      { role: "user", parts: [{ text: message }] }
    ], {
      systemInstruction: `You are CampusSathi, a warm and clear academic study assistant for college students. Answer accurately, explain concepts step by step when useful, and say when you are unsure. Reply in ${language}.`
    });
    res.json({ reply });
  } catch (error) {
    next(error);
  }
});

app.post("/api/complaints/analyze", async (req, res, next) => {
  try {
    const title = requireText(req.body?.title, "A short title", 100);
    const description = requireText(req.body?.description, "A complaint description", 1200);
    const selectedCategory = categories.includes(req.body?.category) ? req.body.category : "Auto-detect";
    const result = await generateJson(
      `Analyze this campus facilities complaint. Choose exactly one category from ${categories.join(", ")}. Choose priority Low, Medium, or High based on urgency and safety. Suggest a short, practical next step for campus staff. Do not invent details. If a category was selected, use it as a hint but choose the best fit. Return concise, student-friendly results.\nSelected category: ${selectedCategory}\nTitle: ${title}\nDescription: ${description}`,
      {
        type: "OBJECT",
        properties: {
          category: { type: "STRING", enum: categories },
          priority: { type: "STRING", enum: ["Low", "Medium", "High"] },
          summary: { type: "STRING" },
          suggestedSolution: { type: "STRING" }
        },
        required: ["category", "priority", "summary", "suggestedSolution"]
      }
    );
    if (!categories.includes(result.category) || !["Low", "Medium", "High"].includes(result.priority)) {
      const error = new Error("Gemini returned an invalid complaint analysis. Please try again.");
      error.status = 502;
      throw error;
    }
    res.json({
      category: result.category,
      priority: result.priority,
      summary: text(result.summary, 240),
      suggestedSolution: text(result.suggestedSolution, 500)
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/notes", async (req, res, next) => {
  try {
    const subject = typeof req.body?.subject === "string"
      ? requireText(req.body.subject, "A subject", 120)
      : "General";
    const topic = requireText(req.body?.topic, "A subject or topic", 180);
    const level = text(req.body?.level, 80) || "College";
    const result = await generateJson(
      `Create accurate, revision-friendly study notes in simple English for a ${level} student studying ${subject}, about the topic: ${topic}. Keep notes structured with a short introduction, key concepts, and a concise recap. Include 5 important exam questions, mixing conceptual and application questions. Return the notes as markdown and questions as an array of strings.`,
      {
        type: "OBJECT",
        properties: {
          title: { type: "STRING" },
          notes: { type: "STRING" },
          questions: { type: "ARRAY", items: { type: "STRING" } }
        },
        required: ["title", "notes", "questions"]
      }
    );
    res.json({ title: text(result.title, 180) || `${subject}: ${topic}`, notes: text(result.notes, 9000), questions: result.questions.slice(0, 8).map((question) => text(question, 300)) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/career", async (req, res, next) => {
  try {
    const interests = requireText(req.body?.interests, "Your interests", 600);
    const skills = requireText(req.body?.skills, "Your skills", 600);
    const goals = text(req.body?.goals, 600) || "Explore suitable options";
    const result = await generateJson(
      `Give personalized, realistic early-career guidance to a college student. Base recommendations on their interests, skills, and goals. Do not promise outcomes. Provide 3 career paths with why they fit and a first step, followed by a practical 4-stage learning roadmap with one or two actions per stage. Keep the language encouraging and specific.\nInterests: ${interests}\nSkills: ${skills}\nGoals: ${goals}`,
      {
        type: "OBJECT",
        properties: {
          introduction: { type: "STRING" },
          paths: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                title: { type: "STRING" },
                fit: { type: "STRING" },
                firstStep: { type: "STRING" }
              },
              required: ["title", "fit", "firstStep"]
            }
          },
          roadmap: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                stage: { type: "STRING" },
                actions: { type: "ARRAY", items: { type: "STRING" } }
              },
              required: ["stage", "actions"]
            }
          }
        },
        required: ["introduction", "paths", "roadmap"]
      }
    );
    res.json({
      introduction: text(result.introduction, 700),
      paths: result.paths.slice(0, 3),
      roadmap: result.roadmap.slice(0, 4)
    });
  } catch (error) {
    next(error);
  }
});

app.use(express.static(path.join(__dirname, "public")));
app.use((req, res, next) => {
  if (req.path.startsWith("/api/")) {
    res.status(404).json({ error: "API endpoint not found." });
    return;
  }
  next();
});

app.use((error, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  const status = Number.isInteger(error.status) ? error.status : 502;
  if (status >= 500) console.error("Request failed:", error.cause?.message || error.message);
  res.status(status).json({
    error: status === 502 && !error.status
      ? "The AI service is temporarily unavailable. Please try again shortly."
      : error.message
  });
});

export { app };

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  app.listen(port, () => {
    console.log(`CampusSathi AI is running at http://localhost:${port}`);
    if (!apiKey) console.warn("Gemini is not configured. Set GEMINI_API_KEY in .env to enable AI features.");
  });
}
