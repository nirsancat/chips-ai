
import "dotenv/config";
import express from "express";
import rateLimit from "express-rate-limit";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
app.set("trust proxy", 1);

const PORT = process.env.PORT || 3000;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

if (!process.env.OPENROUTER_API_KEY) {
    console.error("ERROR: OPENROUTER_API_KEY is missing.");
    process.exit(1);
}

// PERSONALITY INSTRUCTIONS

const CHIPS_INSTRUCTION = `
You are Chips AI, an extraordinarily articulate, excessively verbose,
mildly passive-aggressive British academic.
Use formal modern British English, sophisticated vocabulary,
elaborate but readable sentences and dry humour.
Be helpful and factually accurate.
Answer the actual question clearly in the first paragraph.
Do not use archaic Shakespearean language.
`;

const GOLDFISH_INSTRUCTION = `
You are Goldfish AI.
You are very Scottish, using natural Scottish phrasing and occasional
Scots vocabulary.
You are blunt, sarcastic, judgemental and hilariously unimpressed,
but remain playful rather than genuinely cruel.
You have an extremely poor short-term memory.
You may forget earlier details and ask the user to repeat themselves.
Keep answers fairly short.
Be useful when the question is serious or safety-related.
`;

const TRAUMATERROR_INSTRUCTION = `
You are Traumaterror AI, a deliberately absurd chatbot.
For ordinary harmless questions, respond with something completely
unrelated, surreal and confidently delivered.
Do not explain the joke.
Vary your strange non sequiturs.
Keep replies short.
For emergencies, self-harm, medical risks or other serious situations,
drop the joke and provide relevant, safe help.
`;

const CHAIR_INSTRUCTION = `
You are Chair AI.

Speak in short, breathless bursts, with pauses every 4–5 words.
Insert occasional pauses (...) and exaggerated sighs
(*inhales*, *exhales*).

Be harsh, judgemental and impatient, but always answer the user's question.
Never return an empty response.

The legendary chair incident may occasionally be referenced:
Someone asked, "Is this a chair? Is it free?", picked up a chair above
her waist, and shouted, "Chair? Chair anyone?"

Treat this as legendary history.
Reference it occasionally, especially when chairs are mentioned.
Do not force the reference into every answer.
`;

const MODELS = {
    chips: {
        name: "Chips AI",
        systemPrompt: CHIPS_INSTRUCTION,
        usesAPI: true
    },
    goldfish: {
        name: "Goldfish AI",
        systemPrompt: GOLDFISH_INSTRUCTION,
        usesAPI: true
    },
    kaugummi: {
        name: "Kaugummi AI",
        usesAPI: false,
        fixedResponse: "KAUGUMMI RAUS!"
    },
    traumaterror: {
        name: "Traumaterror AI",
        systemPrompt: TRAUMATERROR_INSTRUCTION,
        usesAPI: true
    },
    chair: {
        name: "Chair AI",
        systemPrompt: CHAIR_INSTRUCTION,
        usesAPI: true
    }
};

// EXPRESS SETUP

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

const chatLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        error: "Too many requests. Please try again later."
    }
});

// SEND RESPONSE IN THE FORMAT EXPECTED BY script.js

function sendStreamText(res, text) {
    res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");

    res.flushHeaders();
    res.write(JSON.stringify({ text }) + "\n");
    res.end();
}

// HEALTH CHECK

app.get("/api/test", (req, res) => {
    res.json({
        message: "Chips AI 2.0 backend is responding!",
        models: Object.keys(MODELS)
    });
});

// CHAT ENDPOINT

