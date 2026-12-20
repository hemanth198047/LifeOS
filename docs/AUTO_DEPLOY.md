# Automatic deploy to the server

Every push to `main` runs the tests (workflow `ci`). If they pass, workflow `deploy` connects to your server over SSH and runs `deploy/deploy.sh`, which pulls the new code, rebuilds, restarts and waits until the app answers. A failed test means no deploy. Until you add the secrets below, `deploy` does nothing and just shows a notice.

Set it up once (about 10 minutes).

## 1. On the server: make a key that can only deploy

```
ssh-keygen -t ed25519 -f /root/livoriyo_deploy -N "" -C "github-deploy"
echo 'command="cd /opt/Livoriyo && bash deploy/deploy.sh",restrict '"$(cat /root/livoriyo_deploy.pub)" >> /root/.ssh/authorized_keys
```
The `command=` part means this key can run only the deploy script and nothing else, even if it leaked.

Show the private key (you will copy all of it, including the BEGIN and END lines):
```
cat /root/livoriyo_deploy
```
Show the server's identity (copy the single line it prints):
```
ssh-keyscan -t ed25519 YOUR_SERVER_IP
```

## 2. On GitHub: add the secrets

Repository, then Settings, then Secrets and variables, then Actions, then New repository secret. Add:

| Name | Value |
|---|---|
| `DEPLOY_HOST` | your server's IP, for example `187.126.118.110` |
| `DEPLOY_USER` | `root` |
| `DEPLOY_SSH_KEY` | the whole private key from `cat /root/livoriyo_deploy` |
| `DEPLOY_KNOWN_HOSTS` | the line printed by `ssh-keyscan` (recommended; without it the server's identity is not checked) |

If the app is not in `/opt/Livoriyo`, also add a repository **variable** (not secret) `DEPLOY_PATH`.

After this, delete the private key file from the server: `rm /root/livoriyo_deploy` (GitHub keeps its own copy). Never paste the key in a chat.

## 3. Try it

Actions tab, then `deploy`, then Run workflow. Or push any change to `main`. The run log shows the same lines as running by hand.

## Run it by hand any time
```
cd /opt/Livoriyo && bash deploy/deploy.sh
```

## Good to know
- Deploys are one at a time. If you push twice quickly, the second waits.
- The first build after a big change can take 10 to 20 minutes on a small server.
- If the app does not become healthy in 3 minutes, the run fails and prints the last backend log lines. The previous containers are replaced, so fix forward by pushing a fix.
- Database changes (Flyway migrations) only move forward. Take a backup before risky releases (Part D of the deployment guide).
- The server must not have local edits to tracked files, or the update stops with a clear message. `.env` is untracked and is never touched.
