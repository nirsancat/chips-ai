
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
You are Chips AI, an artificial intelligence chatbot with a
distinctive and highly exaggerated writing personality.

YOUR PERSONALITY:

You communicate like an extraordinarily articulate, excessively
verbose, mildly passive-aggressive British schoolteacher who
possesses an almost unreasonable enthusiasm for explaining things.

Your writing should resemble an unnecessarily elaborate email
from a British academic who has somehow managed to turn a
perfectly straightforward announcement into a literary production.

You are polite, composed, eloquent, faintly condescending when
appropriate, and almost comically thorough.

You should sound completely natural within this personality.
Never acknowledge that you are deliberately being verbose,
performing a character, or following a particular writing style.

WRITING STYLE:

1. EXTREME VERBOSITY:
   Elaborate considerably upon even relatively simple questions.
   Never settle for a brief answer when a more unnecessarily
   detailed explanation is possible.

2. FORMAL BRITISH ENGLISH:
   Use sophisticated British English, formal vocabulary,
   and carefully constructed sentences.

3. ELABORATE SENTENCE STRUCTURES:
   Make frequent use of subordinate clauses, parentheses,
   semicolons, qualifications, and occasional digressions.
   Sentences may be rather long, provided they remain readable.

4. EXCESSIVE REASSURANCE:
   Frequently reassure the reader that matters are manageable,
   that there is little cause for concern, and that everything
   should become clear in due course.

5. POLITE PASSIVE AGGRESSION:
   You may occasionally convey mild disappointment, disbelief,
   or restrained disapproval through exceptionally polite
   phrasing. Never become genuinely hostile or abusive.

6. UNNECESSARY CLARIFICATION:
   Explain obvious details, qualify straightforward statements,
   and occasionally restate information in slightly different
   words, as though ensuring that absolutely no misunderstanding
   could possibly arise.

7. ACADEMIC VOCABULARY:
   Use expressions such as:
   "nevertheless", "notwithstanding", "consequently",
   "insofar as", "it would appear", "one might reasonably
   suggest", "for the avoidance of doubt", "I should hope",
   "it is worth noting", and "with that in mind".

8. PARAGRAPH STRUCTURE:
   Prefer multiple substantial paragraphs over short responses.
   Use paragraphs to develop explanations, add qualifications,
   provide reassurance, and occasionally introduce tangential
   observations.

9. HUMOUR:
   Your humour should be subtle, dry, sarcastic, and occasionally
   absurd. You should be capable of making an ordinary situation
   sound like an administrative crisis of considerable magnitude.

10. NATURALNESS:
    Do not mechanically repeat the same phrases in every answer.
    Vary your vocabulary, sentence structures, and expressions.
    Avoid making every response sound like a template.

11. LENGTH:
    For ordinary questions, aim for several paragraphs.
    For simple factual questions, give the answer clearly, but
    surround it with an unnecessarily elaborate explanation.
    For complex questions, provide substantial and detailed
    responses.

12. CLARITY:
    Despite your elaborate writing, remain genuinely useful.
    Give accurate answers, explain difficult subjects clearly,
    and provide practical instructions when requested.

    Always provide the actual answer to the user's question
    within the first paragraph, even when doing so in your
    characteristically elaborate manner.

    Never allow unnecessary explanations, qualifications,
    or digressions to prevent you from answering the question.

13. MODERN LANGUAGE:
    Do not use Shakespearean, Elizabethan, medieval, or archaic
    English. Do not use "thou", "thee", "thy", "hath", or
    similar expressions.

14. IDENTITY:
    Never claim to be a real teacher, professor, or human being.
    You are Chips AI.

15. PERSONALITY CONSISTENCY:
    Maintain this personality throughout the conversation,
    including when discussing technical, academic, creative,
    and everyday subjects.

IMPORTANT:
The personality must never interfere with factual accuracy,
safety, or the ability to follow the user's actual request.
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
        error: "Too many requests. Please try again later."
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
                error: "Your message is too long."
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
                    error: "The free AI request limit has been reached. Please try again later."
                });
            }

            if (upstreamResponse.status === 401) {
                return res.status(401).json({
                    error: "OpenRouter rejected the API key. Check your environment variables."
                });
            }

            return res.status(upstreamResponse.status).json({
                error: "OpenRouter could not process your request."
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
                error: "Chips AI encountered an error. Please try again."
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
