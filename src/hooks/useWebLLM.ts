import { useCallback, useMemo, useRef, useState } from "react";
import {
  CreateWebWorkerMLCEngine,
  type InitProgressReport,
  type MLCEngineInterface,
} from "@mlc-ai/web-llm";

export type ChatRole = "user" | "assistant" | "system";

export type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
};

export type LoadState = "idle" | "checking" | "loading" | "ready" | "error";

export type ModelStats = {
  tokensPerSecond: number | null;
  vramUsage: string | null;
  raw: string | null;
};

export const WEB_LLM_MODELS = [
  {
    id: "Qwen3.5-4B-q4f16_1-MLC",
    label: "Qwen 3.5 4B",
    detail: "Higher quality, larger download",
  },
  {
    id: "Qwen2.5-3B-Instruct-q4f16_1-MLC",
    label: "Qwen 2.5 3B Instruct",
    detail: "Smaller baseline model",
  },
] as const;

export const DEFAULT_MODEL_ID = WEB_LLM_MODELS[0].id;

const createId = () => crypto.randomUUID();

const parseStats = (statsText: string | null): ModelStats => {
  if (!statsText) {
    return { tokensPerSecond: null, vramUsage: null, raw: null };
  }

  const tokenMatch =
    statsText.match(/([\d.]+)\s*(?:tok|tokens)\/s/i) ??
    statsText.match(/decode.*?([\d.]+)/i);
  const memoryMatch =
    statsText.match(/(?:vram|gpu memory|memory)[^:\d]*:?\s*([^\n,]+)/i) ??
    statsText.match(/([\d.]+\s*(?:GB|GiB|MB|MiB))/i);

  return {
    tokensPerSecond: tokenMatch ? Number(tokenMatch[1]) : null,
    vramUsage: memoryMatch ? memoryMatch[1].trim() : null,
    raw: statsText,
  };
};

export function useWebLLM(modelId: string = DEFAULT_MODEL_ID) {
  const engineRef = useRef<MLCEngineInterface | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const loadedModelIdRef = useRef<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [status, setStatus] = useState<LoadState>("idle");
  const [progress, setProgress] = useState(0);
  const [progressText, setProgressText] = useState("Model is not loaded.");
  const [error, setError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [stats, setStats] = useState<ModelStats>({
    tokensPerSecond: null,
    vramUsage: null,
    raw: null,
  });

  const supportsWebGPU = useMemo(() => "gpu" in navigator, []);

  const refreshStats = useCallback(async () => {
    if (!engineRef.current) {
      return;
    }

    try {
      const statsText = await engineRef.current.runtimeStatsText(modelId);
      setStats(parseStats(statsText));
    } catch {
      setStats((current) => ({ ...current, raw: current.raw ?? "Stats unavailable." }));
    }
  }, [modelId]);

  const loadModel = useCallback(async () => {
    setStatus("checking");
    setError(null);

    if (!("gpu" in navigator)) {
      setStatus("error");
      setError("WebGPU is not available in this browser. Use a recent Chrome or Edge build with WebGPU enabled.");
      return;
    }

    if (engineRef.current && loadedModelIdRef.current === modelId) {
      setStatus("ready");
      return;
    }

    try {
      if (engineRef.current || workerRef.current) {
        engineRef.current = null;
        workerRef.current?.terminate();
        workerRef.current = null;
        loadedModelIdRef.current = null;
      }

      setMessages([]);
      setStats({ tokensPerSecond: null, vramUsage: null, raw: null });
      setStatus("loading");
      setProgress(0);
      setProgressText("Starting WebLLM worker...");

      const worker = new Worker(new URL("../workers/webLLM.worker.ts", import.meta.url), {
        type: "module",
      });

      workerRef.current = worker;

      engineRef.current = await CreateWebWorkerMLCEngine(worker, modelId, {
        initProgressCallback: (report: InitProgressReport) => {
          setProgress(Math.max(0, Math.min(1, report.progress ?? 0)));
          setProgressText(report.text || "Loading model...");
        },
      });

      setProgress(1);
      setProgressText("Model loaded and ready.");
      loadedModelIdRef.current = modelId;
      setStatus("ready");
      await refreshStats();
    } catch (cause) {
      workerRef.current?.terminate();
      workerRef.current = null;
      engineRef.current = null;
      loadedModelIdRef.current = null;

      const message = cause instanceof Error ? cause.message : "Unable to load the model.";
      setError(message);
      setProgressText("Model load failed.");
      setStatus("error");
    }
  }, [modelId, refreshStats]);

  const sendMessage = useCallback(
    async (content: string, systemPrompt: string) => {
      const prompt = content.trim();

      if (!prompt || !engineRef.current || isGenerating) {
        return;
      }

      const userMessage: ChatMessage = {
        id: createId(),
        role: "user",
        content: prompt,
      };
      const assistantMessage: ChatMessage = {
        id: createId(),
        role: "assistant",
        content: "",
      };

      const nextMessages = [...messages, userMessage];
      setMessages([...nextMessages, assistantMessage]);
      setIsGenerating(true);
      setError(null);

      try {
        const completionMessages = [
          ...(systemPrompt.trim()
            ? [{ role: "system" as const, content: systemPrompt.trim() }]
            : []),
          ...nextMessages.map((message) => ({
            role: message.role as "user" | "assistant",
            content: message.content,
          })),
        ];

        const chunks = await engineRef.current.chat.completions.create({
          messages: completionMessages,
          temperature: 0.7,
          stream: true,
          stream_options: { include_usage: true },
        });

        let streamedText = "";

        for await (const chunk of chunks) {
          const delta = chunk.choices[0]?.delta?.content ?? "";

          if (delta) {
            streamedText += delta;
            setMessages((current) =>
              current.map((message) =>
                message.id === assistantMessage.id
                  ? { ...message, content: streamedText }
                  : message,
              ),
            );
          }
        }

        await refreshStats();
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : "Generation failed.";
        setError(message);
        setMessages((current) =>
          current.map((item) =>
            item.id === assistantMessage.id && !item.content
              ? { ...item, content: "Generation failed. Check the error panel and try again." }
              : item,
          ),
        );
      } finally {
        setIsGenerating(false);
      }
    },
    [isGenerating, messages, refreshStats],
  );

  const clearChat = useCallback(async () => {
    setMessages([]);
    setError(null);

    try {
      await engineRef.current?.resetChat(false, modelId);
      await refreshStats();
    } catch {
      setStats({ tokensPerSecond: null, vramUsage: null, raw: null });
    }
  }, [modelId, refreshStats]);

  const stopGeneration = useCallback(() => {
    engineRef.current?.interruptGenerate();
    setIsGenerating(false);
  }, []);

  return {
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
  };
}
