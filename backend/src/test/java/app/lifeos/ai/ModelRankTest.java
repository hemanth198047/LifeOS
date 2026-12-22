package app.lifeos.ai;

import static org.junit.jupiter.api.Assertions.*;
import java.util.List;
import org.junit.jupiter.api.Test;

class ModelRankTest {
    @Test void plainChatModelsBeatThinkingModelsAndNonChatModelsAreDropped() {
        var r = AiSettingsController.rank("groq", List.of("openai/gpt-oss-120b", "whisper-large-v3", "llama-3.1-8b-instant", "llama-3.3-70b-versatile", "meta-llama/llama-guard-4-12b", "playai-tts", "qwen/qwen3-32b"));
        assertEquals("llama-3.3-70b-versatile", r.get(0));
        assertEquals("llama-3.1-8b-instant", r.get(1));
        assertFalse(r.contains("whisper-large-v3")); assertFalse(r.contains("meta-llama/llama-guard-4-12b")); assertFalse(r.contains("playai-tts"));
        assertTrue(r.indexOf("openai/gpt-oss-120b") > r.indexOf("llama-3.1-8b-instant"));
        assertTrue(r.indexOf("qwen/qwen3-32b") > r.indexOf("llama-3.1-8b-instant"));
    }
    @Test void openRouterOnlyOffersFreeModels() {
        assertEquals(List.of("meta-llama/llama-3.3-70b-instruct:free"), AiSettingsController.rank("openrouter", List.of("openai/gpt-4o", "meta-llama/llama-3.3-70b-instruct:free")));
    }
    @Test void pickReturnsEmptyWhenNothingUsable() { assertEquals("", AiSettingsController.pick("groq", List.of("whisper-large-v3"))); }
    @Test void weakModelsAreReplacedAndGoodOnesKept() {
        var live = List.of("allam-2-7b", "llama-3.3-70b-versatile", "llama-3.1-8b-instant", "groq/compound-mini");
        assertEquals("llama-3.3-70b-versatile", AiSettingsController.pick("groq", live));
        assertEquals("llama-3.3-70b-versatile", AiGateway.upgrade("groq", "allam-2-7b", live));
        assertEquals("llama-3.3-70b-versatile", AiGateway.upgrade("groq", "gone-model", live));
        assertEquals("mistral-medium-latest", AiGateway.upgrade("mistral", "mistral-medium-latest", List.of("mistral-small-latest", "mistral-medium-latest")));
        assertEquals("kept", AiGateway.upgrade("groq", "kept", List.of()));
    }
    @Test void thinkingScoreIsHigh() { assertTrue(AiSettingsController.score("openai/gpt-oss-20b") >= 100); assertTrue(AiSettingsController.score("llama-3.3-70b-versatile") < 100); assertTrue(AiSettingsController.score("o3-mini") >= 100); assertTrue(AiSettingsController.score("mistral-small-latest") < 100); }
}
