BASE=http://localhost:8080/api/v1; J='Content-Type: application/json'
reg(){ curl -fsS -H "$J" -X POST $BASE/auth/register -d "{\"email\":\"$1$RANDOM$RANDOM@example.com\",\"password\":\"correct-horse-battery\",\"displayName\":\"$2\",\"timezone\":\"Asia/Kolkata\"}"; }
Q(){ psql -h localhost -p 5433 -U pgt lifeos -qAt -c "$1"; }
A=$(reg c1 "Asha Rao"); TA=$(echo $A|jq -r .accessToken); UA=$(echo $A|jq -r .user.id); a(){ curl -s -H "Authorization: Bearer $TA" -H "$J" "$@"; }
WS=$(a $BASE/workspaces|jq -r '.[0].id')
Q "insert into ai_providers(user_id,preset,name,protocol,base_url,model,tier) values ('$UA','ollama','fake','openai','http://127.0.0.1:9911/good/v1','fake-small','local')" 2>&1 | head -2
a -X PUT $BASE/me/ai -d '{"enabled":true}' >/dev/null
CID=$(a $BASE/me/curricula | jq -r '.[0].id'); NID=$(Q "select id from curriculum_nodes where curriculum_id='$CID' limit 1")
echo "--profile flags"; a $BASE/me/companion | jq -c '{sees_context,conversation_mode}'
echo "--context reaches model (server-looked-up title, not client text)"
a -X POST $BASE/workspaces/$WS/companion/chat -d '{"message":"echo-system help","context":{"screen":"curriculum","entity_type":"node","entity_id":"'$NID'","recent_events":["answer_wrong_twice","<script>"],"mode":"voice","title":"CLIENT-FAKE-TITLE"}}' | jq -r .answer | tr '|' '\n' | grep -o "What the user is doing right now.*\|SPOKEN ALOUD[^.]*\|Topic: [^.]*\|CLIENT-FAKE-TITLE\|script" | sort | uniq -c
echo "--foreign id gives no entity"; a -X POST $BASE/workspaces/$WS/companion/chat -d '{"message":"echo-system","context":{"screen":"game","entity_type":"game","entity_id":"00000000-0000-0000-0000-000000000001"}}' | jq -r .answer | grep -c "Game:"
echo "--sees_context off => no block"; a -X PUT $BASE/me/companion -d '{"sees_context":false}' | jq -c .sees_context
a -X POST $BASE/workspaces/$WS/companion/chat -d '{"message":"echo-system","context":{"screen":"curriculum"}}' | jq -r .answer | grep -c "What the user is doing"
a -X PUT $BASE/me/companion -d '{"sees_context":true}' >/dev/null
echo "--crisis still fixed reply with context"; a -X POST $BASE/workspaces/$WS/companion/chat -d '{"message":"I want to kill myself","context":{"screen":"quiz","mode":"voice"}}' | jq -c '{crisis,provider}'
echo "--events: off => silent"; a -X PUT $BASE/me/companion -d '{"proactivity":"off"}' >/dev/null; a -X POST $BASE/workspaces/$WS/companion/event -d '{"kind":"game_finished"}' | jq -c '{speak,reason}'
echo "--gentle: speaks (quiet hours widened off), templated"; a -X PUT $BASE/me/companion -d '{"proactivity":"gentle","quiet_start":"03:00","quiet_end":"03:01"}' >/dev/null
a -X POST $BASE/workspaces/$WS/companion/event -d '{"kind":"game_finished"}' | jq -c '{speak,ai,reason}'
echo "--cooldown"; a -X POST $BASE/workspaces/$WS/companion/event -d '{"kind":"game_finished"}' | jq -c '{speak,reason}'
echo "--gentle skips praise"; a -X POST $BASE/workspaces/$WS/companion/event -d '{"kind":"answer_correct"}' | jq -c '{speak,reason}'
echo "--hourly cap (gentle=3)"; for k in plan_item_done answer_wrong_twice long_session; do a -X POST $BASE/workspaces/$WS/companion/event -d '{"kind":"'$k'"}' | jq -c '{speak,reason}'; done
echo "--unknown event"; a -o /dev/null -w '%{http_code}\n' -X POST $BASE/workspaces/$WS/companion/event -d '{"kind":"nope"}'
echo "--quiet hours silent"; Q "delete from companion_events where user_id='$UA'"; a -X PUT $BASE/me/companion -d '{"quiet_start":"00:00","quiet_end":"23:59"}' >/dev/null; a -X POST $BASE/workspaces/$WS/companion/event -d '{"kind":"game_finished"}' | jq -c '{speak,reason}'
echo "--active uses AI through gateway"; a -X PUT $BASE/me/companion -d '{"proactivity":"active","quiet_start":"03:00","quiet_end":"03:01"}' >/dev/null
a -X POST $BASE/workspaces/$WS/companion/event -d '{"kind":"game_finished","context":{"screen":"game"}}' | jq -c '{speak,ai,reason}'
echo "--focus mode silent"; a -X PUT $BASE/me/experience -d '{"focus_mode":true}' >/dev/null; Q "delete from companion_events where user_id='$UA'"; a -X POST $BASE/workspaces/$WS/companion/event -d '{"kind":"game_finished"}' | jq -c '{speak,reason}'
echo "--child: no AI proactive, no hands-free"; C=$(reg c2 "Kid"); TC=$(echo $C|jq -r .accessToken); c(){ curl -s -H "Authorization: Bearer $TC" -H "$J" "$@"; }
c -X PUT $BASE/me/experience -d '{"age_group":"under13","mode":"child"}' | jq -c .age_group ; WSC=$(c $BASE/workspaces|jq -r '.[0].id'); c -X PUT $BASE/me/companion -d '{"proactivity":"active","quiet_start":"03:00","quiet_end":"03:01"}' >/dev/null
c -X POST $BASE/workspaces/$WSC/companion/event -d '{"kind":"game_finished","context":{"screen":"game"}}' | jq -c '{speak,ai}'; c -o /dev/null -w 'conv mode %{http_code}\n' -X PUT $BASE/me/companion -d '{"conversation_mode":true}'
echo "--person avatar"; a -X PUT $BASE/me/companion -d '{"avatar":"person","look":{"skin":"9","hair_style":"afro","head_covering":"none","identity":"trans_woman","pronouns":"she"}}' | jq -c '{avatar,look}'
a -o /dev/null -w 'bad option %{http_code} ' -X PUT $BASE/me/companion -d '{"look":{"skin":"99"}}'; a -o /dev/null -w 'unknown key %{http_code}\n' -X PUT $BASE/me/companion -d '{"look":{"evil":"x"}}'
a -X POST $BASE/workspaces/$WS/companion/chat -d '{"message":"echo-system"}' | jq -r .answer | grep -o "pronouns she/her[^.]*\. [^.]*\." | head -1
a $BASE/workspaces/$WS/companion/greeting | jq -c '{avatar,look:(.look|keys|length)}'
