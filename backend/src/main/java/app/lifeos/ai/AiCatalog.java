package app.lifeos.ai;

import java.util.*;

/** Known providers. Free-tier terms change often: the app shows these as guidance and the Test button is the source of truth. */
final class AiCatalog {
    record Preset(String id, String name, String protocol, String baseUrl, String tier, boolean needsKey, String keyUrl, String model, String note, boolean publicService) {}
    static final List<Preset> ALL = List.of(
        new Preset("groq", "Groq", "openai", "https://api.groq.com/openai/v1", "free", true, "https://console.groq.com/keys", "", "Very fast open models. Free tier with per-minute and daily limits, no card needed.", false),
        new Preset("cerebras", "Cerebras", "openai", "https://api.cerebras.ai/v1", "free", true, "https://cloud.cerebras.ai", "", "Fast open models with a generous daily token allowance; smaller context windows on the free tier.", false),
        new Preset("openrouter", "OpenRouter (free models)", "openai", "https://openrouter.ai/api/v1", "free", true, "https://openrouter.ai/keys", "", "One key for many models. Only models whose id ends in :free cost nothing; limits are low.", false),
        new Preset("gemini", "Google Gemini (AI Studio)", "openai", "https://generativelanguage.googleapis.com/v1beta/openai", "free", true, "https://aistudio.google.com/apikey", "", "Large context. On the free tier Google may use your prompts to improve its products, so avoid sensitive content.", false),
        new Preset("mistral", "Mistral", "openai", "https://api.mistral.ai/v1", "free", true, "https://console.mistral.ai/api-keys", "", "EU-hosted. Free experimentation tier with account-specific limits.", false),
        new Preset("github", "GitHub Models", "openai", "https://models.github.ai/inference", "free", true, "https://github.com/settings/personal-access-tokens", "", "Free for GitHub accounts with rate limits; use a token with the models permission.", false),
        new Preset("nvidia", "NVIDIA NIM", "openai", "https://integrate.api.nvidia.com/v1", "free", true, "https://build.nvidia.com", "", "Free developer credits for hosted open models.", false),
        new Preset("sambanova", "SambaNova", "openai", "https://api.sambanova.ai/v1", "free", true, "https://cloud.sambanova.ai", "", "Fast open models with a free tier.", false),
        new Preset("ollama", "Ollama (on your own computer)", "openai", "http://localhost:11434/v1", "local", false, "https://ollama.com/download", "", "Runs models locally: free, private, no limits. From Docker use http://host.docker.internal:11434/v1.", false),
        new Preset("pollinations", "Pollinations (public, no key)", "openai", "https://text.pollinations.ai/openai", "free", false, "https://pollinations.ai", "openai", "Public service with no account. Your prompts leave your device; do not use for private data. Availability varies.", true),
        new Preset("llm7", "LLM7 (public, no key)", "openai", "https://api.llm7.io/v1", "free", false, "https://llm7.io", "", "Public service with anonymous access. Your prompts leave your device; do not use for private data. Availability varies.", true),
        new Preset("openai", "OpenAI (your key)", "openai", "https://api.openai.com/v1", "paid", true, "https://platform.openai.com/api-keys", "", "Paid. Full-power models. A ChatGPT subscription does not include API access.", false),
        new Preset("anthropic", "Anthropic Claude (your key)", "anthropic", "https://api.anthropic.com", "paid", true, "https://console.anthropic.com/settings/keys", "", "Paid. Full-power models. A Claude subscription does not include API access.", false),
        new Preset("custom", "Other OpenAI-compatible endpoint", "openai", "https://", "paid", true, "", "", "Any service that speaks the OpenAI chat API (LM Studio, vLLM, Together, DeepSeek, your own gateway...).", false));
    static Optional<Preset> find(String id) { return ALL.stream().filter(p -> p.id().equals(id)).findFirst(); }
}
