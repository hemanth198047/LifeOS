package app.lifeos.health;

import java.time.*;
import java.util.*;
import java.util.regex.Pattern;

/** Fixed wording and simple calculations for the guided and optional parts of Health. */
public final class HealthGuides {
    private HealthGuides() {}
    private static final Pattern URGENT = Pattern.compile("\\b(chest (pain|pressure|tightness)|can'?t breathe|trouble breathing|short of breath|stroke|face droop|slurred speech|faint(ed|ing)?|unconscious|seizure|overdos\\w*|severe bleeding|heavy bleeding|poison\\w*|anaphyla\\w*)\\b", Pattern.CASE_INSENSITIVE);
    public static boolean urgent(String text) { return text != null && URGENT.matcher(text).find(); }
    public static final String URGENT_REPLY = "That could be an emergency, and I can't assess it. Please call your local emergency number now (112 in India) or go to the nearest hospital. If someone is with you, tell them.";

    /**
     * Estimates the next period from the person's own past start dates. Needs two cycles (three starts); gaps outside 15 to 60 days are ignored
     * as probably missed entries. It is a guess for planning, never contraception or a fertility test.
     */
    public static Map<String, Object> cycle(List<LocalDate> startsNewestFirst) {
        List<Integer> gaps = new ArrayList<>();
        for (int i = 0; i + 1 < startsNewestFirst.size() && gaps.size() < 6; i++) { int g = (int) (startsNewestFirst.get(i).toEpochDay() - startsNewestFirst.get(i + 1).toEpochDay()); if (g >= 15 && g <= 60) gaps.add(g); }
        Map<String, Object> r = new LinkedHashMap<>(); r.put("cyclesUsed", gaps.size());
        r.put("note", "An estimate from your own past dates. Cycles vary. Do not use it for contraception or to rule out pregnancy.");
        if (gaps.size() < 2) { r.put("nextStart", null); r.put("message", "Add at least three period start dates to see an estimate."); return r; }
        int avg = (int) Math.round(gaps.stream().mapToInt(Integer::intValue).average().orElse(28)), min = Collections.min(gaps), max = Collections.max(gaps);
        LocalDate last = startsNewestFirst.get(0), next = last.plusDays(avg);
        r.put("averageDays", avg); r.put("nextStart", next.toString()); r.put("earliest", last.plusDays(min).toString()); r.put("latest", last.plusDays(max).toString());
        r.put("fertileFrom", next.minusDays(19).toString()); r.put("fertileTo", next.minusDays(12).toString());
        return r;
    }

    /** Gentle, optional suggestions from the person's own logs. At most three, and never medical advice. */
    public static List<String> suggestions(Integer lastSleepMin, double sleepGoalH, Double avgSleepMin7, Integer activeMin7, Integer overdueTasks, Double mood) {
        List<String> s = new ArrayList<>();
        if (lastSleepMin != null && lastSleepMin < sleepGoalH * 60 - 90) s.add("You slept less than usual. If you can, move one non-essential task to another day and keep exercise light.");
        else if (avgSleepMin7 != null && avgSleepMin7 < sleepGoalH * 60 - 60) s.add("Sleep has been short this week. A fixed bedtime reminder may help.");
        if (activeMin7 != null && activeMin7 < 60) s.add("Not much movement logged this week. A 10 minute walk is an easy start.");
        if (mood != null && mood <= 2) s.add("A hard day. A short breathing session, or talking to someone you trust, may help.");
        if (overdueTasks != null && overdueTasks >= 8) s.add("Many tasks are overdue. Consider rescheduling some so the list is realistic.");
        return s.size() > 3 ? s.subList(0, 3) : s;
    }
}
