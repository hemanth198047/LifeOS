package app.lifeos.project;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

/** Rule-based, explainable project health. No prediction: it only compares progress against elapsed time and open risks/issues. */
public final class ProjectHealth {
    private ProjectHealth() {}
    public record Result(String level, String reason) {}

    public static Result assess(String status, LocalDate start, LocalDate target, int progressPct, long openIssues, long overdueMilestones, LocalDate today) {
        if ("completed".equals(status)) return new Result("done", "Project completed");
        if ("cancelled".equals(status)) return new Result("done", "Project cancelled");
        if ("on_hold".equals(status)) return new Result("paused", "On hold");
        if (target != null && target.isBefore(today)) return new Result("red", "Target date " + target + " has passed with " + progressPct + "% complete");
        if (overdueMilestones > 0) return new Result("amber", overdueMilestones + " milestone(s) overdue");
        if (start != null && target != null && target.isAfter(start)) {
            long total = ChronoUnit.DAYS.between(start, target), elapsed = Math.max(0, Math.min(total, ChronoUnit.DAYS.between(start, today)));
            int expected = (int) (elapsed * 100 / total);
            if (expected - progressPct >= 25) return new Result("amber", "Progress " + progressPct + "% vs " + expected + "% of the time elapsed");
        }
        if (openIssues >= 3) return new Result("amber", openIssues + " open issues");
        return new Result("green", "On track");
    }
}
