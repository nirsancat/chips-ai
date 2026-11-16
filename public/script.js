
const chatArea = document.getElementById("chatArea");
const welcomeScreen = document.getElementById("welcomeScreen");
const messages = document.getElementById("messages");
const messageForm = document.getElementById("messageForm");
const messageInput = document.getElementById("messageInput");
const sendButton = document.getElementById("sendButton");
const newChatButton = document.getElementById("newChatButton");

let conversationHistory = [];

function addMessage(role, content) {
    const message = document.createElement("div");
    message.className = `message ${role}`;

    const icon = document.createElement("div");
    icon.className = "message-icon";
    icon.textContent = role === "user" ? "◈" : "♛";

    const text = document.createElement("div");
    text.className = "message-content";
    text.textContent = content;

    message.appendChild(icon);
    message.appendChild(text);
    messages.appendChild(message);

    chatArea.scrollTop = chatArea.scrollHeight;

    return message;
}

async function sendMessage(text) {
    if (!text.trim() || sendButton.disabled) return;

    welcomeScreen.style.display = "none";

    addMessage("user", text);

    conversationHistory.push({
        role: "user",
        content: text
    });

    messageInput.value = "";
    messageInput.style.height = "auto";
    sendButton.disabled = true;

    const loadingMessage = addMessage(
        "assistant",
        "Pray, grant me a moment..."
    );

    const responseText =
        loadingMessage.querySelector(".message-content");

    let fullReply = "";

    try {
        const response = await fetch("/api/chat", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                message: text,
                history: conversationHistory.slice(0, -1)
            })
        });

        if (!response.ok) {
            const data = await response.json();
            throw new Error(data.error || "The request failed.");
        }

        if (!response.body) {
            throw new Error("Streaming is not supported by this browser.");
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();

        let buffer = "";

        function processLine(line) {
            if (!line.trim()) return;

            const data = JSON.parse(line);

            if (data.error) {
                throw new Error(data.error);
            }

            if (typeof data.text === "string") {
                fullReply += data.text;
                responseText.textContent = fullReply;
                chatArea.scrollTop = chatArea.scrollHeight;
            }
        }

        while (true) {
            const { value, done } = await reader.read();

            if (done) break;

            buffer += decoder.decode(value, { stream: true });

            const lines = buffer.split("\n");

            buffer = lines.pop();

            for (const line of lines) {
                processLine(line);
            }
        }

        buffer += decoder.decode();

        if (buffer.trim()) {
            processLine(buffer);
        }

        if (!fullReply) {
            throw new Error("Gemini returned an empty response.");
        }

        conversationHistory.push({
            role: "assistant",
            content: fullReply
        });

    } catch (error) {
        responseText.textContent = fullReply
            ? fullReply + "\n\n[Connection interrupted: " + error.message + "]"
            : "Alas! I could not answer thy request. " + error.message;
    } finally {
        sendButton.disabled = false;
        messageInput.focus();
    }
}

// Send messages
messageForm.addEventListener("submit", function(event) {
    event.preventDefault();

    const text = messageInput.value.trim();

    if (text) {
        sendMessage(text);
    }
});

// Automatically resize the message box
messageInput.addEventListener("input", function() {
    this.style.height = "auto";
    this.style.height = Math.min(this.scrollHeight, 150) + "px";
});

// Enter sends, Shift + Enter creates a new line
messageInput.addEventListener("keydown", function(event) {
    if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        messageForm.requestSubmit();
    }
});

// Start a new conversation
newChatButton.addEventListener("click", function() {
    messages.innerHTML = "";
    conversationHistory = [];
    welcomeScreen.style.display = "block";
    messageInput.value = "";
    messageInput.focus();
});

// Welcome screen suggestions
document.querySelectorAll(".suggestion").forEach(button => {
    button.addEventListener("click", function() {
        sendMessage(this.dataset.prompt);
    });
});
