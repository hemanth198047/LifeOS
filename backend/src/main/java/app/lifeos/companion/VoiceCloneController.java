package app.lifeos.companion;

import app.lifeos.common.ApiException;
import app.lifeos.common.Secrets;
import app.lifeos.document.FileStore;
import app.lifeos.experience.ExperienceController;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

/**
 * The companion's "my own voice" option (ADR-027). Rules: adults only (403 for safe-mode accounts, so a child's voice never exists here or at a paid provider), own voice only (a fresh
 * consent sentence is read aloud while recording; the server cannot hear it, so consent is attested and recorded, not proven), the sample is encrypted at rest and deleted on request,
 * and it is sent to a paid service only after an explicit extra agreement. Engines, in this order: a self-hosted server (LIFEOS_VOICE_URL, free) then the user's own ElevenLabs key.
 * The companion stays labelled as an AI in the app whichever voice is used.
 */
@RestController
@RequestMapping("/api/v1/me/companion/voice")
public class VoiceCloneController {
    private final JdbcClient jdbc; private final FileStore files; private final Secrets secrets; private final ObjectMapper om = new ObjectMapper();
    private final String selfUrl, paidUrl; private final SecureRandom rnd = new SecureRandom();
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(6)).followRedirects(HttpClient.Redirect.NEVER).build();
    private static final Set<String> MIMES = Set.of("audio/webm", "audio/ogg", "audio/wav", "audio/x-wav", "audio/mp4", "audio/m4a", "audio/x-m4a", "audio/mpeg", "audio/aac", "audio/3gpp");
    private static final int MAX_SAMPLE = 8_000_000, MAX_CLIP = 6_000_000, MAX_TEXT = 600, HOURLY = 60;
    private static final String[] WORDS = {"amber","river","orange","silver","garden","window","maple","candle","breeze","pebble","lantern","meadow","copper","harbor","velvet","thunder","cobalt","willow","ember","saffron","marble","comet","orchard","drizzle"};

    public VoiceCloneController(JdbcClient jdbc, FileStore files, Secrets secrets, @Value("${lifeos.voice.url:}") String selfUrl, @Value("${lifeos.voice.paid-url:https://api.elevenlabs.io}") String paidUrl) {
        this.jdbc = jdbc; this.files = files; this.secrets = secrets; this.selfUrl = selfUrl.replaceAll("/+$", ""); this.paidUrl = paidUrl.replaceAll("/+$", "");
    }
    private UUID adult(Jwt j) {
        UUID u = UUID.fromString(j.getSubject());
        if (ExperienceController.safeMode(jdbc, u)) throw new ApiException(HttpStatus.FORBIDDEN, "Recording a voice is only for adult accounts.");
        return u;
    }

    @GetMapping Map<String, Object> status(@AuthenticationPrincipal Jwt j) {
        UUID u = UUID.fromString(j.getSubject()); boolean minor = ExperienceController.safeMode(jdbc, u);
        Map<String, Object> m = new LinkedHashMap<>(); m.put("allowed", !minor); m.put("self_hosted_available", !selfUrl.isBlank());
        var row = jdbc.sql("select seconds, consent_at, voice_ids::text v, paid_key_hint, paid_consent_at from voice_samples where user_id = ?").param(u).query().listOfRows();
        m.put("has_sample", !row.isEmpty());
        if (!row.isEmpty()) { var r = row.get(0); m.put("seconds", r.get("seconds")); m.put("consent_at", String.valueOf(r.get("consent_at"))); m.put("engines", voiceIds(r.get("v")).keySet()); m.put("paid_key_hint", r.get("paid_key_hint")); m.put("paid_agreed", r.get("paid_consent_at") != null); }
        m.put("source", jdbc.sql("select voice_source from companion_profiles where user_id = ?").param(u).query(String.class).optional().orElse("builtin"));
        return m;
    }
    @SuppressWarnings("unchecked") private Map<String, String> voiceIds(Object json) { try { return json == null ? new LinkedHashMap<>() : om.readValue(json.toString(), LinkedHashMap.class); } catch (Exception e) { return new LinkedHashMap<>(); } }

    /** The user's own copy of their recording (data portability). */
    @GetMapping("/sample") ResponseEntity<byte[]> sample(@AuthenticationPrincipal Jwt j) throws Exception {
        UUID u = UUID.fromString(j.getSubject()); var row = jdbc.sql("select file_id, mime from voice_samples where user_id = ?").param(u).query().listOfRows();
        if (row.isEmpty()) throw new ApiException(HttpStatus.NOT_FOUND, "No recording saved.");
        return ResponseEntity.ok().header("Content-Disposition", "attachment; filename=\"my-voice" + ext((String) row.get(0).get("mime")) + "\"").header("Cache-Control", "private, no-store").contentType(MediaType.parseMediaType((String) row.get(0).get("mime"))).body(files.load((UUID) row.get(0).get("file_id")));
    }

    /** A random sentence to read aloud, sealed in a token that expires after 10 minutes (no server state). */
    @GetMapping("/consent") Map<String, Object> consent(@AuthenticationPrincipal Jwt j) {
        adult(j); StringBuilder p = new StringBuilder(); for (int i = 0; i < 4; i++) p.append(i > 0 ? " " : "").append(WORDS[rnd.nextInt(WORDS.length)]);
        String phrase = "This is my own voice and I agree to let Livoriyo copy it. " + p + ".";
        return Map.of("phrase", phrase, "token", secrets.encrypt(phrase + "|" + (System.currentTimeMillis() + 600_000)), "min_seconds", 6, "max_seconds", 60);
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE) Map<String, Object> save(@AuthenticationPrincipal Jwt j, @RequestParam("audio") MultipartFile audio, @RequestParam("token") String token, @RequestParam(value = "seconds", required = false) Double seconds) throws Exception {
        UUID u = adult(j); String phrase;
        try { String[] t = secrets.decrypt(token).split("\\|"); if (Long.parseLong(t[1]) < System.currentTimeMillis()) throw new IllegalStateException(); phrase = t[0]; }
        catch (Exception e) { throw new ApiException(HttpStatus.BAD_REQUEST, "The consent sentence expired. Get a new one and record again."); }
        String mime = Optional.ofNullable(audio.getContentType()).orElse("").toLowerCase(Locale.ROOT).split(";")[0].trim();
        if (!MIMES.contains(mime)) throw new ApiException(HttpStatus.BAD_REQUEST, "That is not a supported audio recording.");
        if (audio.getSize() < 4_000 || audio.getSize() > MAX_SAMPLE) throw new ApiException(HttpStatus.BAD_REQUEST, "The recording should be between about 6 and 60 seconds.");
        if (seconds != null && (seconds < 5 || seconds > 70)) throw new ApiException(HttpStatus.BAD_REQUEST, "The recording should be between about 6 and 60 seconds.");
        byte[] data = audio.getBytes(); removeAll(u);   // a new recording replaces the old one and everything made from it
        UUID fid = UUID.randomUUID(); files.save(fid, data);
        Map<String, String> ids = new LinkedHashMap<>(); String warn = null;
        if (!selfUrl.isBlank()) { try { ids.put("self", selfCreate(data, mime)); } catch (Exception e) { warn = "The self-hosted voice server did not accept the recording (" + safe(e) + ")."; } }
        jdbc.sql("insert into voice_samples(user_id,file_id,mime,bytes,seconds,consent_phrase,voice_ids) values (?,?,?,?,?,?,?::jsonb)").param(u).param(fid).param(mime).param((int) data.length).param(seconds).param(phrase).param(om.writeValueAsString(ids)).update();
        Map<String, Object> out = new LinkedHashMap<>(status(j)); if (warn != null) out.put("warning", warn); if (ids.isEmpty()) out.put("note", "Saved. To hear it, run the self-hosted voice server or add your own paid-service key below."); return out;
    }

    /** Optional paid engine: the user's own ElevenLabs key. Needs an explicit agreement that the recording is sent to that service. */
    @PutMapping("/paid") Map<String, Object> paid(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) throws Exception {
        UUID u = adult(j); var row = jdbc.sql("select file_id, mime, voice_ids::text v from voice_samples where user_id = ?").param(u).query().listOfRows();
        if (row.isEmpty()) throw new ApiException(HttpStatus.BAD_REQUEST, "Record your voice first.");
        String key = String.valueOf(b.getOrDefault("api_key", "")).trim();
        if (key.length() < 8 || key.length() > 200) throw new ApiException(HttpStatus.BAD_REQUEST, "Paste your own API key.");
        if (!Boolean.TRUE.equals(b.get("agree_send"))) throw new ApiException(HttpStatus.BAD_REQUEST, "Tick the box to agree that your recording is sent to that paid service.");
        byte[] data = files.load((UUID) row.get(0).get("file_id")); Map<String, String> ids = voiceIds(row.get(0).get("v"));
        try { ids.put("elevenlabs", paidCreate(key, data, (String) row.get(0).get("mime"))); } catch (ApiException e) { throw e; } catch (Exception e) { throw new ApiException(HttpStatus.BAD_GATEWAY, "The paid service did not accept the recording (" + safe(e) + ")."); }
        jdbc.sql("update voice_samples set voice_ids = ?::jsonb, paid_key_enc = ?, paid_key_hint = ?, paid_consent_at = now() where user_id = ?").param(om.writeValueAsString(ids)).param(secrets.encrypt(key)).param("…" + key.substring(key.length() - 4)).param(u).update();
        clearClips(u); return status(j);
    }
    @DeleteMapping("/paid") Map<String, Object> unpaid(@AuthenticationPrincipal Jwt j) throws Exception {
        UUID u = adult(j); var row = jdbc.sql("select voice_ids::text v, paid_key_enc from voice_samples where user_id = ?").param(u).query().listOfRows();
        if (!row.isEmpty()) { Map<String, String> ids = voiceIds(row.get(0).get("v")); String vid = ids.remove("elevenlabs"); if (vid != null && row.get(0).get("paid_key_enc") != null) paidDelete(secrets.decrypt((String) row.get(0).get("paid_key_enc")), vid);
            jdbc.sql("update voice_samples set voice_ids = ?::jsonb, paid_key_enc = null, paid_key_hint = null, paid_consent_at = null where user_id = ?").param(om.writeValueAsString(ids)).param(u).update(); clearClips(u); }
        return status(j);
    }

    /** Deletes the recording, the engines' copies of the voice (best effort), every cached clip, and switches the companion back to the built-in voice. */
    @DeleteMapping Map<String, Object> delete(@AuthenticationPrincipal Jwt j) throws Exception {
        UUID u = UUID.fromString(j.getSubject()); removeAll(u); jdbc.sql("update companion_profiles set voice_source = 'builtin' where user_id = ?").param(u).update(); return status(j);
    }
    private void removeAll(UUID u) {
        var row = jdbc.sql("select file_id, voice_ids::text v, paid_key_enc from voice_samples where user_id = ?").param(u).query().listOfRows();
        if (!row.isEmpty()) { var r = row.get(0); Map<String, String> ids = voiceIds(r.get("v"));
            if (ids.get("self") != null) try { selfDelete(ids.get("self")); } catch (Exception ignored) { }
            if (ids.get("elevenlabs") != null && r.get("paid_key_enc") != null) try { paidDelete(secrets.decrypt((String) r.get("paid_key_enc")), ids.get("elevenlabs")); } catch (Exception ignored) { }
            files.delete((UUID) r.get("file_id")); jdbc.sql("delete from voice_samples where user_id = ?").param(u).update(); }
        clearClips(u);
    }
    private void clearClips(UUID u) { for (var id : jdbc.sql("select file_id from voice_clips where user_id = ?").param(u).query(UUID.class).list()) files.delete(id); jdbc.sql("delete from voice_clips where user_id = ?").param(u).update(); }

    /** Speaks text in the user's voice. Cached per text, so repeated lines cost nothing. 204 means "use the built-in voice instead". */
    @PostMapping("/speak") ResponseEntity<byte[]> speak(@AuthenticationPrincipal Jwt j, @RequestBody Map<String, Object> b) throws Exception {
        UUID u = adult(j); String text = String.valueOf(b.getOrDefault("text", "")).replaceAll("\\s+", " ").trim();
        if (text.isEmpty()) throw new ApiException(HttpStatus.BAD_REQUEST, "Nothing to say.");
        if (text.length() > MAX_TEXT) text = text.substring(0, MAX_TEXT);
        var row = jdbc.sql("select voice_ids::text v, paid_key_enc from voice_samples where user_id = ?").param(u).query().listOfRows();
        if (row.isEmpty()) return ResponseEntity.noContent().build();
        Map<String, String> ids = voiceIds(row.get(0).get("v")); if (ids.isEmpty()) return ResponseEntity.noContent().build();
        String hash = hex(MessageDigest.getInstance("SHA-256").digest((ids + "|" + text).getBytes(StandardCharsets.UTF_8)));
        var hit = jdbc.sql("select file_id, mime from voice_clips where user_id = ? and hash = ?").param(u).param(hash).query().listOfRows();
        if (!hit.isEmpty()) try { return audio(files.load((UUID) hit.get(0).get("file_id")), (String) hit.get(0).get("mime"), true); } catch (Exception ignored) { jdbc.sql("delete from voice_clips where user_id = ? and hash = ?").param(u).param(hash).update(); }
        int recent = jdbc.sql("select count(*) from voice_clips where user_id = ? and created_at > now() - interval '1 hour'").param(u).query(Integer.class).single();
        if (recent >= HOURLY) throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "That is a lot of speaking for one hour. The built-in voice will take over for now.");
        for (String eng : List.of("self", "elevenlabs")) {
            String vid = ids.get(eng); if (vid == null) continue;
            try {
                Object[] r = eng.equals("self") ? selfSpeak(vid, text) : paidSpeak(secrets.decrypt((String) row.get(0).get("paid_key_enc")), vid, text);
                byte[] a = (byte[]) r[0]; String mime = (String) r[1]; UUID fid = UUID.randomUUID(); files.save(fid, a);
                jdbc.sql("insert into voice_clips(user_id,hash,file_id,mime,provider) values (?,?,?,?,?) on conflict do nothing").param(u).param(hash).param(fid).param(mime).param(eng).update();
                return audio(a, mime, false);
            } catch (Exception e) { /* try the next engine */ }
        }
        return ResponseEntity.noContent().build();
    }
    private ResponseEntity<byte[]> audio(byte[] a, String mime, boolean cached) { return ResponseEntity.ok().header("X-Voice-Cache", cached ? "hit" : "miss").header("Cache-Control", "private, no-store").contentType(MediaType.parseMediaType(mime)).body(a); }

    // ---- engine adapters (the voice recording is only ever sent to the engine(s) set up above) ----
    private Object[] selfSpeak(String vid, String text) throws Exception {
        HttpResponse<byte[]> r = http.send(HttpRequest.newBuilder(URI.create(selfUrl + "/v1/speak")).timeout(Duration.ofSeconds(60)).header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(om.writeValueAsString(Map.of("voice_id", vid, "text", text)))).build(), HttpResponse.BodyHandlers.ofByteArray());
        return clip(r);
    }
    private String selfCreate(byte[] data, String mime) throws Exception {
        Multipart m = new Multipart(); m.file("audio", "sample" + ext(mime), mime, data); m.end();
        HttpResponse<String> r = http.send(HttpRequest.newBuilder(URI.create(selfUrl + "/v1/voices")).timeout(Duration.ofSeconds(120)).header("Content-Type", m.type()).POST(HttpRequest.BodyPublishers.ofByteArray(m.bytes())).build(), HttpResponse.BodyHandlers.ofString());
        if (r.statusCode() / 100 != 2) throw new IllegalStateException("HTTP " + r.statusCode()); String id = om.readTree(r.body()).path("voice_id").asText(""); if (id.isBlank()) throw new IllegalStateException("no voice id"); return id;
    }
    private void selfDelete(String id) throws Exception { http.send(HttpRequest.newBuilder(URI.create(selfUrl + "/v1/voices/" + java.net.URLEncoder.encode(id, StandardCharsets.UTF_8))).timeout(Duration.ofSeconds(10)).DELETE().build(), HttpResponse.BodyHandlers.discarding()); }
    private Object[] paidSpeak(String key, String vid, String text) throws Exception {
        HttpResponse<byte[]> r = http.send(HttpRequest.newBuilder(URI.create(paidUrl + "/v1/text-to-speech/" + java.net.URLEncoder.encode(vid, StandardCharsets.UTF_8))).timeout(Duration.ofSeconds(40)).header("xi-api-key", key).header("Accept", "audio/mpeg").header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(om.writeValueAsString(Map.of("text", text, "model_id", "eleven_multilingual_v2")))).build(), HttpResponse.BodyHandlers.ofByteArray());
        return clip(r);
    }
    private String paidCreate(String key, byte[] data, String mime) throws Exception {
        Multipart m = new Multipart(); m.field("name", "Livoriyo companion voice"); m.file("files", "sample" + ext(mime), mime, data); m.end();
        HttpResponse<String> r = http.send(HttpRequest.newBuilder(URI.create(paidUrl + "/v1/voices/add")).timeout(Duration.ofSeconds(90)).header("xi-api-key", key).header("Content-Type", m.type()).POST(HttpRequest.BodyPublishers.ofByteArray(m.bytes())).build(), HttpResponse.BodyHandlers.ofString());
        if (r.statusCode() == 401 || r.statusCode() == 403) throw new ApiException(HttpStatus.BAD_REQUEST, "The paid service did not accept that key.");
        if (r.statusCode() / 100 != 2) throw new IllegalStateException("HTTP " + r.statusCode()); String id = om.readTree(r.body()).path("voice_id").asText(""); if (id.isBlank()) throw new IllegalStateException("no voice id"); return id;
    }
    private void paidDelete(String key, String id) { try { http.send(HttpRequest.newBuilder(URI.create(paidUrl + "/v1/voices/" + java.net.URLEncoder.encode(id, StandardCharsets.UTF_8))).timeout(Duration.ofSeconds(10)).header("xi-api-key", key).DELETE().build(), HttpResponse.BodyHandlers.discarding()); } catch (Exception ignored) { } }
    private static Object[] clip(HttpResponse<byte[]> r) {
        if (r.statusCode() / 100 != 2) throw new IllegalStateException("HTTP " + r.statusCode());
        String ct = r.headers().firstValue("Content-Type").orElse("audio/mpeg").split(";")[0].trim(); if (!ct.startsWith("audio/")) throw new IllegalStateException("not audio");
        if (r.body().length < 200 || r.body().length > MAX_CLIP) throw new IllegalStateException("bad clip size"); return new Object[]{r.body(), ct};
    }
    private static String safe(Exception e) { String m = e.getMessage(); return m == null ? e.getClass().getSimpleName() : m.replaceAll("[\\r\\n]", " ").substring(0, Math.min(80, m.length())); }
    private static String ext(String mime) { return mime.contains("webm") ? ".webm" : mime.contains("ogg") ? ".ogg" : mime.contains("wav") ? ".wav" : mime.contains("mp4") || mime.contains("m4a") ? ".m4a" : mime.contains("mpeg") ? ".mp3" : ".bin"; }
    private static String hex(byte[] b) { return HexFormat.of().formatHex(b); }

    /** Minimal multipart/form-data writer. */
    static class Multipart {
        final String boundary = "----lifeos" + UUID.randomUUID().toString().replace("-", ""); final ByteArrayOutputStream out = new ByteArrayOutputStream();
        void field(String n, String v) throws Exception { out.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"" + n + "\"\r\n\r\n" + v + "\r\n").getBytes(StandardCharsets.UTF_8)); }
        void file(String n, String f, String ct, byte[] d) throws Exception { out.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"" + n + "\"; filename=\"" + f + "\"\r\nContent-Type: " + ct + "\r\n\r\n").getBytes(StandardCharsets.UTF_8)); out.write(d); out.write("\r\n".getBytes(StandardCharsets.UTF_8)); }
        void end() throws Exception { out.write(("--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8)); }
        String type() { return "multipart/form-data; boundary=" + boundary; } byte[] bytes() { return out.toByteArray(); }
    }
}
