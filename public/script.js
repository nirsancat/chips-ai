const chatArea = document.getElementById("chatArea");
const landingScreen = document.getElementById("landingScreen");
const composerArea = document.getElementById("composerArea");
const messages = document.getElementById("messages");
const messageForm = document.getElementById("messageForm");
const messageInput = document.getElementById("messageInput");
const sendButton = document.getElementById("sendButton");
const newChatButton = document.getElementById("newChatButton");
const modelNav = document.getElementById("modelNav");
const chatList = document.getElementById("chatList");
const topbarTitle = document.getElementById("topbarTitle");
const statusText = document.getElementById("statusText");
const chatWelcome = document.getElementById("chatWelcome");
const chatWelcomeIcon = document.getElementById("chatWelcomeIcon");
const chatWelcomeEyebrow = document.getElementById("chatWelcomeEyebrow");
const chatWelcomeTitle = document.getElementById("chatWelcomeTitle");
const chatWelcomeDescription = document.getElementById("chatWelcomeDescription");
const disclaimer = document.getElementById("disclaimer");

const STORAGE_KEY = "chips-ai-v2-data";
const MODEL_INFO = {
    chips: { name: "Chips AI", icon: "♛", theme: "chips", eyebrow: "THE ROYAL CHAMBER", title: "Good morrow,<br><em>noble soul.</em>", description: "Pray, what knowledge dost thou seek? I stand ready to assist thee with wisdom, eloquence, and the finest discourse.", placeholder: "Speak thy mind...", disclaimer: "Chips AI may occasionally err. Exercise thy judgement." },
    goldfish: { name: "Goldfish AI", icon: "🐟", theme: "goldfish", eyebrow: "THE SCOTTISH CRITIC", title: "Aye, what is it<br><em>this time?</em>", description: "Go on, then. Ask yer question. I'll try tae remember what ye said, although I make absolutely no promises.", placeholder: "Go on, ask away...", disclaimer: "Goldfish AI may forget what it was doing. Frankly, same." },
    kaugummi: { name: "Kaugummi AI", icon: "🍬", theme: "kaugummi", eyebrow: "THE ONE-RESPONSE WONDER", title: "There is only<br><em>one answer.</em>", description: "You may ask whatever you wish. The response, however, has already been decided.", placeholder: "Try asking something...", disclaimer: "Kaugummi AI is operating exactly as intended." },
    traumaterror: { name: "Traumaterror AI", icon: "💀", theme: "traumaterror", eyebrow: "THE NON SEQUITUR", title: "Expect the<br><em>unexpected.</em>", description: "A question will be received. An answer will be provided. Whether the two are related is another matter entirely.", placeholder: "Ask at your own risk...", disclaimer: "Traumaterror AI accepts no responsibility for conversational confusion." },
    chair: { name: "Chair AI", icon: "🪑", theme: "chair", eyebrow: "THE EXHAUSTED AUTHORITY", title: "Take a seat.<br><em>If you must.</em>", description: "Ask your question. I shall answer it, although I would appreciate it if you kept it brief. I'm already exhausted.", placeholder: "Make it quick...", disclaimer: "Chair AI is not responsible for any offended furniture." }
};

let activeModel = null;
let activeChatId = null;
let isSending = false;
let store = loadStore();

function loadStore() {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
        if (saved && Array.isArray(saved.chats)) return saved;
    } catch (error) {
        console.warn("Could not load saved conversations:", error);
    }
    return { chats: [], lastModel: null };
}

function saveStore() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch (error) {
        console.error("Could not save conversations:", error);
        setStatus("Storage is full; some chats may not be saved.");
    }
}

