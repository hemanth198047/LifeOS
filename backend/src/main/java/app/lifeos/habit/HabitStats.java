package app.lifeos.habit;

import java.math.BigDecimal;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.time.temporal.IsoFields;
import java.util.*;

/**
 * Pure habit statistics. Design rules (spec §19): a break never erases history; rest/vacation/unscheduled days are skipped, neither counted nor breaking;
 * the current (still open) period never breaks a streak; messages are encouraging and factual.
 */
public final class HabitStats {
    private HabitStats() {}

    public record Def(String direction, BigDecimal target, String period, int timesPerPeriod, Set<DayOfWeek> days, LocalDate created, int difficulty) {}
    public record Range(LocalDate from, LocalDate to) { boolean has(LocalDate d) { return !d.isBefore(from) && !d.isAfter(to); } }
    public record Stats(int currentStreak, int longestStreak, String unit, Integer ratePct, int totalMet, String message, Integer milestone, String suggestion) {}

    static final int[] MILESTONES = {7, 21, 30, 66, 100, 200, 365, 500, 1000};

    static boolean met(Def h, BigDecimal v) {
        BigDecimal x = v == null ? BigDecimal.ZERO : v;
        return "reduce".equals(h.direction()) ? x.compareTo(h.target()) <= 0 : x.compareTo(h.target()) >= 0 && x.signum() > 0;
    }
    private static boolean paused(List<Range> p, LocalDate d) { for (Range r : p) if (r.has(d)) return true; return false; }

    /** A unit is one scheduled day, or one week/month. Returns units oldest to newest as (key, countable, met, open). */
    record Unit(LocalDate start, boolean met, boolean open) {}

    static List<Unit> units(Def h, Map<LocalDate, BigDecimal> logs, List<Range> pauses, LocalDate today) {
        List<Unit> out = new ArrayList<>();
        LocalDate first = h.created();
        if ("day".equals(h.period())) {
            for (LocalDate d = first; !d.isAfter(today); d = d.plusDays(1)) {
                if (h.days() != null && !h.days().contains(d.getDayOfWeek())) continue;
                if (paused(pauses, d)) continue;
                out.add(new Unit(d, met(h, logs.get(d)), d.equals(today)));
            }
        } else {
            boolean week = "week".equals(h.period());
            LocalDate s = week ? first.with(DayOfWeek.MONDAY) : first.withDayOfMonth(1);
            for (; !s.isAfter(today); s = week ? s.plusWeeks(1) : s.plusMonths(1)) {
                LocalDate e = week ? s.plusDays(6) : s.with(java.time.temporal.TemporalAdjusters.lastDayOfMonth());
                int days = 0, paused = 0, hit = 0;
                for (LocalDate d = s; !d.isAfter(e); d = d.plusDays(1)) { days++; if (paused(pauses, d)) paused++; if (met(h, logs.get(d)) && !"reduce".equals(h.direction())) hit++; }
                if (paused == days) continue;
                boolean open = !today.isAfter(e);
                boolean ok = "reduce".equals(h.direction()) ? true : hit >= h.timesPerPeriod();
                out.add(new Unit(s, ok, open));
            }
        }
        return out;
    }

    public static Stats compute(Def h, Map<LocalDate, BigDecimal> logs, List<Range> pauses, LocalDate today) {
        List<Unit> us = units(h, logs, pauses, today);
        int longest = 0, run = 0, total = 0;
        for (Unit u : us) { if (u.met()) { run++; total++; longest = Math.max(longest, run); } else if (!u.open()) run = 0; }
        int current = 0;
        for (int i = us.size() - 1; i >= 0; i--) { Unit u = us.get(i); if (u.met()) current++; else if (u.open()) continue; else break; }
        // completion rate over a recent window of closed-or-open units
        int window = "day".equals(h.period()) ? 30 : "week".equals(h.period()) ? 12 : 6;
        List<Unit> recent = us.subList(Math.max(0, us.size() - window), us.size());
        List<Unit> closed = recent.stream().filter(u -> !u.open() || u.met()).toList();
        Integer rate = closed.isEmpty() ? null : (int) Math.round(closed.stream().filter(Unit::met).count() * 100.0 / closed.size());
        String unit = h.period();
        Integer milestone = null; for (int m : MILESTONES) if (current == m) milestone = m;

        String message;
        boolean lastClosedMissed = !us.isEmpty() && us.stream().filter(u -> !u.open()).reduce((a, b) -> b).map(u -> !u.met()).orElse(false);
        if (milestone != null) message = "🎉 " + milestone + " " + unit + (milestone == 1 ? "" : "s") + " in a row. That consistency is yours to keep.";
        else if (current == 0 && lastClosedMissed && total > 0) message = "A missed " + unit + " doesn't erase your " + total + " completed. Your next check-in starts a new run" + (longest > 0 ? " (your best is " + longest + ")." : ".");
        else if (current == 0 && total == 0) message = "Your first check-in starts the streak.";
        else message = current + " " + unit + (current == 1 ? "" : "s") + " in a row" + (longest > current ? " · best " + longest : "") + ".";

        String suggestion = null;
        if (rate != null && closed.size() >= 7) {
            if (rate < 50 && h.difficulty() > 1) suggestion = "Completion is " + rate + "% lately. Consider making this habit easier (smaller target or fewer times per " + unit + ").";
            else if (rate >= 90 && h.difficulty() < 5) suggestion = "You're at " + rate + "%. If it feels easy, you could raise the target.";
        }
        return new Stats(current, longest, unit, rate, total, message, milestone, suggestion);
    }

    /** Phi coefficient between two habits' daily "met" series over the window; null when there is too little data. */
    public static Double phi(Set<LocalDate> a, Set<LocalDate> b, LocalDate from, LocalDate to) {
        long n = ChronoUnit.DAYS.between(from, to) + 1; if (n < 14) return null;
        long n11 = 0, n10 = 0, n01 = 0, n00 = 0;
        for (LocalDate d = from; !d.isAfter(to); d = d.plusDays(1)) { boolean x = a.contains(d), y = b.contains(d); if (x && y) n11++; else if (x) n10++; else if (y) n01++; else n00++; }
        double den = Math.sqrt((double) (n11 + n10) * (n01 + n00) * (n11 + n01) * (n10 + n00));
        return den == 0 ? null : (n11 * n00 - n10 * n01) / den;
    }
}
