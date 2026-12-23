package app.lifeos.health;

import java.time.*;
import java.util.*;

/** Deterministic health calculations. Descriptive only: nothing here diagnoses or judges a measurement. */
public final class HealthMath {
    private HealthMath() {}
    /** Minutes between going to bed and waking, crossing midnight when needed. */
    public static int sleepMinutes(LocalTime bed, LocalTime wake) { int m = (int) Duration.between(bed, wake).toMinutes(); return m <= 0 ? m + 1440 : m; }

    public record Part(String key, String label, int score, String detail) {}
    /**
     * A wellness score out of 100: the plain average of the parts that have data today. A part is the share of the person's own goal reached (capped at 100);
     * mood is the 1 to 5 check-in scaled. With fewer than two parts there is no score.
     */
    public static Map<String, Object> score(Integer activeMin, int activeGoal, Integer sleepMin, double sleepGoalH, Integer waterMl, Integer waterGoal, Double mood) {
        List<Part> parts = new ArrayList<>(); List<String> missing = new ArrayList<>();
        if (activeMin != null) parts.add(new Part("movement", "Movement", share(activeMin, activeGoal), activeMin + " of " + activeGoal + " active minutes")); else missing.add("movement");
        if (sleepMin != null) parts.add(new Part("sleep", "Sleep", share(sleepMin, sleepGoalH * 60), hm(sleepMin) + " of " + hm((int) Math.round(sleepGoalH * 60)))); else missing.add("sleep");
        if (waterGoal != null) { if (waterMl != null) parts.add(new Part("water", "Hydration", share(waterMl, waterGoal), waterMl + " of " + waterGoal + " ml")); else missing.add("water"); }
        if (mood != null) parts.add(new Part("mood", "Mood", (int) Math.round((mood - 1) * 25), "check-in " + Math.round(mood * 10) / 10.0 + " of 5")); else missing.add("mood check-in");
        int of = parts.size() + missing.size();
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("value", parts.size() < 2 ? null : (int) Math.round(parts.stream().mapToInt(Part::score).average().orElse(0)));
        r.put("parts", parts); r.put("missing", missing); r.put("confidence", parts.size() < 2 ? "not enough data" : parts.size() == of ? "all parts logged" : "partial: " + parts.size() + " of " + of);
        r.put("note", "A simple summary of what you logged against your own goals. It is not a medical measure.");
        return r;
    }
    private static int share(double value, double goal) { return goal <= 0 ? 0 : (int) Math.round(Math.min(1, value / goal) * 100); }
    static String hm(int min) { return min / 60 + "h " + min % 60 + "m"; }

    /** Adult BMI only, from age 18. Returns null otherwise: the adult figure does not apply to children. */
    public static Double adultBmi(LocalDate birth, LocalDate today, Double heightCm, Double weightKg) {
        if (birth == null || heightCm == null || weightKg == null || Period.between(birth, today).getYears() < 18) return null;
        return Math.round(weightKg / Math.pow(heightCm / 100, 2) * 10) / 10.0;
    }

    /** Dose times that fell due between two dates; today counts only times already passed. */
    public static int dosesDue(List<LocalTime> times, LocalDate from, LocalDate to, LocalDate start, LocalDate end, LocalDateTime now) {
        LocalDate a = start != null && start.isAfter(from) ? start : from, b = end != null && end.isBefore(to) ? end : to; int n = 0;
        for (LocalDate d = a; !d.isAfter(b); d = d.plusDays(1)) for (LocalTime t : times) if (!d.atTime(t).isAfter(now)) n++;
        return n;
    }
}
