package app.lifeos.curriculum;

import java.util.ArrayList;
import java.util.List;

/**
 * Topic-level mastery, deliberately simple and explainable (ALIVE §14). It is a running estimate of current understanding of ONE topic,
 * never a judgement of the learner: no IQ, no "weak/strong" labels, no use of response speed.
 */
public final class Mastery {
    private Mastery() {}
    /** New estimate after one answer. Early answers move it more; a correct answer that needed hints counts as 0.7. */
    public static double update(double mastery, int attemptsBefore, boolean correct, int hints) {
        double outcome = correct ? (hints > 0 ? 0.7 : 1.0) : 0.0, k = attemptsBefore < 3 ? 0.35 : 0.2, start = attemptsBefore == 0 ? 0.2 : mastery;
        return clamp(start + k * (outcome - start));
    }
    /** Gentle fade when a topic has not been practised: halves every 60 days but never below 60% of the estimate. */
    public static double effective(double mastery, double daysSincePractice) { return mastery * Math.max(0.6, Math.pow(0.5, Math.max(0, daysSincePractice) / 60.0)); }
    public static String label(double effective, int attempts) {
        if (attempts == 0) return "Not yet explored";
        if (effective < 0.25) return "Getting familiar";
        if (effective < 0.5) return "Building understanding";
        if (effective < 0.7) return "Practicing independently";
        if (effective < 0.9 || attempts < 5) return "Confident understanding";
        return "Ready for advanced applications";
    }
    public static double clamp(double v) { return Math.max(0, Math.min(1, v)); }

    /** Parses an indented outline (2 spaces or a tab per level) into nodes: depth 0 unit, 1 chapter, 2 topic, 3 subtopic, 4+ objective. Blank lines and "- " bullets are ignored. */
    public record Line(int depth, String title) {}
    public static List<Line> outline(String text) {
        List<Line> out = new ArrayList<>(); if (text == null) return out; int prev = -1;
        for (String raw : text.split("\\r?\\n")) {
            if (raw.isBlank()) continue; int i = 0, w = 0;
            while (i < raw.length() && (raw.charAt(i) == ' ' || raw.charAt(i) == '\t')) { w += raw.charAt(i) == '\t' ? 2 : 1; i++; }
            String t = raw.substring(i).replaceFirst("^[-*•]\\s+", "").replaceFirst("^\\d+[.)]\\s+", "").trim(); if (t.isEmpty()) continue;
            int d = Math.min(w / 2, prev + 1); out.add(new Line(d, t.length() > 200 ? t.substring(0, 200) : t)); prev = d;   // a jump of several levels becomes one level deeper
        }
        return out;
    }
}
