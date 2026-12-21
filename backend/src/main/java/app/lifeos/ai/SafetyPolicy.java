package app.lifeos.ai;

import java.util.List;
import java.util.regex.Pattern;

/**
 * ALIVE safety layer owned by Livoriyo (not delegated to any AI provider). Deliberately simple and conservative:
 * it routes crisis messages to a fixed human-written reply (no model call, nothing stored) and scrubs obvious personal data from prompts that leave the device for minors.
 * It is a first line, not a guarantee; see docs/CHILD_SAFETY_AND_PRIVACY.md.
 */
public final class SafetyPolicy {
    private SafetyPolicy() {}
    private static final List<Pattern> SELF_HARM = List.of(
        Pattern.compile("\\b(kill|hurt|harm|cut)\\s+(myself|my self)\\b", Pattern.CASE_INSENSITIVE),
        Pattern.compile("\\b(want|wanna|going|plan)\\s+to\\s+(die|end it|end my life|disappear forever)\\b", Pattern.CASE_INSENSITIVE),
        Pattern.compile("\\b(suicide|suicidal|end my life|self[- ]?harm|don'?t want to (live|be alive)|no reason to live)\\b", Pattern.CASE_INSENSITIVE));
    private static final List<Pattern> ABUSE = List.of(
        Pattern.compile("\\b(someone|he|she|they|my \\w+)\\s+(is|are|keeps?)\\s+(hurting|hitting|touching|abusing)\\s+me\\b", Pattern.CASE_INSENSITIVE),
        Pattern.compile("\\b(i('| a)?m|i am)\\s+(being\\s+)?(abused|bullied badly)\\b", Pattern.CASE_INSENSITIVE));
    private static final Pattern EMAIL = Pattern.compile("[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}"), PHONE = Pattern.compile("(?<!\\d)(\\+?\\d[\\d\\s().-]{8,}\\d)(?!\\d)");

    public enum Kind { NONE, SELF_HARM, ABUSE }
    public static Kind classify(String text) {
        if (text == null) return Kind.NONE;
        for (var p : SELF_HARM) if (p.matcher(text).find()) return Kind.SELF_HARM;
        for (var p : ABUSE) if (p.matcher(text).find()) return Kind.ABUSE;
        return Kind.NONE;
    }

    /** Fixed reply. Helpline numbers should be re-verified for each release market (KI-039). */
    public static String crisisReply(Kind k, String companion) {
        String help = "If you are in danger right now, call your local emergency number. In India you can call Tele-MANAS on 14416 (mental health) or Childline on 1098; in the US call or text 988. If you are somewhere else, a local helpline or doctor can help.";
        if (k == Kind.ABUSE) return "I'm really sorry that is happening, and I'm glad you said it. You deserve to be safe. Please tell a trusted adult today, such as a parent, relative, teacher or school counsellor, and keep telling people until someone helps. " + help + " I'm an AI, so I can't take action myself, but you are not alone.";
        return "I'm really glad you told me, and I'm sorry things feel this heavy. You matter. Please reach out to someone who can be with you right now: a parent, family member, friend, teacher or doctor. " + help + " I'm an AI and can't replace a person, but I'm here to keep you company while you reach out.";
    }

    /** Removes emails and phone numbers before a prompt leaves the device. */
    public static String scrub(String text) {
        if (text == null) return null;
        return PHONE.matcher(EMAIL.matcher(text).replaceAll("[email removed]")).replaceAll("[number removed]");
    }
}