function createId() {
    return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function getActiveChat() {
    return store.chats.find(chat => chat.id === activeChatId) || null;
}

function setStatus(message) {
    statusText.textContent = message;
}

function renderModelNavigation() {
    modelNav.innerHTML = "";
    Object.entries(MODEL_INFO).forEach(([id, model]) => {
        const button = document.createElement("button");
        button.className = `model-nav-button${id === activeModel ? " active" : ""}`;
        button.type = "button";
        button.innerHTML = `<span class="model-nav-icon"></span><span></span>`;
        button.querySelector(".model-nav-icon").textContent = model.icon;
        button.querySelectorAll("span")[1].textContent = model.name;
        button.addEventListener("click", () => selectModel(id));
        modelNav.appendChild(button);
    });
}

function renderChatList() {
    chatList.innerHTML = "";
    const chats = store.chats.filter(chat => chat.model === activeModel).sort((a, b) => b.updatedAt - a.updatedAt);
    if (!chats.length) {
        const empty = document.createElement("p");
        empty.className = "empty-history";
        empty.textContent = "No conversations yet. Start a new one.";
        chatList.appendChild(empty);
        return;
    }
    chats.forEach(chat => {
        const button = document.createElement("button");
        button.className = `chat-history-item${chat.id === activeChatId ? " active" : ""}`;
        button.type = "button";
        button.textContent = chat.title || "New conversation";
        button.title = chat.title || "New conversation";
        button.addEventListener("click", () => openChat(chat.id));
        chatList.appendChild(button);
    });
}

function showLanding() {
    activeModel = null;
    activeChatId = null;
    document.body.dataset.theme = "chips";
    landingScreen.classList.remove("hidden");
    chatArea.classList.add("hidden");
    composerArea.classList.add("hidden");
    document.getElementById("sidebar").classList.add("landing-sidebar");
    topbarTitle.textContent = "The Personality Collection";
    setStatus("Five minds. One platform.");
    renderModelNavigation();
    renderChatList();
}

function selectModel(modelId) {
    if (!MODEL_INFO[modelId]) return;
    activeModel = modelId;
    store.lastModel = modelId;
    const latest = store.chats.filter(chat => chat.model === modelId).sort((a, b) => b.updatedAt - a.updatedAt)[0];
    saveStore();
    if (latest) openChat(latest.id);
    else startNewChat(modelId);
}

function startNewChat(modelId = activeModel) {
    if (!MODEL_INFO[modelId]) return;
    activeModel = modelId;
    const chat = { id: createId(), model: modelId, title: "New conversation", messages: [], createdAt: Date.now(), updatedAt: Date.now() };
    store.chats.push(chat);
    activeChatId = chat.id;
    saveStore();
    renderWorkspace();
}

function openChat(chatId) {
    const chat = store.chats.find(item => item.id === chatId);
    if (!chat) return;
    activeModel = chat.model;
    activeChatId = chat.id;
    store.lastModel = activeModel;
    saveStore();
    renderWorkspace();
}

function renderWorkspace() {
    const model = MODEL_INFO[activeModel];
    if (!model) return showLanding();
    document.body.dataset.theme = model.theme;
    landingScreen.classList.add("hidden");
    chatArea.classList.remove("hidden");
    composerArea.classList.remove("hidden");
    topbarTitle.textContent = model.name;
    setStatus("Ready when you are.");
    chatWelcomeIcon.textContent = model.icon;
    chatWelcomeEyebrow.textContent = model.eyebrow;
    chatWelcomeTitle.innerHTML = model.title;
    chatWelcomeDescription.textContent = model.description;
    messageInput.placeholder = model.placeholder;
    disclaimer.textContent = model.disclaimer;
    document.querySelectorAll("#suggestions .suggestion").forEach(button => {
        button.style.display = activeModel === "kaugummi" ? "none" : "";
    });
    renderModelNavigation();
    renderChatList();
    renderMessages();
}

function renderMessages() {
    const chat = getActiveChat();
    messages.innerHTML = "";
    const hasMessages = chat && chat.messages.length > 0;
    chatWelcome.classList.toggle("hidden", hasMessages);
    if (!chat) return;
    chat.messages.forEach(item => addMessage(item.role, item.content, false, item.error));
    chatArea.scrollTop = chatArea.scrollHeight;
}

function addMessage(role, content, scroll = true, isError = false) {
    const message = document.createElement("div");
    message.className = `message ${role}${isError ? " error" : ""}`;
    const icon = document.createElement("div");
    icon.className = "message-icon";
    icon.textContent = role === "user" ? "◈" : MODEL_INFO[activeModel]?.icon || "♛";
    const text = document.createElement("div");
    text.className = "message-content";
    text.textContent = content;
    message.append(icon, text);
    messages.appendChild(message);
    if (scroll) chatArea.scrollTop = chatArea.scrollHeight;
    return message;
}

async function sendMessage(rawText) {
    const text = rawText.trim();
    if (!text || isSending || !activeModel) return;
    let chat = getActiveChat();
    if (!chat) {
        startNewChat(activeModel);
        chat = getActiveChat();
    }

    chatWelcome.classList.add("hidden");
    chat.messages.push({ role: "user", content: text });
    if (chat.title === "New conversation") chat.title = text.length > 34 ? `${text.slice(0, 34)}…` : text;
    chat.updatedAt = Date.now();
    saveStore();
    addMessage("user", text);
    messageInput.value = "";
    messageInput.style.height = "auto";
    isSending = true;
    sendButton.disabled = true;

    const loadingMessage = addMessage("assistant", activeModel === "kaugummi" ? "..." : "Thinking...");
    const responseText = loadingMessage.querySelector(".message-content");
    let fullReply = "";

    try {
        const history = chat.messages.slice(0, -1).slice(-20);
        const response = await fetch("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message: text, history, model: activeModel })
        });

        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.error || `The request failed (${response.status}).`);
        }
        if (!response.body) throw new Error("Streaming is not supported by this browser.");

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        function processLine(line) {
            if (!line.trim()) return;
            const data = JSON.parse(line);
            if (data.error) throw new Error(data.error);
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
            lines.forEach(processLine);
        }
        buffer += decoder.decode();
        if (buffer.trim()) processLine(buffer);
        if (!fullReply) throw new Error("The model returned an empty response.");
        chat.messages.push({ role: "assistant", content: fullReply });
        chat.updatedAt = Date.now();
        saveStore();
        setStatus("Ready when you are.");
    } catch (error) {
        const errorText = fullReply ? `${fullReply}\n\n[Connection interrupted: ${error.message}]` : `Unable to get a response: ${error.message}`;
        responseText.textContent = errorText;
        loadingMessage.classList.add("error");
        chat.messages.push({ role: "assistant", content: errorText, error: true });
        chat.updatedAt = Date.now();
        saveStore();
        setStatus("Something went wrong.");
        console.error(error);
    } finally {
        isSending = false;
        sendButton.disabled = false;
        renderChatList();
        messageInput.focus();
    }
}

