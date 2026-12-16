const form = document.querySelector("#chat-form");
const input = document.querySelector("#message-input");
const messages = document.querySelector("#messages");
const welcome = document.querySelector("#welcome");
const sendButton = document.querySelector("#send-button");
const sourceList = document.querySelector("#source-list");
const sourcesEmpty = document.querySelector("#sources-empty");
const conversation = document.querySelector("#conversation");

function renderIcons() {
  if (window.lucide) window.lucide.createIcons();
}

function appendMessage(role, text, sources = []) {
  const wrapper = document.createElement("article");
  wrapper.className = `message-in flex gap-3 ${role === "user" ? "justify-end" : "justify-start"}`;

  if (role === "assistant") {
    const mark = document.createElement("span");
    mark.className = "grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-forest text-moss";
    mark.innerHTML = '<i data-lucide="book-open-check" class="h-4 w-4"></i>';
    wrapper.append(mark);
  }

  const content = document.createElement("div");
  content.className = role === "user"
    ? "max-w-[85%] rounded-2xl rounded-tr-sm bg-forest px-4 py-3 text-sm leading-6 text-white sm:max-w-[75%]"
    : "max-w-[90%] pt-1 text-sm leading-7 text-ink sm:max-w-[80%]";
  const paragraph = document.createElement("p");
  paragraph.className = "whitespace-pre-wrap";
  paragraph.textContent = text;
  content.append(paragraph);

  if (sources.length) {
    const sourceLine = document.createElement("p");
    sourceLine.className = "mt-3 border-t border-forest/10 pt-2 text-[11px] leading-5 text-ink/50";
    sourceLine.textContent = `Sources: ${sources.join(", ")}`;
    content.append(sourceLine);
    updateSources(sources);
  }

  wrapper.append(content);
  messages.append(wrapper);
  renderIcons();
  conversation.scrollTop = conversation.scrollHeight;
  return wrapper;
}

function updateSources(sources) {
  sourcesEmpty.classList.add("hidden");
  sourceList.replaceChildren();
  sources.forEach((source) => {
    const item = document.createElement("li");
    item.className = "flex items-center gap-2 text-xs text-ink/75";
    const icon = document.createElement("span");
    icon.className = "grid h-7 w-7 shrink-0 place-items-center rounded-md bg-white text-coral";
    icon.innerHTML = '<i data-lucide="file-text" class="h-3.5 w-3.5"></i>';
    const label = document.createElement("span");
    label.className = "break-all";
    label.textContent = source;
    item.append(icon, label);
    sourceList.append(item);
  });
  renderIcons();
}

function setLoading(loading) {
  sendButton.disabled = loading;
  input.disabled = loading;
  sendButton.innerHTML = loading
    ? '<i data-lucide="loader-circle" class="h-4 w-4 animate-spin"></i>'
    : '<i data-lucide="arrow-up" class="h-4 w-4"></i>';
  renderIcons();
}

async function sendMessage(message) {
  const text = message.trim();
  if (!text || sendButton.disabled) return;

  welcome.classList.add("hidden");
  appendMessage("user", text);
  input.value = "";
  input.style.height = "auto";
  setLoading(true);

  const pending = appendMessage("assistant", "Searching the department guides...");
  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: text })
    });
    const result = await response.json();
    pending.remove();
    if (!response.ok) throw new Error(result.error || "The request could not be completed.");
    appendMessage("assistant", result.answer, result.sources || []);
  } catch (error) {
    pending.remove();
    appendMessage("assistant", error.message || "Could not reach the library assistant. Please try again.");
  } finally {
    setLoading(false);
    input.focus();
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  sendMessage(input.value);
});

input.addEventListener("input", () => {
  input.style.height = "auto";
  input.style.height = `${Math.min(input.scrollHeight, 144)}px`;
});

input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});

document.querySelectorAll("[data-prompt]").forEach((button) => {
  button.addEventListener("click", () => sendMessage(button.dataset.prompt));
});

document.querySelector("#clear-chat").addEventListener("click", () => {
  messages.replaceChildren();
  welcome.classList.remove("hidden");
  sourceList.replaceChildren();
  sourcesEmpty.classList.remove("hidden");
  input.focus();
});

renderIcons();