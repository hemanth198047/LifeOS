# Livoriyo: Putting It on the Internet

_A step-by-step guide for a Hostinger VPS (the website and the AI companion) and for your phone (the Android app). Written so that a ten-year-old could follow it._


## Read this first

**What you are going to do.** You will rent a small computer that lives in a data centre and never switches off (that is a "VPS"). You will put Livoriyo on it, give it a web address with a padlock (https), and then install the Livoriyo app on your phone so that both talk to that computer.

> **Be careful:** **Honest warning.** The files in this guide (the HTTPS front door, the firewall settings and the phone build) were written and checked for typing mistakes, but I could not rent a server or build the phone app from my own workspace. So the very first run on your VPS is also the first real test. If something does not look like the "You should see" box, go to the Troubleshooting part at the end, or copy the error to me and I will fix it.


### The map of this guide

- **Part A** Get your server ready (buy it, open it, install what is missing).
- **Part B** Choose the web address people will type.
- **Part C** Put Livoriyo on the server and start it.
- **Part D** Looking after it: backups, updates, logs.
- **Part E** The phone: install the Android app (and what to do on an iPhone).
- **Part F** When something goes wrong.
- **Part G** Safety checklist.


### What you need before you start

- A Hostinger account and a VPS plan (see Step A1).
- A Windows computer (this guide shows Windows commands) with internet.
- A credit or debit card for Hostinger. Everything else in this guide is free.
- About two hours, with a break while the server builds the app (10 to 20 minutes the first time).
- Optional: your own domain name, like mylife.com. If you do not have one, Part B shows a free trick.


### Five words you will meet

| Word | What it means for a kid |
|---|---|
| Server / VPS | A computer in a faraway building that is always on. You rent it. You control it by typing. |
| Terminal | A black window where you type commands. A command is one line of text you type, then press Enter. |
| Command | An order for the computer, like "make a folder". You copy it exactly and press Enter. |
| IP address | The street address of your server, four numbers like 203.0.113.10. |
| Domain | A name that is easier than the numbers, like mylife.com. DNS is the phone book that connects the name to the IP address. |


### How to type commands without mistakes

- Every grey box in this guide is a command. Copy the whole box and paste it. Do not retype it by hand.
- Words in CAPITAL LETTERS with underscores, like YOUR_IP or YOUR_DOMAIN, are blanks. Replace them with your own value, and remove nothing else.
- To paste in the Windows PowerShell window: right-click once. To paste in the Hostinger browser terminal: right-click and choose Paste, or press Ctrl+Shift+V.
- After pasting, press Enter. Wait until you see a new line that ends in a # sign or a $ sign. That means the computer finished.
- When you type a password, nothing shows on the screen. That is normal. Type it and press Enter.
- Never paste a secret (a password or a key) into chat or email. Nobody from Hostinger or from me will ever ask for it.


## Part A. Get your server ready


#### Step A1. Buy the VPS and pick the right computer

Why: the app has a database, a Java program and a website. They need memory (RAM).

- Go to hostinger.com, open "VPS hosting" and choose a plan. I recommend **KVM 2**: 2 CPU cores, 8 GB of RAM, 100 GB of disk. KVM 1 (1 core, 4 GB RAM) can work for one person, but the first build is slower and you must add extra swap (Step A6).
- Prices change often and Hostinger shows a discount for long plans, so look at the price on the page, not in this guide.
- When it asks for the operating system, choose **Ubuntu 24.04 with Docker**. Docker is the tool that runs Livoriyo, and this choice already has it installed.

> **Note:** If you already bought a VPS with a plain Ubuntu, that is fine too. Step A4 shows how to install Docker yourself. You can also change the system later: hPanel, VPS, Manage, then Settings, OS & Panel, Operating System. Warning: changing the system erases everything on the server.


#### Step A2. Find your server's IP address

Why: you need this "street address" for the next steps.

- Log in at hpanel.hostinger.com.
- Click **VPS** in the top menu.
- Click **Manage** next to your server.
- On the Overview page, find **SSH access**. It shows the IP address (four numbers like 203.0.113.10), the user name (root) and the password button.
- Write the IP address on paper. In this guide it is called YOUR_IP.


#### Step A3. Open the terminal (the black window)

Why: this is where you type commands to your server. There are two ways. Choose ONE.

