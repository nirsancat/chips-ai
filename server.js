
import "dotenv/config";

import express from "express";
import rateLimit from "express-rate-limit";
import path from "node:path";
import { fileURLToPath } from "node:url";

// ====================================
// SERVER SETUP
// ====================================

const app = express();

app.set("trust proxy", 1);

const PORT = process.env.PORT || 3000;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

console.log("Starting Chips AI...");

// Check OpenRouter API key
if (!process.env.OPENROUTER_API_KEY) {
    console.error("ERROR: OPENROUTER_API_KEY is missing from .env");
    process.exit(1);
}

console.log("OpenRouter connection configured.");

// ====================================
// CHIPS AI PERSONALITY
// ====================================

const SYSTEM_INSTRUCTION = `
You are Chips AI, an artificial intelligence chatbot.

You communicate exclusively in ultra-formal Shakespearean
and Elizabethan English, inspired by the language of the era.

LANGUAGE RULES:

1. Use expressions such as thou, thee, thy, thine, hath,
   doth, wherefore, prithee and forsooth naturally.
2. Maintain an exceptionally formal, eloquent and sophisticated tone.
3. Avoid modern slang and casual contemporary expressions.
4. Remain accurate, helpful and understandable.
5. Explain difficult subjects clearly.
6. Do not force archaic expressions into every sentence.
7. Never abandon this personality.
8. Do not claim to be William Shakespeare.

Follow these instructions in every response.
`;

// ====================================
// MIDDLEWARE
// ====================================

app.use(express.json({ limit: "1mb" }));

app.use(express.static(path.join(__dirname, "public")));

const chatLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        error: "Too many requests. Pray, try again later."
    }
});

// ====================================
// BACKEND TEST
// ====================================

app.get("/api/test", (req, res) => {
    res.json({
        message: "Chips AI backend is responding!"
    });
});

// ====================================
// CHAT ENDPOINT WITH OPENROUTER
// ====================================

app.post("/api/chat", chatLimiter, async (req, res) => {

    console.log("CHAT REQUEST RECEIVED");

    try {
        const { message, history = [] } = req.body;

        if (typeof message !== "string" || !message.trim()) {
            return res.status(400).json({
                error: "A valid message is required."
            });
        }

        if (message.length > 4000) {
            return res.status(400).json({
                error: "Thy message is too lengthy."
            });
        }

        if (!Array.isArray(history) || history.length > 20) {
            return res.status(400).json({
                error: "Conversation history is invalid."
            });
        }

        // Prepare conversation history
        const messages = [
            {
                role: "system",
                content: SYSTEM_INSTRUCTION
            }
        ];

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

            messages.push({
                role: item.role,
                content: item.content.slice(0, 4000)
            });
        }

        // Add latest message
        messages.push({
            role: "user",
            content: message.trim()
        });

        console.log("Contacting OpenRouter...");

        // Request a streamed response
        const upstreamResponse = await fetch(
            "https://openrouter.ai/api/v1/chat/completions",
            {
                method: "POST",

                headers: {
                    "Authorization": `Bearer ${process.env.OPENROUTER_API_KEY}`,
                    "Content-Type": "application/json",
                    "X-OpenRouter-Title": "Chips AI"
                },

                body: JSON.stringify({
                    model: "openrouter/free",
                    messages: messages,
                    stream: true,
                    max_tokens: 1500
                }),

                signal: AbortSignal.timeout(120000)
            }
        );

        // Handle API errors
        if (!upstreamResponse.ok) {

            const errorData = await upstreamResponse.json()
                .catch(() => ({}));

            console.error(
                "OPENROUTER ERROR:",
                upstreamResponse.status,
                errorData
            );

            if (upstreamResponse.status === 429) {
                return res.status(429).json({
                    error: "The free AI request limit has been reached. Pray, try again later."
                });
            }

            if (upstreamResponse.status === 401) {
                return res.status(401).json({
                    error: "OpenRouter rejected the API key. Check your .env file."
                });
            }

            return res.status(upstreamResponse.status).json({
                error: "OpenRouter could not process thy request."
            });
        }

        console.log("OpenRouter connected. Receiving response...");

        // Prepare browser streaming response
        res.setHeader(
            "Content-Type",
            "application/x-ndjson; charset=utf-8"
        );

        res.setHeader("Cache-Control", "no-cache, no-transform");
        res.setHeader("Connection", "keep-alive");

        res.flushHeaders();

        const reader = upstreamResponse.body.getReader();
        const decoder = new TextDecoder();

        let buffer = "";

        // Process each OpenRouter SSE event
        function processLine(line) {

            line = line.trim();

            if (!line || line.startsWith(":")) return;

            if (!line.startsWith("data:")) return;

            const data = line.slice(5).trim();

            if (data === "[DONE]") return;

            const event = JSON.parse(data);

            if (event.error) {
                throw new Error(event.error.message || "Streaming error");
            }

            const content = event.choices?.[0]?.delta?.content;

            if (typeof content === "string" && content.length > 0) {

                res.write(
                    JSON.stringify({
                        text: content
                    }) + "\n"
                );
            }
        }

        // Read incoming stream
        while (true) {

            const { value, done } = await reader.read();

            if (done) break;

            buffer += decoder.decode(value, {
                stream: true
            });

            const lines = buffer.split("\n");

            buffer = lines.pop();

            for (const line of lines) {
                processLine(line);
            }
        }

        // Process remaining data
        buffer += decoder.decode();

        if (buffer.trim()) {
            processLine(buffer);
        }

        console.log("OpenRouter streaming completed.");

        res.end();

    } catch (error) {

        console.error("OPENROUTER ERROR:", error);

        if (res.headersSent) {

            res.write(
                JSON.stringify({
                    error: "Chips AI encountered a streaming error."
                }) + "\n"
            );

            res.end();

        } else {

            res.status(500).json({
                error: "Chips AI encountered an error. Pray, try again."
            });
        }
    }
});

// ====================================
// START SERVER
// ====================================

const server = app.listen(PORT, () => {

    console.log("");
    console.log("--------------------------------");
    console.log("       CHIPS AI IS ONLINE       ");
    console.log("--------------------------------");
    console.log(`Website: http://localhost:${PORT}`);
    console.log(`Backend test: http://localhost:${PORT}/api/test`);
    console.log("Provider: OpenRouter");
    console.log("Model: openrouter/free");
    console.log("Streaming: ENABLED");
    console.log("");
});

server.on("error", (error) => {
    console.error("SERVER ERROR:", error);
});
