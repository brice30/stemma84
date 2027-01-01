# Installation

*[Version française](../installation.md)*

> **Before opening the server to the Internet**: create the owner account, turn on two-factor authentication and confirm the site's address (see [Access from outside](#access-from-outside)). See [backups-and-security.md](backups-and-security.md).

Stemma84 is published as a **ready-made Docker image**, built by GitHub for each new version: `ghcr.io/brice30/stemma84`, for Intel/AMD and ARM processors. There is no need to copy the code: on a Synology, everything is done in Container Manager; elsewhere, the `docker-compose.yml` file is enough.

## Synology (Container Manager)

On a Synology, Stemma84 is a **simple container**, created and set up entirely in Container Manager: no project, no file, no SSH. The port, the network and the variables can be changed at any time in Container Manager.

### Install

1. **Prepare the folders**: with File Station, create `docker/stemma84`, and inside it two empty folders, `data` and `sauvegardes` (backups; the name is up to you).
2. **Download the image**: Container Manager → **Registry** → search for `kr0nos84/stemma84` → **Download**, tag `latest`.
3. **Create the container**: **Image** tab → choose `kr0nos84/stemma84:latest` → **Run**.
   - Container name: `stemma84`;
   - tick **Enable auto-restart**;
   - recommended: tick **Enable resource limitation** and set the **memory limit** to `1024` MB. Stemma84 reads this limit when it starts and adapts to it; above all, it stops the container from taking memory away from Plex or Drive. See [Memory and record images](#memory-and-record-images);
   - **Port settings**: container port `8484`, and **type** the local port `8484` (or another one if it is taken). Left on "Auto", Container Manager picks a random port (`32768` for example) and the application does not answer at the expected address;
   - **Volume settings** (Add folder): `docker/stemma84/data` mounted on `/data`, and `docker/stemma84/sauvegardes` mounted on `/backups`;
   - **Environment**: `TZ` is `Europe/Paris` in the image; change it if you live in another time zone. Nothing else to add: backups go by themselves to the folder mounted on `/backups`. The other possible variables are in [Settings](#settings).
   - **Network**: leave `bridge`.
   - Finish: the container starts.
4. **Open the application**: `http://<NAS-address>:8484` from a computer on the local network, and create the **owner account**. The **setup code** it asks for is in the container's **Log** tab, or, with File Station, in `docker/stemma84/data/code-installation.txt`.

The database and the media are in `docker/stemma84/data`, the backups in `docker/stemma84/sauvegardes`. To put the backups on another volume, mount a folder of that volume on `/backups`.

### Change the port, the network or a variable

**Container** tab → `stemma84` → **Stop**, then **Action** → **Edit**: local port, network (`bridge`, `host` or one you created), memory limit, folders and variables. Save, then **Start**. Your data does not move.

- The **local port** is the one you type in the browser; the container port stays `8484`.
- With the **`host`** network there is no port mapping: the container listens directly on the NAS port. To change it, set the `STEMMA_PORT` variable (for example `8585`).

### Updating on a Synology

When a version comes out, the **Image** tab shows "Update available" next to `kr0nos84/stemma84`. Click **Update**: Container Manager downloads the new image and recreates the container with the same settings. Then check the version number: it is shown below the sign-in screen, and at the top left once signed in.

**Does Stemma84 ask you to create an account after an update?** Do not create it: the tree is not erased, the container no longer finds its data folder (so it starts on an empty database). An update never deletes the database; a copy is even made before each version change. Stop the container → **Action** → **Edit** → **Volume settings**: check that `docker/stemma84/data` is mounted on `/data` (and `docker/stemma84/sauvegardes` on `/backups`), correct it, then start again. When the backup folder is connected but not the data folder, the account creation screen says so in red.

### Coming from a project installation

If Stemma84 was installed as a **project** (versions up to 0.6.0):

1. **Project** → `stemma84` → **Stop**, then **Action** → **Delete**. Do not tick any box offering to erase files: the `docker/stemma84` folder must stay.
2. **Container** tab: delete the remaining containers whose name contains `stemma84` (for example `xxxxxxxx_stemma84`). Your data is not in the containers.
3. Follow [Install](#install) from step 2, with the **same folders** `data` and `sauvegardes`: Stemma84 finds the tree, the accounts and the backups again. The `docker-compose.yml` file of the folder is no longer used and can be deleted.

**When is a new version ready?** After each push to GitHub, the **Actions** tab of the repository shows the check in progress; the image is published when everything is green (allow 15 to 30 minutes).

## Proxmox and other machines with Docker

In a VM or an LXC container with Docker (or a server, a PC), the simplest is the `docker-compose.yml` file: put it in a folder with two empty folders, `data` and `sauvegardes`, then:

```
docker compose up -d
```

The application answers at `http://<machine-address>:8484`. All the settings are in this file, which any editor can change; run `docker compose up -d` again after a change.

- **Port**: change the left-hand number in `"8484:8484"` (for example `"8585:8484"`).
- **Network**: by default, Docker creates a network for Stemma84. To connect it to an existing network (your reverse proxy's, for example), add `networks: [network_name]` under the service and, at the end of the file, `networks: { network_name: { external: true } }`. To listen directly on the machine, replace the `ports` section with `network_mode: host` and set `STEMMA_PORT`.
- **Variables**: `environment` section (list in [Settings](#settings)).
- **Updating**: see [Updating](#updating).

To do everything with the mouse, as in Container Manager, install **Portainer** (or a similar tool): ports, network, variables and updates are handled in its interface.

**Building it yourself from the code**: clone the repository and, in `docker-compose.yml`, replace the `image` and `pull_policy` lines with the `build` section given as a comment, then `docker compose up -d --build`. The build takes 5 to 15 minutes and downloads the public files of Insee and La Poste for the catalogues.

## Step by step on Ubuntu

For a PC, a virtual machine or a rented server running Ubuntu. The first method is done almost entirely **with the mouse**.

> **Server rented on the Internet** (OVH, for example): type no password there until the address is in https, and do not leave ports 8484 and 9443 open to everyone. See [Access from outside](#access-from-outside). The `ufw` firewall does not block the ports published by Docker: write `"127.0.0.1:8484:8484"` instead of `"8484:8484"` when the reverse proxy is on the same machine.

### With the mouse, using Portainer

Portainer is a web page that drives Docker. If you already have it, go to step 3.

1. **Open the Terminal** (Ctrl+Alt+T), or connect to the server, and install Docker. Paste the lines, press Enter and give your Ubuntu password when asked (nothing shows while you type, that is normal):

```bash
sudo apt update && sudo apt install -y curl
curl -fsSL https://get.docker.com | sudo sh
```

2. **Install Portainer**, the same way. This is the last time the Terminal is needed:

```bash
sudo docker volume create portainer_data
sudo docker run -d --name portainer --restart=always -p 9443:9443 -v /var/run/docker.sock:/var/run/docker.sock -v portainer_data:/data portainer/portainer-ce:lts
```

3. In a browser, open `https://<machine-address>:9443` (on the machine itself: `https://localhost:9443`). The browser warns about an unknown certificate: this is expected, continue. Create Portainer's administrator account without waiting (after a few minutes, Portainer has to be restarted), then choose the **local** environment.
4. **Stacks** → **Add stack**. Name: `stemma84`. In **Web editor**, paste the text below, then **Deploy the stack**:

```yaml
services:
  stemma84:
    image: kr0nos84/stemma84:latest
    restart: unless-stopped
    init: true
    stop_grace_period: 20s
    mem_limit: 1g
    ports:
      - "8484:8484"
    volumes:
      - /opt/stemma84/data:/data
      - /opt/stemma84/sauvegardes:/backups
    environment:
      - TZ=Europe/Paris
      - STEMMA_BACKUP_DIR=/backups
```

5. **Containers** → log icon (**Logs**) next to Stemma84: note the **setup code**.
6. Open `http://<machine-address>:8484`, type the code and create the owner account.

The tree and images are in `/opt/stemma84/data`, the backups in `/opt/stemma84/sauvegardes`. To update: **Stacks** → `stemma84` → **Editor** → **Update the stack**, with *Re-pull image*.

### On the command line

Install Docker (step 1 above), then:

```bash
mkdir -p ~/stemma84/data ~/stemma84/sauvegardes
cd ~/stemma84
curl -fsSLO https://raw.githubusercontent.com/brice30/stemma84/main/docker-compose.yml
sudo docker compose up -d
sudo docker compose logs
```

The last command shows the setup code. Then open `http://<machine-address>:8484`.

## Updating

On a Synology, see [Updating on a Synology](#updating-on-a-synology): one click in Container Manager.

Elsewhere, Docker does not update containers by itself: you do it when you decide to, in the folder that holds `docker-compose.yml` (or with the matching button in Portainer):

```
docker compose pull && docker compose up -d
```

(`sudo` before each `docker` if your account is not in the docker group.) The first command downloads the latest image, the second replaces the container; the `data` and `sauvegardes` folders are not touched. Then:

- reload the Stemma84 page (an orange button offers it if needed) and check the **version number** shown at the top left;
- before changing the database, the new version makes a **copy** of it in `data/avant-mise-a-jour/` (the last three are kept; an update that fails and starts again keeps its first copy). To go back: stop the container, replace `data/stemma84.db` with one of these copies renamed `stemma84.db`, then start it again with the old version. A version that is too old refuses to open a more recent database, without touching it.

With Portainer: **Stack** → **Update the stack** with the *Re-pull image* option.

**Being told about new versions**: Container Manager (**Image** tab), Portainer and most tools report "update available" for **Docker Hub** images. So use the image `kr0nos84/stemma84:latest` (Docker Hub) rather than `ghcr.io/brice30/stemma84:latest`; the two are identical.

**Publishing to Docker Hub too** (repository owner, once): create an account on hub.docker.com, then an access token (**Account settings → Personal access tokens**, *Read & Write* rights). In the GitHub repository, **Settings → Secrets and variables → Actions → New repository secret**: `DOCKERHUB_USERNAME` (the account name) and `DOCKERHUB_TOKEN` (the token). From the next publication, the image also goes to Docker Hub.

**Container name** (`docker-compose.yml` file): Docker names it `stemma84-stemma84-1` (folder name, service name, then a number). The file deliberately sets no name (`container_name`): a fixed name prevents Docker from replacing the container while the old one is not gone yet, and leaves a container with an odd name, `xxxxxxxx_stemma84`. If you copied an old version of the file, **delete the line `container_name: stemma84`**.

**If a container named `xxxxxxxx_stemma84` remains anyway**, in the project folder (your data is not in the container, it does not move):

```
docker compose down
docker rm -f $(docker ps -aq --filter "name=stemma84")
docker compose up -d
```

These renamed containers mostly appeared on Synology with a project, which is why Stemma84 is now installed there as a simple container.

## Access from outside

1. Set up your reverse proxy (DSM's: Control Panel → Login Portal → Advanced → Reverse Proxy; or Nginx Proxy Manager, Caddy, Traefik…) to send your domain name over **HTTPS** to port 8484 of the machine. Never open port 8484 directly to the Internet.
2. Open Stemma84 at its new https address, with the owner account. A banner asks whether this is the address of your site: answer **Yes, it is**. Stemma84 remembers the address and the proxy, without a restart.
3. Two-factor authentication then becomes mandatory for the owner account: have your phone's authenticator app ready.

**Setting the address through the variables** (optional): if either is filled in, they take precedence and the banner never appears. A server already set up this way has nothing to change. On a Synology: container stopped → **Action** → **Edit** → environment variables; elsewhere, in `docker-compose.yml`.

- `STEMMA_TRUST_PROXY`: the proxy's address as seen from the container. With the DSM proxy and the `bridge` network, it is the gateway of that network, shown in Container Manager → **Network** (for example `172.17.0.1`). With a proxy that is itself in a container (Nginx Proxy Manager…), give the range of its network (for example `172.17.0.0/16`).
- `STEMMA_PUBLIC_URL`: the public https address of the site, without a trailing `/` (`https://genealogy.example.org`). The Claude connector needs it (see [ai-mcp.md](ai-mcp.md)).

Restart the container.

## Folder permissions

In the container, the server runs as an unprivileged user (`node`, number 1000). At start-up, the container automatically gives that user the data and backup folders, even when Docker or DSM created them.

The **`import`** folder of the data folder (`docker/stemma84/data/import` on a Synology) receives the record images you want Claude to attach ([ai-mcp.md](ai-mcp.md)). The container creates it at start-up, open for writing, so that you can copy files into it from File Station or the network share.

## Settings

| Variable | Role | Default |
|---|---|---|
| `STEMMA_PORT` | listening port | `8484` |
| `STEMMA_HOST` | listening interface (`0.0.0.0` in Docker) | `127.0.0.1` |
| `STEMMA_DATA_DIR` | folder of the database and the media | `data` (`/data` in Docker) |
| `STEMMA_WEB_DIR` | folder of the built interface, served at the root | none (set in Docker) |
| `TZ` | time zone (time of backups, logs) | `Europe/Paris` in the image |
| `STEMMA_BACKUP_DIR` | backup folder, preferably on another disk | `/backups` if a folder is mounted there, otherwise `<data>/backups` |
| `STEMMA_BACKUP_TIME` | time of the daily backup (`TZ` time zone) | `03:00` |
| `STEMMA_BACKUP_KEEP` | backups kept: daily / weekly / monthly | `7/4/12` |
| `STEMMA_TRUST_PROXY` | address of the reverse proxy (IP or range) whose headers are trusted | none |
| `STEMMA_REQUIRE_2FA` | two-factor authentication mandatory for the owner | `true` if a proxy is declared or the address confirmed |
| `STEMMA_SETUP_CODE` | setup code chosen in advance (at least 8 letters or digits), for a hosting service | drawn at random |
| `STEMMA_SESSION_DAYS` | how long "stay signed in" lasts without a visit | `30` |
| `STEMMA_PUBLIC_URL` | public address of the site (`https://genealogy.example.org`), given to the Claude connector (see [ai-mcp.md](ai-mcp.md)) | worked out from each request |
| `STEMMA_IMAGE_MEMORY_MB` | memory set aside for processing record images (MB) | computed: container limit minus 250 MB, or half of the machine's memory |
| `STEMMA_IMAGE_ENGINE` | `js`: process images in pure JavaScript rather than with sharp | sharp |
| `STEMMA_IMAGE_CACHE_MB` | size of the image cache on disk (`<data>/cache`) | `1024` |

### Memory and record images

Opening a scan for the AI (`view_image` tool) or converting a TIFF is done with **sharp** (libvips), which reduces the image as it reads it: a full page of 28 million pixels comes back in a fraction of a second, using about a hundred MB of memory. So that a small NAS is never overwhelmed:

- images are processed in **separate processes**; if one crashes, only the current image fails, and the site and the other tools keep answering;
- at start-up, Stemma84 reads what it has available (the container's `mem_limit`, otherwise half of the NAS memory, and the number of cores) and works out how many images to process **at the same time**: one fewer than the number of cores (one core stays free for the site and other applications), 4 at most. On a 2-core NAS that means one at a time; the log says so;
- other requests wait their turn for 30 seconds at most (below a reverse proxy's time limit), then the AI receives "server busy, try again";
- a preview already made is kept in `<data>/cache` (1 GB at most): the same request comes back at once. Thumbnails are next to it, in `<data>/cache/vignettes` (one small image per media file), and are prepared one by one after start-up. This folder can be erased at any time; it is not backed up. The original files are never modified.

If sharp cannot load (unexpected machine), or with `STEMMA_IMAGE_ENGINE=js`, Stemma84 falls back on pure JavaScript decoding, much slower and heavier (nearly 1 GB for a large scan): one image at a time, and an image too large for the memory is refused with a clear message.

**Memory limit.** On a Synology: **Enable resource limitation** in the container settings (when creating it, or container stopped → **Action** → **Edit**), memory limit `1024` MB. Elsewhere: `mem_limit: 1g` in `docker-compose.yml` (already in the example file). Stemma84 also works without a limit: it then goes by half of the machine's memory.

**Health check.** It is included in the image: nothing to set, on a Synology or elsewhere. Every 30 seconds, Docker asks the server whether it answers (`/api/health`), with 10 seconds to reply and one minute of grace at start-up; after 3 failures in a row, the container is marked *unhealthy*, otherwise *healthy*. This is only an indication: Docker does not restart an unhealthy container by itself. Automatic restart (Container Manager's box, or `restart: unless-stopped`) starts it again if it stops, for example after running out of memory. The `healthcheck` block of the example `docker-compose.yml` repeats the same values; it is only useful for changing them.

## First launch

Open the server's address: the application asks you to create the **owner account**. There is no default password.

It also asks for a **setup code**, only once: it proves that you are the person who installed the server, and stops a stranger from taking the tree before you. It is shown in the container log (`docker compose logs`) and written in `code-installation.txt`, in the data folder. The file disappears once the account is created. A server that only listens on its own computer does not ask for one.

![The home screen, once the tree is imported](../images/en/tableau-de-bord.webp)

## Several trees

A single container can hold several independent trees: **Settings → Trees → Add a tree**. Nothing needs changing in the container or the reverse proxy: the port and the address stay the same, and each added tree is at `https://genealogy.example.org/arbres/<name>/`.

- Data: `<data>/arbres/<name>/`, and `<data>/arbres-supprimes/` for those you delete.
- Backups: `<backups>/arbres/<name>/`.
- Each open tree takes a little memory. On a small NAS a few trees are no problem; avoid creating dozens.

## On a Windows laptop (offline)

To work without a connection, install the Windows application on the laptop and link it to the server: see [windows-app.md](windows-app.md) and [synchronisation.md](synchronisation.md). The server must be version 0.18.0 or later.

## Lost password

**With a recovery key** (created beforehand in **Settings → Security**): click **Forgotten your password?** when signing in, type the key and choose a new password. Nothing to do on the server.

**Editor or reader account**: the owner gives a new temporary password in **Settings → Accounts and sharing**.

**Owner without a recovery key**: a command on the server.

On a Synology, without SSH: Container Manager → **Container** → `stemma84` → **Details** → **Terminal** tab → **Create**, then type (two-factor authentication can be turned off at the same time if the phone is lost):

```
su-exec node npm run reset-password -w @stemma84/server -- <username> [--disable-2fa]
```

Elsewhere, in the `docker-compose.yml` folder:

```
docker compose exec stemma84 npm run reset-password -w @stemma84/server -- <username> [--disable-2fa]
```

A temporary password is shown; it must be changed at the next sign-in.

## If an error occurs

Each error message ends with its **code**, for example "(Code: backup_delete_failed)". An unexpected server error also gives its **cause** and a **reference**, such as `EACCES` and `3fa2c91b`.

- **The reference** can be found in the server log, on the line that starts with `[3fa2c91b]`, with full details. On a Synology: Container Manager → **Container** → `stemma84` → **Log**.
- **The most common causes**: `EACCES` or `EPERM` (the container is not allowed to write or delete in a folder: see [Folder permissions](#folder-permissions)), `ENOSPC` (disk full), `ENOENT` (folder missing or not connected).
- **Code `network`**: the server did not answer (connection lost, container stopped or restarting).
- **Code `client`**: an error in the page itself; reloading the page is usually enough.

To report a problem, copy the message with its code and, if there is one, the log line that carries the reference.

The folders a NAS adds by itself in the backup folder (`@eaDir` from Synology indexing, `#recycle`…) are left alone: Stemma84 only touches its own files.

## For developers

Node.js 24 or later:

```
npm install
npm run dev:server     # API on http://127.0.0.1:8484
npm run dev:web        # interface on http://127.0.0.1:5173
```
