package app.lifeos.studyplan;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.*;

/**
 * ALIVE A6: deterministic study-plan engine (no AI). Capacity is never fully used: scenario factors are at most 0.9, learning only fills 80% of a day,
 * the rest is kept for spaced revision, rest days and blocked dates have zero capacity, and the same input always gives the same plan.
 */
public final class StudyPlanner {
    private StudyPlanner() {}

    public record Topic(UUID id, String title, int estMinutes, double effective, boolean learned, List<UUID> prereqs) {}
    public record Item(UUID node, LocalDate date, int minutes, String kind) {}
    /** capByDow: minutes per weekday, index 0 = Monday. */
    public record Params(LocalDate start, LocalDate end, LocalDate exam, int[] capByDow, Set<LocalDate> blocked, double factor, int maxBlock, boolean extraRevision) {}
    public record Result(List<Item> items, double coverage, List<String> unscheduled, int droppedRevisions, int neededLearnMinutes, int scheduledLearnMinutes, int maxDayLoad, int maxDayCapacity) {}

    public static final Map<String, Double> FACTORS = Map.of("comfortable", 0.5, "balanced", 0.7, "intensive", 0.9, "exam", 0.85, "recovery", 0.6);
    static final int[] REVIEW_GAPS = { 1, 3, 7, 14, 30 };

    public static Result plan(List<Topic> topics, Params p) {
        double factor = Math.max(0.2, Math.min(0.9, p.factor()));
        Map<LocalDate, Integer> cap = new TreeMap<>(), used = new HashMap<>();
        for (LocalDate d = p.start(); !d.isAfter(p.end()); d = d.plusDays(1)) { int c = p.blocked().contains(d) ? 0 : (int) Math.floor(p.capByDow()[d.getDayOfWeek().getValue() - 1] * factor); if (p.exam() != null && d.equals(p.exam().minusDays(1))) c /= 2; if (p.exam() != null && !d.isBefore(p.exam())) c = 0; cap.put(d, c); }
        LocalDate learnEnd = p.exam() == null ? p.end() : p.exam().minusDays(Math.min(7, Math.max(2, ChronoUnit.DAYS.between(p.start(), p.exam()) / 4)));
        if (learnEnd.isAfter(p.end())) learnEnd = p.end();
        List<Topic> order = topo(topics); List<Item> items = new ArrayList<>(); int needed = 0, scheduled = 0, dropped = 0; List<String> unsched = new ArrayList<>();
        Map<UUID, LocalDate> practiceDay = new HashMap<>(); LocalDate cursor = p.start();
        for (Topic t : order) {
            if (t.learned() || t.effective() >= 0.8) { practiceDay.put(t.id(), p.start()); continue; }
            int learn = Math.max(15, (int) Math.round(t.estMinutes() * (1 - Math.min(t.effective(), 0.9)))), practice = Math.max(10, (int) Math.round(learn * 0.4)); needed += learn;
            int left = place(items, cap, used, t.id(), cursor, learnEnd, learn, "learn", p.maxBlock(), 0.8); scheduled += learn - left;
            LocalDate lastLearn = items.stream().filter(i -> i.node().equals(t.id()) && i.kind().equals("learn")).map(Item::date).max(Comparator.naturalOrder()).orElse(cursor);
            if (left > 0) { unsched.add(t.title()); continue; }
            cursor = lastLearn;
            place(items, cap, used, t.id(), lastLearn.plusDays(1).isAfter(learnEnd) ? lastLearn : lastLearn.plusDays(1), learnEnd, practice, "practice", p.maxBlock(), 0.8);
            practiceDay.put(t.id(), items.stream().filter(i -> i.node().equals(t.id()) && i.kind().equals("practice")).map(Item::date).max(Comparator.naturalOrder()).orElse(lastLearn));
        }
        int gaps = p.extraRevision() ? REVIEW_GAPS.length : (factor <= 0.55 ? 3 : 4);
        for (Topic t : order) { LocalDate base = practiceDay.get(t.id()); if (base == null) continue; LocalDate revEnd = p.exam() == null ? p.end() : p.exam().minusDays(1);
            for (int g = 0; g < gaps; g++) { LocalDate target = base.plusDays(REVIEW_GAPS[g]); if (target.isAfter(revEnd)) { dropped++; continue; } if (target.isBefore(p.start())) target = p.start();
                if (place(items, cap, used, t.id(), target, revEnd, 15, "revise", 15, 1.0) > 0) dropped++; } }
        if (p.exam() != null) {
            List<Topic> weakFirst = new ArrayList<>(order); weakFirst.sort(Comparator.comparingDouble(Topic::effective));
            LocalDate from = learnEnd.plusDays(1), last = p.exam().minusDays(1);
            for (Topic t : weakFirst) place(items, cap, used, t.id(), from, last, 20, "revise", 20, 1.0);
            for (int back : new int[] { 14, 7, 3 }) { LocalDate d = p.exam().minusDays(back); if (!d.isBefore(p.start()) && cap.getOrDefault(d, 0) - used.getOrDefault(d, 0) >= 45 && !order.isEmpty()) place(items, cap, used, order.get(0).id(), d, d, 45, "mock", 45, 1.0); }
        }
        items.sort(Comparator.comparing(Item::date).thenComparing(i -> kindRank(i.kind())).thenComparing(i -> i.node().toString()));
        int maxLoad = used.values().stream().mapToInt(Integer::intValue).max().orElse(0), maxCap = cap.values().stream().mapToInt(Integer::intValue).max().orElse(0);
        return new Result(items, needed == 0 ? 1.0 : Math.round(100.0 * scheduled / needed) / 100.0, unsched, dropped, needed, scheduled, maxLoad, maxCap);
    }

    private static int kindRank(String k) { return switch (k) { case "learn" -> 0; case "practice" -> 1; case "revise" -> 2; default -> 3; }; }

    /** Places `minutes` from `from` to `latest`, each chunk at most `block`, never above `share` of the day's capacity. Returns the minutes that did not fit. */
    private static int place(List<Item> items, Map<LocalDate, Integer> cap, Map<LocalDate, Integer> used, UUID node, LocalDate from, LocalDate latest, int minutes, String kind, int block, double share) {
        int left = minutes;
        for (LocalDate d = from; !d.isAfter(latest) && left >= 5; d = d.plusDays(1)) {
            Integer c = cap.get(d); if (c == null || c == 0) continue; int room = (int) Math.floor(c * share) - used.getOrDefault(d, 0);
            int take = Math.min(Math.min(left, block), room); if (take < Math.min(left, 15)) continue;
            int rem = left - take; if (rem > 0 && rem < 10 && take - (10 - rem) >= 10) take -= 10 - rem;   // avoid a tiny leftover session
            items.add(new Item(node, d, take, kind)); used.merge(d, take, Integer::sum); left -= take;
        }
        if (left < 5) left = 0;
        return left;
    }

    private static List<Topic> topo(List<Topic> topics) {
        Map<UUID, Topic> byId = new LinkedHashMap<>(); topics.forEach(t -> byId.put(t.id(), t)); List<Topic> out = new ArrayList<>(); Set<UUID> done = new HashSet<>(); List<Topic> left = new ArrayList<>(topics);
        for (int pass = 0; pass < topics.size() + 1 && !left.isEmpty(); pass++) { var it = left.iterator(); while (it.hasNext()) { Topic t = it.next(); if (t.prereqs().stream().allMatch(x -> done.contains(x) || !byId.containsKey(x))) { out.add(t); done.add(t.id()); it.remove(); } } }
        out.addAll(left); return out;
    }
}