**Way 1, easiest: the Browser terminal.**

- On the same Overview page, click the **Browser terminal** button (some screens just say Terminal). A new tab opens.
- If nothing opens, your browser blocked the pop-up. Allow pop-ups and redirects for hpanel.hostinger.com and click the button again.

**Way 2: from your Windows computer.**

- Press the Windows key, type **PowerShell**, press Enter. A blue or black window opens.

```bash
ssh root@YOUR_IP
```

- The first time, it asks "Are you sure you want to continue connecting?" Type **yes** and press Enter.
- Then type the server password and press Enter (nothing shows while you type).

> **You should see:** A line like root@srv123456:~# . The ~ means you are in the home folder. You are now "inside" your server.

> **If it does not work:** "Connection timed out": check the IP address. "Permission denied": the password is wrong. In hPanel, the SSH access box has a button to change the root password.


#### Step A4. Check that Docker is installed

Why: Docker runs the whole app in neat boxes called containers.

```bash
docker --version
docker compose version
```

> **You should see:** Two lines, like "Docker version 27.x" and "Docker Compose version v2.x". If you see both, skip the rest of this step.

> **If it does not work:** If you see "command not found", install Docker with these two commands, then run the two check commands above again.

```bash
curl -fsSL https://get.docker.com -o get-docker.sh
sh get-docker.sh
```

> **Note:** If "docker compose version" says compose is not a command, run: apt-get install -y docker-compose-plugin


#### Step A5. Update the server and install two small tools

Why: security updates, plus git (downloads the app) and ufw (the firewall).

```bash
apt-get update
apt-get -y upgrade
apt-get install -y git ufw
```

> **You should see:** Lots of text scrolling. It ends when the # line comes back. If a purple screen asks which services to restart, press Enter.


#### Step A6. Add extra memory (swap) so the build does not run out

Why: building the app uses a lot of memory for a short time. Swap is a safety cushion on the disk.

```bash
free -h
```

Look at the line that starts with Swap. If it already shows 2 GB or more, skip the rest of this step. If it shows 0B, paste this whole box:

```bash
fallocate -l 4G /swapfile
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
free -h
```

> **You should see:** The Swap line now says about 4.0Gi.


#### Step A7. Turn on the firewall

Why: a firewall is a locked gate. We open only three doors: 22 (so you can log in), 80 and 443 (so people can visit the website).

```bash
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw --force enable
ufw status
```

> **You should see:** "Status: active" and a list that includes 22, 80 and 443.

> **Note:** Docker can open doors by itself and ignore this firewall. That is why Step C3 also tells Livoriyo to listen only inside the server, so the only way in is through the HTTPS front door.


## Part B. Choose the web address

Microphone and voice only work on a secure address that starts with https. A plain http://YOUR_IP address will NOT work for voice, and the phone app and the browser would both complain. So we need a name. Choose Way 1 or Way 2.


#### Step B1. Way 1 (best): use your own domain

Why: a domain you own is the most reliable.

- If you bought the domain at Hostinger: in hPanel click **Domains**, then **Manage** next to your domain, then **DNS / Nameservers** on the left, then the DNS records tab.
- If the domain is at another company, open that company's DNS settings instead (the page is often called DNS, Zone or Records).
- Delete any old A, AAAA or CNAME records whose name is @ (the main name). Hostinger's own guide for this says to delete the old ones first.
- Add a new record: **Type A**, **Name @**, **Points to YOUR_IP**, TTL default. Save.
- Optional: add a second A record with Name **www** and the same IP.
- Wait. It can take a few minutes, and up to 24 hours.

Check it from the server terminal (replace YOUR_DOMAIN, for example mylife.com):

```bash
getent hosts YOUR_DOMAIN
```

> **You should see:** A line that starts with your IP address. If it shows nothing or a different IP, wait ten minutes and try again.


#### Step B2. Way 2 (free, no domain): use an sslip.io name

Why: sslip.io is a free service that turns an IP address into a name. If your IP is 203.0.113.10, the name 203-0-113-10.sslip.io points to it. Replace each dot with a dash and add .sslip.io.

For the example IP the name would be 203-0-113-10.sslip.io, but use YOUR own IP written the same way. To check it, replace YOUR-IP-WITH-DASHES in this command:

```bash
getent hosts YOUR-IP-WITH-DASHES.sslip.io
```

