package app.lifeos.insights;

import java.util.*;

/** ALIVE A8: original, unattributed tips. No quotations are invented or credited to anyone. */
public final class Tips {
    private Tips() {}
    public record Tip(String id, String category, String when, String text) {}
    public static final List<String> CATEGORIES = List.of("productivity", "learning", "time", "study", "memory", "revision", "focus", "exam", "goals", "habits", "reflection", "encouragement", "recovery");
    public static final List<Tip> ALL = List.of(
        new Tip("p1", "productivity", "any", "Start with one small step instead of trying to finish everything at once."),
        new Tip("p2", "productivity", "any", "Write down the one thing that would make today feel worthwhile, and do it first."),
        new Tip("p3", "productivity", "evening", "Before you stop for the day, jot down tomorrow's first step. It is easier to begin when the start is already chosen."),
        new Tip("l1", "learning", "any", "Try explaining today's lesson without looking at your notes. The gaps show you what to revisit."),
        new Tip("l2", "learning", "any", "Ask yourself why something is true, not only what is true. Reasons stay in memory longer than facts."),
        new Tip("l3", "learning", "mistakes", "A mistake can reveal exactly what you need to practise next. Look at it with curiosity."),
        new Tip("l4", "learning", "new_topic", "When a topic is new, skim the headings first, then read in detail. A rough map makes details easier to place."),
        new Tip("t1", "time", "any", "Estimate how long a task will take, then notice how close you were. Estimates improve with practice."),
        new Tip("t2", "time", "any", "Plan less than you think you can do. A plan you can finish builds more confidence than one you cannot."),
        new Tip("t3", "time", "missed", "If a session slipped, do not stack it on top of tomorrow. Re-plan so tomorrow stays realistic."),
        new Tip("s1", "study", "any", "Study in short blocks with a clear question for each one, such as 'what is the main idea here?'."),
        new Tip("s2", "study", "any", "Mix two or three topics in a week instead of one topic for hours. Switching helps you tell ideas apart."),
        new Tip("s3", "study", "low_mastery", "For a topic that feels shaky, go back one step to the idea it builds on, then return to it."),
        new Tip("m1", "memory", "any", "Test yourself before you reread. Pulling an answer out of memory strengthens it more than reading again."),
        new Tip("m2", "memory", "any", "Turn a fact into a question, a picture or a small story. Something you can picture is easier to recall."),
        new Tip("m3", "memory", "any", "Sleep helps memory settle. A short review before bed and another after waking works well."),
        new Tip("r1", "revision", "any", "Revise at growing gaps: a day later, three days later, a week later. Short and spaced beats long and rare."),
        new Tip("r2", "revision", "any", "Make a one-page summary from memory, then check it against your notes and fix only what you missed."),
        new Tip("f1", "focus", "long_session", "You have been studying for a while. A short break may help you return refreshed."),
        new Tip("f2", "focus", "any", "Put your phone out of sight for one focus block. Out of sight is easier than willpower."),
        new Tip("f3", "focus", "any", "If your mind wanders, write the distracting thought on paper and return to the task. You can come back to it later."),
        new Tip("e1", "exam", "exam_near", "In the last days before an exam, practise questions under time limits and review mistakes, rather than learning many new things."),
        new Tip("e2", "exam", "exam_near", "Plan your exam day: what to carry, how you will get there, and an easy meal. Fewer decisions leave more energy for the paper."),
        new Tip("e3", "exam", "exam_near", "Read every question once before you answer. Start with the ones you feel sure about to settle in."),
        new Tip("g1", "goals", "any", "Turn a big goal into a next action you could do in ten minutes."),
        new Tip("g2", "goals", "any", "Check your goal against what matters to you this month. It is fine to change or pause a goal."),
        new Tip("h1", "habits", "any", "Attach a new habit to something you already do, like after breakfast or after brushing your teeth."),
        new Tip("h2", "habits", "any", "Make a habit so small it feels almost silly. You can grow it later."),
        new Tip("x1", "reflection", "evening", "What is one thing you understood better today than yesterday?"),
        new Tip("x2", "reflection", "any", "What helped you most this week, and what could you do a little more of?"),
        new Tip("x3", "reflection", "any", "Which task felt hardest lately, and what is one small thing that would make it easier?"),
        new Tip("c1", "encouragement", "any", "Progress is rarely a straight line. Showing up again counts."),
        new Tip("c2", "encouragement", "any", "You do not need to feel ready to begin. Begin, and the readiness often follows."),
        new Tip("c3", "encouragement", "mistakes", "Getting something wrong while practising is how learning is meant to work."),
        new Tip("v1", "recovery", "missed", "Missing a few sessions does not undo what you have learned. Pick the smallest next step and start there."),
        new Tip("v2", "recovery", "missed", "When you fall behind, choose the three most important topics first. Everything else can wait a few days."),
        new Tip("v3", "recovery", "any", "Rest is part of studying. A tired mind learns less, so protect your sleep."));

    /** Deterministic pick: matching context first, then general tips, rotating with the day so the same tip does not repeat. */
    public static List<Tip> pick(Set<String> context, Set<String> categories, int max, long daySeed) {
        List<Tip> pool = new ArrayList<>(); for (Tip t : ALL) if (categories.isEmpty() || categories.contains(t.category())) pool.add(t);
        List<Tip> ctx = pool.stream().filter(t -> !t.when().equals("any") && context.contains(t.when())).toList(), gen = pool.stream().filter(t -> t.when().equals("any")).toList(); List<Tip> out = new ArrayList<>();
        for (int i = 0; i < ctx.size() && out.size() < max; i++) out.add(ctx.get((int) Math.floorMod(daySeed + i, ctx.size())));
        for (int i = 0; i < gen.size() && out.size() < max; i++) { Tip t = gen.get((int) Math.floorMod(daySeed * 7 + i, gen.size())); if (!out.contains(t)) out.add(t); }
        return out;
    }
}
