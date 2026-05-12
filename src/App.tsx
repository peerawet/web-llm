import { FormEvent, useEffect, useRef, useState } from "react";
import {
  Bot,
  Cpu,
  Eraser,
  Gauge,
  Loader2,
  MemoryStick,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  User,
} from "lucide-react";
import { DEFAULT_MODEL_ID, WEB_LLM_MODELS, useWebLLM } from "./hooks/useWebLLM";

const defaultSystemPrompt =
  "You are a concise, technically precise assistant running locally in the browser.";

function App() {
  const [input, setInput] = useState("");
  const [selectedModelId, setSelectedModelId] = useState<string>(DEFAULT_MODEL_ID);
  const [systemPrompt, setSystemPrompt] = useState(defaultSystemPrompt);
  const scrollRef = useRef<HTMLDivElement>(null);

  const {
    clearChat,
    error,
    isGenerating,
    loadModel,
    messages,
    modelId,
    progress,
    progressText,
    sendMessage,
    stats,
    status,
    stopGeneration,
    supportsWebGPU,
  } = useWebLLM(selectedModelId);

  const isReady = status === "ready";
  const isLoading = status === "loading" || status === "checking";

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const content = input.trim();

    if (!content || !isReady || isGenerating) {
      return;
    }

    setInput("");
    await sendMessage(content, systemPrompt);
  };

  return (
    <main className="flex min-h-screen bg-slate-950/70 text-slate-100">
      <aside className="hidden w-80 shrink-0 border-r border-slate-800/90 bg-slate-950/85 p-5 lg:flex lg:flex-col">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-lg bg-teal-500/15 text-teal-300 ring-1 ring-teal-400/20">
            <Cpu size={22} />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-normal">WebLLM PoC</h1>
            <p className="text-xs text-slate-400">Local browser inference</p>
          </div>
        </div>

        <section className="mt-8 space-y-4">
          <div>
            <label className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Model
            </label>
            <select
              value={selectedModelId}
              onChange={(event) => setSelectedModelId(event.target.value)}
              disabled={isLoading || isGenerating}
              className="mt-2 h-11 w-full rounded-lg border border-slate-800 bg-slate-900/75 px-3 text-sm text-slate-100 outline-none transition focus:border-teal-400/70 focus:ring-2 focus:ring-teal-400/10 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {WEB_LLM_MODELS.map((model) => (
                <option key={model.id} value={model.id}>
                  {model.label}
                </option>
              ))}
            </select>
            <p className="mt-2 text-xs leading-5 text-slate-500">
              {WEB_LLM_MODELS.find((model) => model.id === selectedModelId)?.detail}
            </p>
            <p className="mt-2 break-all rounded-lg border border-slate-800 bg-slate-900/75 p-3 text-xs text-slate-400">
              {modelId}
            </p>
          </div>

          <button
            type="button"
            onClick={loadModel}
            disabled={isLoading}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-teal-500 px-4 text-sm font-semibold text-slate-950 transition hover:bg-teal-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
          >
            {isLoading ? <Loader2 className="animate-spin" size={18} /> : <Sparkles size={18} />}
            {isReady ? "Reload Model" : "Load Model"}
          </button>

          <div>
            <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
              <span>Initialization</span>
              <span>{Math.round(progress * 100)}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-teal-400 transition-all duration-300"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            </div>
            <p className="mt-2 min-h-10 text-xs leading-5 text-slate-500">{progressText}</p>
          </div>
        </section>

        <section className="mt-6 space-y-3">
          <label htmlFor="system-prompt" className="text-xs font-medium uppercase tracking-wide text-slate-500">
            System Prompt
          </label>
          <textarea
            id="system-prompt"
            value={systemPrompt}
            onChange={(event) => setSystemPrompt(event.target.value)}
            className="h-32 w-full resize-none rounded-lg border border-slate-800 bg-slate-900/75 p-3 text-sm leading-6 text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-teal-400/70 focus:ring-2 focus:ring-teal-400/10"
          />
        </section>

        <section className="mt-6 grid grid-cols-2 gap-3">
          <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Gauge size={15} />
              TPS
            </div>
            <p className="mt-2 text-lg font-semibold text-slate-100">
              {stats.tokensPerSecond?.toFixed(2) ?? "--"}
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <MemoryStick size={15} />
              VRAM
            </div>
            <p className="mt-2 truncate text-lg font-semibold text-slate-100">
              {stats.vramUsage ?? "--"}
            </p>
          </div>
        </section>

        <button
          type="button"
          onClick={clearChat}
          className="mt-auto flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-800 bg-slate-900/70 px-4 text-sm text-slate-300 transition hover:border-slate-700 hover:bg-slate-800"
        >
          <Eraser size={17} />
          Clear Chat
        </button>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex min-h-16 items-center justify-between border-b border-slate-800/90 bg-slate-950/80 px-4 backdrop-blur md:px-6 lg:hidden">
          <div className="flex items-center gap-3">
            <Cpu className="text-teal-300" size={22} />
            <div>
              <p className="font-semibold">WebLLM PoC</p>
              <p className="text-xs text-slate-500">{status}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadModel}
            disabled={isLoading}
            className="rounded-lg bg-teal-500 px-3 py-2 text-sm font-semibold text-slate-950 disabled:bg-slate-700 disabled:text-slate-400"
          >
            Load
          </button>
        </header>

        {!supportsWebGPU && (
          <div className="border-b border-rose-500/30 bg-rose-950/40 px-4 py-3 text-sm text-rose-100 md:px-6">
            <div className="flex items-center gap-2">
              <ShieldAlert size={18} />
              WebGPU is unavailable. Run this PoC in a recent Chrome or Edge browser with WebGPU enabled.
            </div>
          </div>
        )}

        {error && (
          <div className="border-b border-amber-400/30 bg-amber-950/30 px-4 py-3 text-sm text-amber-100 md:px-6">
            {error}
          </div>
        )}

        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-6 md:px-8">
          <div className="mx-auto flex max-w-4xl flex-col gap-4">
            {messages.length === 0 ? (
              <div className="grid min-h-[55vh] place-items-center text-center">
                <div>
                  <div className="mx-auto grid h-14 w-14 place-items-center rounded-xl bg-teal-500/15 text-teal-300 ring-1 ring-teal-400/20">
                    <Bot size={28} />
                  </div>
                  <h2 className="mt-5 text-2xl font-semibold">Private local chat</h2>
                  <p className="mt-2 max-w-md text-sm leading-6 text-slate-400">
                    Load the model once, then stream responses directly from WebGPU without a backend.
                  </p>
                </div>
              </div>
            ) : (
              messages.map((message) => {
                const isUser = message.role === "user";

                return (
                  <article
                    key={message.id}
                    className={`flex gap-3 ${isUser ? "justify-end" : "justify-start"}`}
                  >
                    {!isUser && (
                      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-teal-500/15 text-teal-300">
                        <Bot size={18} />
                      </div>
                    )}
                    <div
                      className={`max-w-[82%] rounded-lg px-4 py-3 text-sm leading-6 shadow-lg ${
                        isUser
                          ? "bg-teal-500 text-slate-950"
                          : "border border-slate-800 bg-slate-900/85 text-slate-100"
                      }`}
                    >
                      {message.content || (
                        <span className="inline-flex items-center gap-2 text-slate-400">
                          <Loader2 className="animate-spin" size={16} />
                          Generating
                        </span>
                      )}
                    </div>
                    {isUser && (
                      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-slate-800 text-slate-300">
                        <User size={18} />
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </div>

        <footer className="border-t border-slate-800/90 bg-slate-950/85 p-4 md:p-6">
          <form onSubmit={handleSubmit} className="mx-auto flex max-w-4xl items-end gap-3">
            <textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              placeholder={isReady ? "Ask the local model..." : "Load the model to start chatting..."}
              disabled={!isReady || isGenerating}
              className="max-h-36 min-h-12 flex-1 resize-none rounded-lg border border-slate-800 bg-slate-900 px-4 py-3 text-sm leading-6 text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-teal-400/70 focus:ring-2 focus:ring-teal-400/10 disabled:cursor-not-allowed disabled:opacity-60"
            />
            {isGenerating ? (
              <button
                type="button"
                onClick={stopGeneration}
                className="grid h-12 w-12 place-items-center rounded-lg bg-rose-500 text-white transition hover:bg-rose-400"
                aria-label="Stop generation"
              >
                <Square size={18} />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!isReady || !input.trim()}
                className="grid h-12 w-12 place-items-center rounded-lg bg-teal-500 text-slate-950 transition hover:bg-teal-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                aria-label="Send message"
              >
                <Send size={19} />
              </button>
            )}
          </form>
        </footer>
      </section>
    </main>
  );
}

export default App;