> **Note:** This trick is shared by many people, so the free certificate can sometimes be refused. I could not test it. If the padlock never appears (Part F), buy a cheap domain; Way 1 is more reliable.

From now on this guide calls your address **YOUR_DOMAIN** (for example mylife.com or 203-0-113-10.sslip.io). Do not write https:// in front of it when a command asks for it.


## Part C. Put Livoriyo on the server and start it


#### Step C1. Download Livoriyo

Why: this copies the app from GitHub into a folder on your server. We use the folder /opt, which is where extra programs usually live.

```bash
cd /opt
git clone https://github.com/hemanth198047/LifeOS.git Livoriyo
cd /opt/Livoriyo
pwd
ls
```

> **You should see:** pwd prints /opt/Livoriyo. ls lists names like backend, web, mobile, docs, docker-compose.yml, lifeos. If you see these, you are in the right folder.

> **If it does not work:** If git says "repository not found", the project may have been made private. Tell me and I will give you a safe read-only key method. Do not paste your GitHub password or token anywhere.


#### Step C2. Check that the start script works

Why: ./livoriyo is one program that starts and stops everything.

```bash
chmod +x lifeos
./livoriyo doctor
```

> **You should see:** A green line like "Docker 27.x / 2.x ready".


#### Step C3. Create the settings file (.env) with secret passwords

Why: .env is the settings file. It holds the database password and the key that signs logins. The two secrets are made randomly right now, by the computer, and nobody sees them.

Paste this whole box exactly (it makes the file and the two secrets):

```bash
cd /opt/Livoriyo
sed -e "s/^DB_PASSWORD=.*/DB_PASSWORD=$(openssl rand -hex 16)/" -e "s/^JWT_SECRET=.*/JWT_SECRET=$(openssl rand -hex 32)/" .env.example > .env
```

Now add the three public-server settings. Replace YOUR_DOMAIN in the second line, then paste all four lines:

```bash
echo "" >> .env
echo "BIND_ADDR=127.0.0.1" >> .env
echo "DOMAIN=YOUR_DOMAIN" >> .env
echo "COMPOSE_FILE=docker-compose.yml:docker-compose.prod.yml" >> .env
```

What these do: BIND_ADDR keeps the app and its API hidden inside the server. DOMAIN is your address. COMPOSE_FILE adds the HTTPS front door (a program called Caddy that gets a free padlock certificate).

Look at the end of the file to check it (do not copy this output anywhere, it contains secrets):

```bash
tail -n 8 .env
```

> **You should see:** The last lines show BIND_ADDR=127.0.0.1, DOMAIN=your name and COMPOSE_FILE=... If DOMAIN has "https://" in it or a typo, fix it by running the DOMAIN line again after removing the bad line with: sed -i "/^DOMAIN=/d" .env


#### Step C4. Save a safe copy of the settings file

Why: if you lose the secrets in .env, the saved files in the app can never be opened again. This is the most important backup.

```bash
mkdir -p /root/backups
cp /opt/Livoriyo/.env /root/backups/env-first-copy.txt
```

Then copy it to your own Windows computer. Open a NEW PowerShell window on your computer (not the server) and run:

```bash
mkdir $HOME\Documents\lifeos-backup
scp root@YOUR_IP:/root/backups/env-first-copy.txt $HOME\Documents\lifeos-backup\
```

> **You should see:** A progress line and then the file appears in your Documents folder, in the lifeos-backup folder. Keep it private, like a house key.


#### Step C5. Start Livoriyo

Why: this builds the app and starts the database, the backend, the website and the HTTPS front door.

```bash
cd /opt/Livoriyo
./livoriyo up
```

> **You should see:** Lots of text for 10 to 20 minutes the first time (it downloads and builds). At the end green text says "Livoriyo is running" and a line "Public: https://YOUR_DOMAIN".

> **If it does not work:** If your connection drops (the Browser terminal sometimes does), just open the terminal again, go to the folder with "cd /opt/Livoriyo" and run "./livoriyo up" again. It continues where it stopped. If you see "Killed" or "out of memory", do Step A6 (swap) and run it again.


#### Step C6. Check that every part is healthy

```bash
./livoriyo status
```

> **You should see:** Four lines: db, backend, web and caddy. Each says "running" or "healthy".

