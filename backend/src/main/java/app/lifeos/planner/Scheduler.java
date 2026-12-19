package app.lifeos.planner;

import java.time.*;
import java.util.*;

/**
 * Deterministic scheduling core. Pure functions: same inputs always give the same plan, and every placement carries a human-readable reason.
 * Rules (documented in docs/SCHEDULER.md): free time = working window minus busy intervals (padded by buffer); tasks ranked by score then id;
 * hard tasks prefer the first half of the window; no chunk exceeds max focus length; nothing lands in protected evening time; due-time tasks must finish before due.
 */
public final class Scheduler {
    private Scheduler() {}

    public record Interval(Instant start, Instant end) {
        Duration length() { return Duration.between(start, end); }
    }
    public record Prefs(LocalTime workStart, LocalTime workEnd, int bufferMinutes, int maxFocusMinutes, boolean hardMorning, LocalTime eveningStart, int defaultEstimate) {}
    public record Candidate(UUID id, String title, int priority, Integer importance, Integer urgency, LocalDate dueDate, LocalDate deadline, Instant dueAt,
                            Integer estimateMinutes, String energy, Integer difficulty) {}
    public record Placement(UUID taskId, String title, Instant start, Instant end, String reason) {}
    public record Unplaced(UUID taskId, String title, String reason) {}
    public record Plan(List<Placement> placed, List<Unplaced> unplaced, List<Interval> freeBefore) {}

    public static int score(Candidate c, LocalDate today) {
        int s = c.priority() * 20 + (c.importance() == null ? 0 : c.importance() * 4) + (c.urgency() == null ? 0 : c.urgency() * 4);
        LocalDate d = c.dueDate() != null ? c.dueDate() : c.deadline();
        if (d != null) {
            long days = java.time.temporal.ChronoUnit.DAYS.between(today, d);
            s += days < 0 ? 100 + (int) Math.min(30, -days) : days == 0 ? 80 : days <= 2 ? 40 : days <= 7 ? 15 : 0;
        }
        return s;
    }

    public static boolean isHard(Candidate c) { return "high".equals(c.energy()) || (c.difficulty() != null && c.difficulty() >= 4); }

    public static List<Interval> freeSlots(Instant winStart, Instant winEnd, List<Interval> busy, int bufferMinutes) {
        List<Interval> padded = new ArrayList<>();
        Duration buf = Duration.ofMinutes(bufferMinutes);
        for (Interval b : busy) padded.add(new Interval(b.start().minus(buf), b.end().plus(buf)));
        padded.sort(Comparator.comparing(Interval::start));
        List<Interval> free = new ArrayList<>();
        Instant cur = winStart;
        for (Interval b : padded) {
            if (b.end().compareTo(cur) <= 0) continue;
            if (b.start().isAfter(cur)) free.add(new Interval(cur, b.start().isBefore(winEnd) ? b.start() : winEnd));
            if (b.end().isAfter(cur)) cur = b.end();
            if (!cur.isBefore(winEnd)) break;
        }
        if (cur.isBefore(winEnd)) free.add(new Interval(cur, winEnd));
        free.removeIf(f -> f.length().isZero() || f.length().isNegative());
        return free;
    }

    public static Plan plan(LocalDate date, ZoneId zone, Prefs p, List<Interval> busy, List<Candidate> tasks, Instant now) {
        Instant ws = date.atTime(p.workStart()).atZone(zone).toInstant(), we = date.atTime(p.workEnd()).atZone(zone).toInstant();
        if (p.eveningStart() != null) { Instant ev = date.atTime(p.eveningStart()).atZone(zone).toInstant(); if (ev.isBefore(we)) we = ev; }
        if (now.isAfter(ws) && now.isBefore(we)) ws = roundUp(now, 5);   // never schedule into the past
        List<Interval> free = ws.isBefore(we) ? freeSlots(ws, we, busy, p.bufferMinutes()) : new ArrayList<>();
        List<Interval> initial = List.copyOf(free);
        Instant mid = ws.plus(Duration.between(ws, we).dividedBy(2));

        List<Candidate> sorted = new ArrayList<>(tasks);
        sorted.sort(Comparator.<Candidate>comparingInt(c -> -score(c, date)).thenComparing(c -> c.id().toString()));

        List<Placement> placed = new ArrayList<>();
        List<Unplaced> unplaced = new ArrayList<>();
        Duration buf = Duration.ofMinutes(p.bufferMinutes());
        for (Candidate c : sorted) {
            int est = c.estimateMinutes() != null && c.estimateMinutes() > 0 ? c.estimateMinutes() : p.defaultEstimate();
            int len = Math.min(est, p.maxFocusMinutes());
            Duration need = Duration.ofMinutes(len);
            boolean hard = p.hardMorning() && isHard(c);
            int idx = -1; Instant start = null;
            for (int pass = 0; pass < 2 && idx < 0; pass++) {
                for (int i = 0; i < free.size(); i++) {
                    Interval f = free.get(i);
                    if (f.length().compareTo(need) < 0) continue;
                    if (c.dueAt() != null && f.start().plus(need).isAfter(c.dueAt())) continue;
                    if (pass == 0 && hard && !f.start().isBefore(mid)) continue;   // first pass: hard tasks only in the morning half
                    idx = i; start = f.start(); break;
                }
                if (!hard) break;
            }
            if (idx < 0) {
                unplaced.add(new Unplaced(c.id(), c.title(), c.dueAt() != null ? "No free slot before its due time" : "No free slot of " + len + " min left today"));
                continue;
            }
            Instant end = start.plus(need);
            String reason = "Score " + score(c, date) + (hard ? "; hard task placed in the morning" : "") + (est > len ? "; first " + len + " of " + est + " min (max focus block)" : "");
            placed.add(new Placement(c.id(), c.title(), start, end, reason));
            Interval f = free.remove(idx);
            Instant next = end.plus(buf);
            if (next.isBefore(f.end())) free.add(idx, new Interval(next, f.end()));
        }
        placed.sort(Comparator.comparing(Placement::start));
        return new Plan(placed, unplaced, initial);
    }

    static Instant roundUp(Instant t, int minutes) {
        long step = minutes * 60L, s = t.getEpochSecond();
        return Instant.ofEpochSecond(((s + step - 1) / step) * step);
    }
}