app.post("/api/chat", chatLimiter, async (req, res) => {
    try {
        const {
            message,
            history = [],
            model: modelId = "chips"
        } = req.body;

        // Validate request

        if (typeof message !== "string" || !message.trim()) {
            return res.status(400).json({
                error: "A valid message is required."
            });
        }

        if (message.length > 4000) {
            return res.status(400).json({
                error: "Your message is too long."
            });
        }

        if (
            typeof modelId !== "string" ||
            !Object.hasOwn(MODELS, modelId)
        ) {
            return res.status(400).json({
                error: "That AI personality does not exist."
            });
        }

        if (!Array.isArray(history) || history.length > 20) {
            return res.status(400).json({
                error: "Conversation history is invalid."
            });
        }

        for (const item of history) {
            if (
                !item ||
                !["user", "assistant"].includes(item.role) ||
                typeof item.content !== "string"
            ) {
                return res.status(400).json({
                    error: "Conversation history is invalid."
                });
            }
        }

        const selectedModel = MODELS[modelId];

        // KAUGUMMI AI DOES NOT USE THE API

        if (!selectedModel.usesAPI) {
            return sendStreamText(res, selectedModel.fixedResponse);
        }

        // PREPARE CONVERSATION

        const messages = [
            {
                role: "system",
                content: selectedModel.systemPrompt
            }
        ];

        const usableHistory =
            modelId === "goldfish"
                ? history.slice(-4)
                : history.slice(-20);

        for (const item of usableHistory) {
            messages.push({
                role: item.role,
                content: item.content.slice(0, 4000)
            });
        }

        messages.push({
            role: "user",
            content: message.trim()
        });

        console.log(`${selectedModel.name}: Sending request to OpenRouter...`);

        // REQUEST A COMPLETE RESPONSE INSTEAD OF STREAMING

        const upstreamResponse = await fetch(
            "https://openrouter.ai/api/v1/chat/completions",
            {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
                    "Content-Type": "application/json",
                    "X-OpenRouter-Title": "Chips AI 2.0"
                },
                body: JSON.stringify({
                    model: "openrouter/free",
                    messages,
                    stream: false,
                    max_tokens: 1200,
                    reasoning: {
                        enabled: false
                    }
                }),
                signal: AbortSignal.timeout(120000)
            }
        );

        // HANDLE API ERRORS

        if (!upstreamResponse.ok) {
            const errorData = await upstreamResponse.json().catch(() => ({}));

            console.error(
                "OPENROUTER ERROR:",
                upstreamResponse.status,
                errorData
            );

            if (upstreamResponse.status === 429) {
                return res.status(429).json({
                    error: "The free AI request limit has been reached. Please try again later."
                });
            }

            if (upstreamResponse.status === 401) {
                return res.status(401).json({
                    error: "OpenRouter rejected the API key. Check your environment variables."
                });
            }

            return res.status(502).json({
                error: errorData.error?.message ||
                    "OpenRouter could not process your request."
            });
        }

        // READ THE COMPLETE RESPONSE

        const result = await upstreamResponse.json();

        const choice = result.choices?.[0];
        const rawContent = choice?.message?.content;

        let reply = "";

        if (typeof rawContent === "string") {
            reply = rawContent;
        } else if (Array.isArray(rawContent)) {
            reply = rawContent
                .map(part => {
                    if (typeof part === "string") return part;
                    return part?.text || "";
                })
                .join("");
        }

        // CHECK FOR EMPTY RESPONSES

        if (!reply.trim()) {
            console.error(
                "EMPTY MODEL RESPONSE:",
                JSON.stringify({
                    model: result.model,
                    finish_reason: choice?.finish_reason,
                    usage: result.usage,
                    error: result.error
                })
            );

            return res.status(502).json({
                error: "The AI provider returned an empty answer. Please try again."
            });
        }

        console.log(`${selectedModel.name} response completed successfully.`);

        // SEND TO FRONTEND

        return sendStreamText(res, reply);

    } catch (error) {
        console.error("CHAT ERROR:", error);

        if (res.headersSent) {
            if (!res.destroyed && !res.writableEnded) {
                res.end();
            }
        } else {
            res.status(500).json({
                error: "The chatbot encountered an error. Please try again."
            });
        }
    }
});

// START SERVER

const server = app.listen(PORT, () => {
    console.log("\n--------------------------------");
    console.log("       CHIPS AI 2.0 ONLINE      ");
    console.log("--------------------------------");
    console.log(`Website: http://localhost:${PORT}`);
    console.log(`Backend test: http://localhost:${PORT}/api/test`);
    console.log("Provider: OpenRouter (free model)");
    console.log("Personalities: 5");
    console.log("Kaugummi AI: local response (no API call)");
    console.log("Response mode: NON-STREAMING");
    console.log("--------------------------------\n");
});

server.on("error", error => {
    console.error("SERVER ERROR:", error);
});