```bash
curl -s https://YOUR_DOMAIN/api/v1/system/info
```

> **You should see:** A short piece of text that contains "Livoriyo" and a schemaVersion number.


#### Step C7. Open your app and make the first account

Why: the very first account becomes the administrator (the boss of the app).

- On your computer, open Chrome or Edge and go to https://YOUR_DOMAIN . You should see a padlock.
- Click to create an account. Use a real email and a long password you will remember. Write it somewhere safe.
- There is no "forgot password by email" in the app yet, so a lost password cannot be reset by email.


#### Step C8. Close sign-ups so strangers cannot make accounts

Why: right now anyone who finds your address could register. Do this after you and your family have registered.

```bash
cd /opt/Livoriyo
sed -i "s/^LIFEOS_REGISTRATION_OPEN=.*/LIFEOS_REGISTRATION_OPEN=false/" .env
./livoriyo up
```

> **You should see:** It restarts quickly. A stranger who now tries to register gets an error instead of an account. To let a family member in later, set it back to true, run ./livoriyo up, let them register, then close it again.


#### Step C9. Turn on the AI

Why: the companion can talk without AI for greetings, but real chat needs an AI provider.

- In the app go to **Settings**, then **AI**.
- Turn AI on and add a provider. Free providers are tried first. Follow the on-screen text for each provider to get a free key from that provider's own website, and paste it into the box there (it is stored encrypted).
- A VPS with 8 GB of RAM is too small to run a big AI model itself, so use an online provider.


#### Step C10. Try the microphone

Why: this is the thing that was broken on plain http. It works on https.

- Open **Companion** in the app, click the microphone.
- The browser asks "Allow microphone?" Click **Allow**. If you clicked Block earlier, click the padlock next to the address, change Microphone to Allow, and reload the page.


## Part D. Looking after your server


### Everyday commands

Always first go to the folder:

```bash
cd /opt/Livoriyo
```

| What you want | Command |
|---|---|
| See if everything runs | ./livoriyo status |
| Watch what the app is saying (Ctrl+C to leave) | ./livoriyo logs backend |
| Watch the front door (certificate problems) | docker compose logs --tail=100 caddy |
| Stop everything (data is kept) | ./livoriyo down |
| Start again | ./livoriyo up |
| Restart after changing .env | ./livoriyo up |

> **Note:** If the server restarts, everything starts again by itself.


### Update Livoriyo to a newer version

```bash
cd /opt/Livoriyo
git pull
./livoriyo up
```

> **You should see:** git pull prints what changed. ./livoriyo up rebuilds only what changed. Your data stays.


### Automatic backups every night

Why: a server can break. This saves a copy of the database, the uploaded files and your settings each night and keeps 14 days. Paste the whole box at once:

```bash
cat > /root/lifeos-backup.sh <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
cd /opt/Livoriyo
d=$(date +%F)
mkdir -p /root/backups
docker compose exec -T db pg_dump -U lifeos lifeos | gzip > /root/backups/db-$d.sql.gz
docker run --rm -v lifeos_lifeos-files:/data -v /root/backups:/backup alpine tar czf /backup/files-$d.tgz -C /data .
cp .env /root/backups/env-$d.txt
find /root/backups -type f -mtime +14 -delete
EOF
chmod +x /root/lifeos-backup.sh
/root/lifeos-backup.sh
ls -lh /root/backups
(crontab -l 2>/dev/null; echo "30 2 * * * /root/lifeos-backup.sh") | crontab -
```

> **You should see:** ls shows files named db-DATE.sql.gz, files-DATE.tgz and env-DATE.txt. The last line makes it run every night at 2:30.

> **Be careful:** Backups that live only on the same server are lost if the server is lost. Once a month copy /root/backups to your own computer with the scp command from Step C4 (use scp -r). In hPanel you can also turn on Hostinger's own server backups or snapshots if your plan has them.


### If you ever need to restore the database

```bash
cd /opt/Livoriyo
gunzip -c /root/backups/db-DATE.sql.gz | docker compose exec -T db psql -U lifeos lifeos
```

> **Note:** Replace DATE with the date in the file name. Do this on a fresh, empty database. Ask me for help the first time.


Tip: updates can be automatic after every push (docs/AUTO_DEPLOY.md), and the apps tell people when a new version is ready (docs/AUTO_UPDATE.md).

