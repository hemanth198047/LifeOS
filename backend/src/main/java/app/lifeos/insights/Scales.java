package app.lifeos.insights;

/**
 * ALIVE A8: transparent score formulas (0 to 100). Every function returns null, never 0, when there is not enough data.
 * Scores come only from these formulas over recorded activity. Hours of screen time are never an input.
 */
public final class Scales {
    private Scales() {}
    static Integer pct(double x) { return (int) Math.round(Math.max(0, Math.min(100, x * 100))); }

    public static final String F_EFFORT = "Days you did something meaningful (a finished task, habit check-in, focus session, practice, journal entry, game, or study-plan session) as a share of your available days, where 80% of days counts as full marks. Days you marked as rest are not counted. If you used focus sessions, 30% of the score is the share of started sessions you completed.";
    public static final String F_SMART = "Of your high-priority tasks that were due in the period, the share you finished (60%), plus how many of those you finished on time (40%).";
    public static final String F_FOCUS = "Completed focus minutes divided by planned focus minutes (up to 100%), minus a small deduction (at most 20 points) for frequent interruptions.";
    public static final String F_LEARNING = "Your answer accuracy in practice (60%), how many different topics you practised (30%, full marks at 3 topics), and whether accuracy improved compared with the previous period (10%).";
    public static final String F_PLANNING = "Share of study-plan sessions you completed, and share of tasks finished on or before their due date. The two are averaged when both have enough data.";
    public static final String F_ALIGN = "Share of the tasks you finished that are linked to a goal or project, where 60% counts as full marks.";
    public static final String F_BALANCE = "Days when focus time stayed within a sustainable limit (60%) and weeks that included at least one rest day (40%). Rest and exception days are never penalised. Needs at least 3 active days to say anything.";

    public static Integer effort(int activeDays, int eligibleDays, int doneSessions, int totalSessions) {
        if (eligibleDays < 3 || (activeDays == 0 && totalSessions == 0)) return null; double base = Math.min(1, ((double) activeDays / eligibleDays) / 0.8);
        return pct(totalSessions >= 2 ? 0.7 * base + 0.3 * ((double) doneSessions / totalSessions) : base);
    }
    public static Integer smart(int prioDue, int prioDone, int onTime) { if (prioDue < 3) return null; return pct(0.6 * prioDone / prioDue + 0.4 * (prioDone == 0 ? 0 : (double) onTime / prioDone)); }
    public static Integer focus(long doneMin, long plannedMin, int sessions, int interruptions) { if (sessions < 2 || plannedMin <= 0) return null; double r = Math.min(1, (double) doneMin / plannedMin), pen = Math.min(0.2, 0.05 * interruptions / sessions); return pct(r - pen); }
    public static Integer learning(int attempts, int correct, int topics, int prevAttempts, int prevCorrect) {
        if (attempts < 5) return null; double acc = (double) correct / attempts, breadth = Math.min(1, topics / 3.0), imp = prevAttempts >= 5 ? Math.max(0, Math.min(1, 0.5 + (acc - (double) prevCorrect / prevAttempts) * 5)) : 0.5;
        return pct(0.6 * acc + 0.3 * breadth + 0.1 * imp);
    }
    public static Integer planning(int planDue, int planDone, int tasksDue, int tasksOnTime) {
        Double a = planDue >= 3 ? (double) planDone / planDue : null, b = tasksDue >= 3 ? (double) tasksOnTime / tasksDue : null; if (a == null && b == null) return null; return pct(a == null ? b : b == null ? a : (a + b) / 2);
    }
    public static Integer alignment(int doneTasks, int linked) { if (doneTasks < 3) return null; return pct(Math.min(1, ((double) linked / doneTasks) / 0.6)); }
    public static Integer balance(int days, int overloadDays, int weeks, int weeksWithRest, int activeDays) { if (days < 5 || weeks < 1 || activeDays < 3) return null; return pct(0.6 * (1 - (double) overloadDays / days) + 0.4 * ((double) weeksWithRest / weeks)); }

    /** Plain words for children and for anyone who turned numbers off. */
    public static String words(Integer s) { if (s == null) return "Not enough information yet"; if (s >= 80) return "Going really well"; if (s >= 60) return "Going well"; if (s >= 40) return "Getting there"; return "A good place to start small"; }
}