messageForm.addEventListener("submit", event => {
    event.preventDefault();
    sendMessage(messageInput.value);
});
messageInput.addEventListener("input", function () {
    this.style.height = "auto";
    this.style.height = `${Math.min(this.scrollHeight, 150)}px`;
});
messageInput.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        messageForm.requestSubmit();
    }
});
newChatButton.addEventListener("click", () => { if (activeModel) startNewChat(activeModel); });
document.getElementById("homeButton").addEventListener("click", showLanding);
document.getElementById("clearHistoryButton").addEventListener("click", () => {
    if (!activeModel) return;
    const confirmed = window.confirm(`Delete all saved ${MODEL_INFO[activeModel].name} conversations? This cannot be undone.`);
    if (!confirmed) return;
    store.chats = store.chats.filter(chat => chat.model !== activeModel);
    saveStore();
    startNewChat(activeModel);
});
document.querySelectorAll(".model-card").forEach(card => card.addEventListener("click", () => selectModel(card.dataset.model)));
document.querySelectorAll("#suggestions .suggestion").forEach(button => button.addEventListener("click", () => sendMessage(button.dataset.prompt)));

// Restore the last-used model and conversation, or show the model collection on first visit.
if (store.lastModel && MODEL_INFO[store.lastModel]) {
    const latestChat = store.chats.filter(chat => chat.model === store.lastModel).sort((a, b) => b.updatedAt - a.updatedAt)[0];
    if (latestChat) openChat(latestChat.id);
    else showLanding();
} else {
    showLanding();
}