## Part E. The phone

**Two ways. You can use both.**

- **Way 1, the quick one (Android and iPhone): the website as an app.** On your phone open https://YOUR_DOMAIN in Chrome (Android) or Safari (iPhone). Android: tap the three dots, then "Install app" or "Add to Home screen". iPhone: tap the Share button, then "Add to Home Screen". It gets an icon like a real app. The app can speak out loud. Listening with the microphone works on Android; on an iPhone, listening inside a home-screen web app is unreliable and I have not verified it, so if it does not work, use the same page in the Safari browser instead.
- **Way 2, the real Android app (APK).** It works without internet for your own notes and tasks, and syncs with your server when it can. Steps E1 to E8 below.
- **iPhone real app:** an installable iPhone build needs a paid Apple Developer membership and extra steps (TestFlight). I do not recommend that for now. Use Way 1 on iPhone.

> **Note:** The Android app cannot run inside the "Expo Go" test app, because voice listening needs a real build. So we make an APK, which is an installable file.


#### Step E1. Install two programs on your Windows computer

Why: Node.js runs the build tools. Git downloads the app code.

- Open nodejs.org and download the **LTS** version. Run it, click Next until Finish.
- Open git-scm.com, download Git for Windows, run it, click Next until Finish.
- Close and reopen PowerShell so it notices them.

```bash
node -v
git --version
```

> **You should see:** Two version numbers (for example v22.x and git version 2.x).


#### Step E2. Make a free Expo account

Why: Expo's build service (called EAS) turns the code into an APK on its computers, so you do not need Android Studio.

- Go to expo.dev, click Sign up, and finish. Remember the user name and password.


#### Step E3. Download the code and prepare the phone project

Why: the phone app lives in the "mobile" folder of the project.

```bash
cd $HOME\Documents
git clone https://github.com/hemanth198047/LifeOS.git Livoriyo
cd Livoriyo\mobile
npm install
```

> **You should see:** npm install runs a few minutes and may print yellow warnings. That is normal. It ends without a red ERROR.


#### Step E4. Install the build tool and log in

```bash
npm install -g eas-cli
eas login
```

- eas login asks for your Expo email or user name and password. Type them (the password will not show).

> **You should see:** "Logged in" with your user name.


#### Step E5. Link the project to your Expo account

Why: this writes a project number into app.json. That is expected.

```bash
eas init
```

- It asks to create a project. Press **Y** and Enter. If it asks for a name, press Enter to accept.


#### Step E6. Build the APK

Why: this sends the code to Expo's computers and gets back an installable file.

```bash
eas build --platform android --profile preview
```

- If it asks "Generate a new Android Keystore?" press **Y** (that is your signing key; Expo keeps it for you).
- If it warns about uncommitted changes, choose to continue.
- It then waits in a queue and builds. On the free plan the wait can be long (from minutes to over an hour). You can close the window and check the page on expo.dev under your project, Builds.

> **You should see:** At the end: a link and a QR code for the finished APK, and the build page on expo.dev shows "Finished".

> **If it does not work:** If it stops with an error, copy the last 30 lines and send them to me. I could not run this build from my workspace, so a first-time snag is possible.


#### Step E7. Install the APK on your phone

Why: this is how the file becomes an app.

- On your phone open the link from the build page (or scan the QR code with the camera).
- Tap **Download**. Chrome may say the file can harm your device: tap Download anyway. It is your own app.
- Open the downloaded file. Android asks for permission to "Install unknown apps" for Chrome: turn it on, go back, tap **Install**.
- If Google Play Protect says "App not scanned", tap **Install anyway**.

> **You should see:** An app called Livoriyo appears in your app list.


#### Step E8. Connect the app to your server

Why: the phone app works alone, but connecting it keeps phone and web in step.

- Open Livoriyo on the phone and open **Settings** (in the bottom bar, or under **More** if you do not see it).
- Find "Sync with your Livoriyo server".
- In **Server address** type https://YOUR_DOMAIN (with https://, no slash at the end).
- Type your email and password (use the same account as on the web), choose sign in, and tap the button.
- When it asks for the microphone, tap **While using the app**.

> **You should see:** The Settings screen now shows your email and the server address with a cloud check mark.

> **If it does not work:** "Not a Livoriyo server": the address is wrong or the website is not reachable. Open https://YOUR_DOMAIN in the phone's browser first. If the page opens there, try again.


