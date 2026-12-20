#!/usr/bin/env bash
# API checks for the own-voice companion. Needs: backend on :8080 started with LIFEOS_VOICE_URL=http://127.0.0.1:9920 and LIFEOS_VOICE_PAID_URL=http://127.0.0.1:9920, fake_tts.py on 9920, postgres on 5433.
set -uo pipefail
A=http://localhost:8080/api/v1; F=http://127.0.0.1:9920; fail=0
ok(){ echo "PASS $1"; }; bad(){ echo "FAIL $1 ${2:-}"; fail=1; }
chk(){ if [ "$2" = "$3" ]; then ok "$1"; else bad "$1" "(got $2, want $3)"; fi; }
mk(){ curl -s -XPOST $A/auth/register -H 'Content-Type: application/json' -d "{\"email\":\"$1\",\"password\":\"correct-horse-battery\",\"displayName\":\"T\",\"timezone\":\"Asia/Kolkata\"}"; }
EM="v$(date +%s%N)@example.com"; R=$(mk $EM); TOK=$(echo $R|python3 -c 'import sys,json;print(json.load(sys.stdin)["accessToken"])'); H="Authorization: Bearer $TOK"
head -c 30000 /dev/urandom > /tmp/sample.webm
C=$(curl -s -H "$H" $A/me/companion/voice/consent); PH=$(echo $C|python3 -c 'import sys,json;print(json.load(sys.stdin)["phrase"])'); TK=$(echo $C|python3 -c 'import sys,json;print(json.load(sys.stdin)["token"])')
echo "$PH" | grep -q "my own voice" && ok "consent phrase issued" || bad "consent phrase"
chk "bad token rejected" "$(curl -s -o /dev/null -w %{http_code} -H "$H" -F audio=@/tmp/sample.webm\;type=audio/webm -F token=junk $A/me/companion/voice)" 400
chk "non-audio rejected" "$(curl -s -o /dev/null -w %{http_code} -H "$H" -F audio=@/tmp/sample.webm\;type=text/plain -F token=$TK $A/me/companion/voice)" 400
chk "tiny recording rejected" "$(head -c 100 /dev/urandom > /tmp/tiny.webm; curl -s -o /dev/null -w %{http_code} -H "$H" -F audio=@/tmp/tiny.webm\;type=audio/webm -F token=$TK $A/me/companion/voice)" 400
V0=$(curl -s $F | python3 -c 'import sys,json;print(len(json.load(sys.stdin)["voices"]))')
S=$(curl -s -H "$H" -F audio=@/tmp/sample.webm\;type=audio/webm -F token=$TK -F seconds=12 $A/me/companion/voice)
echo $S | python3 -c 'import sys,json;d=json.load(sys.stdin);assert d["has_sample"] and "self" in d["engines"]' && ok "sample saved, self-hosted voice created" || bad "save" "$S"
chk "owner can download their own recording" "$(curl -s -H "$H" $A/me/companion/voice/sample | cmp -s - /tmp/sample.webm && echo same)" same
chk "companion switched to cloned" "$(curl -s -XPUT -H "$H" -H 'Content-Type: application/json' -d '{"voice_source":"cloned"}' $A/me/companion | python3 -c 'import sys,json;print(json.load(sys.stdin)["voice_source"])')" cloned
code(){ curl -s -o /tmp/out.bin -D /tmp/hd.txt -w %{http_code} -XPOST -H "$H" -H 'Content-Type: application/json' -d "{\"text\":\"$1\"}" $A/me/companion/voice/speak; }
chk "speak returns audio" "$(code 'Hello there, how are you today?')" 200
head -c 4 /tmp/out.bin | grep -q RIFF && ok "audio is a WAV" || bad "wav"
grep -qi "x-voice-cache: miss" /tmp/hd.txt && ok "first call is a miss" || bad "miss"
N1=$(curl -s $F | python3 -c 'import sys,json;print(json.load(sys.stdin)["speaks"])')
code 'Hello there, how are you today?' >/dev/null; grep -qi "x-voice-cache: hit" /tmp/hd.txt && ok "repeat is a cache hit" || bad "cache hit"
chk "cache hit does not call the engine" "$(curl -s $F | python3 -c 'import sys,json;print(json.load(sys.stdin)["speaks"])')" "$N1"
curl -s -XPOST $F/control/fail >/dev/null; chk "all engines failing -> 204 (client uses built-in voice)" "$(code 'A different sentence entirely.')" 204; curl -s -XPOST $F/control/ok >/dev/null
chk "paid key without agreement rejected" "$(curl -s -o /dev/null -w %{http_code} -XPUT -H "$H" -H 'Content-Type: application/json' -d '{"api_key":"good-key-1234"}' $A/me/companion/voice/paid)" 400
chk "wrong paid key rejected" "$(curl -s -o /dev/null -w %{http_code} -XPUT -H "$H" -H 'Content-Type: application/json' -d '{"api_key":"wrong-key-0000","agree_send":true}' $A/me/companion/voice/paid)" 400
P=$(curl -s -XPUT -H "$H" -H 'Content-Type: application/json' -d '{"api_key":"good-key-1234","agree_send":true}' $A/me/companion/voice/paid)
echo $P | python3 -c 'import sys,json;d=json.load(sys.stdin);assert "elevenlabs" in d["engines"] and d["paid_key_hint"]=="…1234" and "good-key" not in json.dumps(d)' && ok "paid engine added, key never returned" || bad "paid" "$P"
curl -s -XPOST $F/control/fail >/dev/null; curl -s -o /dev/null -XPOST $F/control/ok >/dev/null
NV=$(curl -s $F | python3 -c 'import sys,json;print(len(json.load(sys.stdin)["voices"]))'); [ "$NV" = $((V0+2)) ] && ok "two engine voices exist" || bad "voices" "$NV vs $V0"
# child / safe-mode account
KID=$(mk "k$(date +%s%N)@example.com"); KT=$(echo $KID|python3 -c 'import sys,json;print(json.load(sys.stdin)["accessToken"])'); KU=$(echo $KID|python3 -c 'import sys,json;print(json.load(sys.stdin)["user"]["id"])')
psql -h localhost -p 5433 -U pgt lifeos -qAt -c "insert into experience_prefs(user_id,age_group) values ('$KU','under13') on conflict (user_id) do update set age_group='under13'" >/dev/null
KC=$(curl -s -o /dev/null -w %{http_code} -H "Authorization: Bearer $KT" $A/me/companion/voice/consent); chk "child account cannot start a recording" "$KC" 403
chk "child account cannot select cloned" "$(curl -s -o /dev/null -w %{http_code} -XPUT -H "Authorization: Bearer $KT" -H 'Content-Type: application/json' -d '{"voice_source":"cloned"}' $A/me/companion)" 403
chk "child status says not allowed" "$(curl -s -H "Authorization: Bearer $KT" $A/me/companion/voice | python3 -c 'import sys,json;print(json.load(sys.stdin)["allowed"])')" False
chk "no recording for others' accounts: delete wipes everything" "$(curl -s -XDELETE -H "$H" $A/me/companion/voice | python3 -c 'import sys,json;d=json.load(sys.stdin);print(d["has_sample"],d["source"])')" "False builtin"
chk "files and clips gone" "$(psql -h localhost -p 5433 -U pgt lifeos -qAt -c "select (select count(*) from voice_samples where user_id=(select id from users where email='$EM'))+(select count(*) from voice_clips where user_id=(select id from users where email='$EM'))")" 0
chk "engines told to delete" "$(curl -s $F | python3 -c 'import sys,json;print(len(json.load(sys.stdin)["deleted"])>=2)')" True
chk "speak after delete -> 204" "$(code 'Hello again')" 204
chk "cannot choose cloned without a sample" "$(curl -s -o /dev/null -w %{http_code} -XPUT -H "$H" -H 'Content-Type: application/json' -d '{"voice_source":"cloned"}' $A/me/companion)" 403
exit $fail
