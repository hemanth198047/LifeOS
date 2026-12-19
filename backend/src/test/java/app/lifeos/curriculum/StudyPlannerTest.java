package app.lifeos.curriculum;

import static org.junit.jupiter.api.Assertions.*;
import app.lifeos.studyplan.StudyPlanner;
import app.lifeos.studyplan.StudyPlanner.*;
import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;

class StudyPlannerTest {
    static final UUID A = UUID.fromString("00000000-0000-0000-0000-00000000000a"), B = UUID.fromString("00000000-0000-0000-0000-00000000000b"), C = UUID.fromString("00000000-0000-0000-0000-00000000000c");
    static List<Topic> topics() { return List.of(new Topic(A, "A", 60, 0.0, false, List.of()), new Topic(B, "B", 60, 0.1, false, List.of(A)), new Topic(C, "C", 45, 0.9, false, List.of(B))); }
    static final int[] CAP = { 120, 120, 120, 120, 120, 180, 180 };
    static Params params(LocalDate s, int days, LocalDate exam, double f) { return new Params(s, s.plusDays(days - 1), exam, CAP, Set.of(), f, 45, false); }
    static final LocalDate MON = LocalDate.of(2027, 1, 4);

    @Test void neverExceedsRealisticCapacity() {
        var r = StudyPlanner.plan(topics(), params(MON, 30, null, 0.7));
        Map<LocalDate, Integer> load = r.items().stream().collect(Collectors.groupingBy(StudyPlanner.Item::date, Collectors.summingInt(StudyPlanner.Item::minutes)));
        load.forEach((d, m) -> assertTrue(m <= (int) Math.floor(CAP[d.getDayOfWeek().getValue() - 1] * 0.7), d + " load " + m));
    }
    @Test void intensiveIsStillCappedBelowFullDay() { var r = StudyPlanner.plan(topics(), new Params(MON, MON.plusDays(13), null, CAP, Set.of(), 5.0, 45, false)); assertTrue(r.maxDayLoad() <= 0.9 * 180); }
    @Test void prerequisitesAreLearnedFirst() {
        var r = StudyPlanner.plan(topics(), params(MON, 30, null, 0.7));
        LocalDate lastA = r.items().stream().filter(i -> i.node().equals(A) && i.kind().equals("learn")).map(StudyPlanner.Item::date).max(Comparator.naturalOrder()).get(), firstB = r.items().stream().filter(i -> i.node().equals(B) && i.kind().equals("learn")).map(StudyPlanner.Item::date).min(Comparator.naturalOrder()).get();
        assertFalse(firstB.isBefore(lastA));
    }
    @Test void strongTopicsSkipLearning() { var r = StudyPlanner.plan(topics(), params(MON, 30, null, 0.7)); assertTrue(r.items().stream().noneMatch(i -> i.node().equals(C) && i.kind().equals("learn"))); assertTrue(r.items().stream().anyMatch(i -> i.node().equals(C) && i.kind().equals("revise"))); }
    @Test void blockedAndZeroCapacityDaysAreEmpty() {
        int[] cap = { 120, 0, 120, 120, 120, 0, 0 }; var r = StudyPlanner.plan(topics(), new Params(MON, MON.plusDays(20), null, cap, Set.of(MON), 0.7, 45, false));
        assertTrue(r.items().stream().noneMatch(i -> i.date().equals(MON) || i.date().getDayOfWeek().getValue() == 2 || i.date().getDayOfWeek().getValue() >= 6));
    }
    @Test void examStopsNewLearningAndAddsMocks() {
        LocalDate exam = MON.plusDays(28); var r = StudyPlanner.plan(topics(), params(MON, 29, exam, 0.85));
        assertTrue(r.items().stream().noneMatch(i -> i.date().isAfter(exam.minusDays(1)) ));
        assertTrue(r.items().stream().filter(i -> i.kind().equals("learn")).allMatch(i -> i.date().isBefore(exam.minusDays(1))));
        assertTrue(r.items().stream().anyMatch(i -> i.kind().equals("mock")));
    }
    @Test void tooLittleTimeIsReportedHonestly() {
        List<Topic> many = new ArrayList<>(); for (int i = 0; i < 30; i++) many.add(new Topic(UUID.randomUUID(), "T" + i, 90, 0.0, false, List.of()));
        var r = StudyPlanner.plan(many, params(MON, 7, null, 0.5)); assertTrue(r.coverage() < 1.0); assertFalse(r.unscheduled().isEmpty());
    }
    @Test void noTinySessions() { for (double f : new double[] { 0.3, 0.5, 0.7, 0.9 }) for (int days : new int[] { 7, 30, 90 }) assertTrue(StudyPlanner.plan(topics(), params(MON, days, null, f)).items().stream().allMatch(i -> i.minutes() >= 5), f + "/" + days); }
    @Test void deterministic() { assertEquals(StudyPlanner.plan(topics(), params(MON, 30, null, 0.7)).items(), StudyPlanner.plan(topics(), params(MON, 30, null, 0.7)).items()); }
    @Test void learnedTopicsAreNotRelearnt() { var t = List.of(new Topic(A, "A", 60, 0.0, true, List.of())); assertTrue(StudyPlanner.plan(t, params(MON, 14, null, 0.7)).items().stream().noneMatch(i -> i.kind().equals("learn"))); }
}