#### Step E9. Updating the phone app later

When I change the app, you rebuild. Step E5 changed one file on your computer (app.json), so first put your change aside, update, then put it back. In PowerShell:

```bash
cd $HOME\Documents\Livoriyo\mobile
git stash
git pull
git stash pop
npm install
eas build --platform android --profile preview
```

Then install the new APK over the old one. Your data stays. If git stash pop complains, send me the message.

Animated characters need their video files on the server. Put them in web/public/avatars as described in docs/AVATAR_VIDEO_PROMPTS.md, then run git pull and ./livoriyo up on the server.


## Part F. When something goes wrong

| What you see | What it usually means and what to do |
|---|---|
| The address does not open at all | DNS has not updated yet (Step B), or the firewall is closed (run: ufw status). Check ./livoriyo status shows caddy running. |
| Browser says "not secure" or a certificate error | Caddy could not get the free certificate yet. Run: docker compose logs --tail=100 caddy. The usual reasons: the domain does not point to YOUR_IP yet, ports 80/443 are blocked, or the sslip.io name was refused (use a real domain). |
| "502 Bad Gateway" or the page spins | The app is still starting. Wait two minutes. If it stays, run: ./livoriyo logs backend |
| "Killed", "out of memory", build stops | Add swap (Step A6) or use a bigger plan, then run ./livoriyo up again. |
| "permission denied" when running docker | You are not root. Run: sudo -i , then try again. |
| "Bind for 0.0.0.0:80 failed: port is already allocated" | Another program uses port 80. Run: ss -ltnp \| grep -E ":80\|:443" , stop that program, then ./livoriyo up. |
| Microphone says blocked | You are on http instead of https, or you clicked Block before. Use https://YOUR_DOMAIN and set Microphone to Allow in the padlock menu. |
| I forgot the admin password | There is no email reset yet. Tell me and I will give you a safe database command to set a new one. |
| The disk is full | Run: df -h then docker system prune -f (this removes unused build leftovers, not your data). Keep old backups short. |
| The phone app cannot connect | Open https://YOUR_DOMAIN in the phone browser. If that fails, fix the website first. Use the exact address with https://. |

To see everything at once, run these two and send me the output (hide nothing except secrets):

```bash
cd /opt/Livoriyo
./livoriyo status
docker compose logs --tail=50 backend caddy
```


## Part G. Safety checklist

- Revoke the old GitHub token that was pasted into our first chat: github.com, Settings, Developer settings, Personal access tokens, Delete. It is not needed for anything in this guide.
- Never put .env, your passwords or keys in chat, email or screenshots.
- Keep the .env backup copy (Step C4) in a safe place.
- Keep sign-ups closed (Step C8) unless you are adding someone.
- Change the root password in hPanel to a long one, and keep it in a password manager.
- Every month: git pull and ./livoriyo up (updates), and copy backups to your computer.
- The companion is always an AI. Child accounts use safe mode and never send a child's data to paid AI services.


### What I could not test from here

- A real Hostinger VPS, the HTTPS front door (Caddy) and the free certificate.
- The Docker firewall settings on a real server.
- The phone build with EAS and installing on a real phone.
- The real voice engines and the sound of the voice on your devices.

The settings files were checked for correct writing with Docker's own checker, and the app, the tests and the build pass in the project's automatic checks. Report anything that differs from the "You should see" boxes and I will fix the guide.


### Where the Hostinger facts came from

- Hostinger: How to use the Docker VPS template (Ubuntu 24.04 with Docker pre-installed): hostinger.com/support/8306612-how-to-use-the-docker-vps-template-at-hostinger/
- Hostinger: How to use the Browser terminal: support.hostinger.com/en/articles/7978544-how-to-use-the-browser-terminal
- Hostinger: How to point a domain to your VPS (A records for @ and www): hostinger.com/support/1583227-how-to-point-a-domain-to-your-vps-at-hostinger/
- Hostinger: OS & Panel, Operating System menu (from the template guides): hostinger.com/support/how-to-use-the-cloudron-vps-template-at-hostinger/
- Plan sizes (KVM 2 = 2 vCPU, 8 GB RAM, 100 GB NVMe) as reported on hostinger.com/pricing/vps-hosting and independent reviews.

