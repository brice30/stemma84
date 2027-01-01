# Installation

*[Version française](../installation.md)*

First check the [requirements](requirements.md). Then choose your machine, and follow the matching page from start to finish:

| You have… | Page | What it takes |
|---|---|---|
| a Windows PC | [Installing on Windows](installation-windows.md) | a single file to run, no server |
| a Synology NAS | [Installing on a Synology NAS](installation-synology.md) | Container Manager, all with the mouse |
| a Linux server, Proxmox, a rented server | [Installing on a Linux server with Portainer](installation-linux-portainer.md) | Docker and Portainer, or the command line |

**Which one?** To try it, or to work on your own, the Windows PC is enough. A NAS or a server lets you open the tree from a tablet, a phone or another computer, and share it. You can start on the PC and [link it to a server](windows-app.md) later.

The rest of this page applies to **every server**, however it was installed. There, Stemma84 is a ready-made Docker image, for Intel, AMD and 64-bit ARM processors. The same image is published in two places: on GitHub (`ghcr.io/brice30/stemma84`), for Linux and Portainer, and on Docker Hub (`kr0nos84/stemma84`), where Container Manager finds it on a Synology.

> **Before opening the server to the Internet**: create the owner account, turn on two-factor authentication and confirm the site's address (see [Access from outside](#access-from-outside)). See also [backups-and-security.md](backups-and-security.md).

## First launch

Open the server's address: the application asks you to create the **owner account**. There is no default password.

It also asks for a **setup code**, only once: it proves that you are the person who installed the server, and stops a stranger from taking the tree before you. It is shown in the container log and written in `code-installation.txt`, in the data folder. The file disappears once the account is created. A server that only listens on its own computer does not ask for one.

![The home screen, once the tree is imported](../images/en/tableau-de-bord.webp)

## Updating

How to do it depends on the machine: [Windows](installation-windows.md#updating), [Synology](installation-synology.md#updating), [Linux with Portainer](installation-linux-portainer.md#updating). In every case, the tree, the images and the backups stay in place.

After updating a server, reload the Stemma84 page (an orange button offers it if needed) and check the **version number** at the top left.

**Being told about new versions**: on a Synology, Container Manager reports those of the Docker Hub image. Elsewhere, [GitHub can tell you](installation-linux-portainer.md#updating). If you installed Stemma84 from the other address, change nothing: both receive every version.

### Going back to the previous version

Before changing the database, a new version makes a **copy** of it in `data/avant-mise-a-jour/`. The last three are kept; an update that fails and starts again keeps its first copy. To go back:

1. Stop the container.
2. In `data`, set `stemma84.db` aside, along with `stemma84.db-wal` and `stemma84.db-shm` if they exist. Then put the copy you want there, renamed `stemma84.db`.
3. Start again with the old version, replacing `latest` with its number in the image name, for example `ghcr.io/brice30/stemma84:0.58.0` (or `kr0nos84/stemma84:0.58.0` on a Synology).

Whatever was entered since the update is not in the copy. A version that is too old refuses to open a more recent database, without touching it.

## Access from outside

1. Set up a **reverse proxy**, the program that receives visits over https and passes them on to Stemma84: it sends your domain name over **HTTPS** to port 8484 of the machine. Details are given for [Synology](installation-synology.md#opening-the-nas-to-the-internet) and for [Linux](installation-linux-portainer.md#rented-server-or-open-to-the-internet). Never open port 8484 directly to the Internet.
2. Open Stemma84 at its new https address, with the owner account. A banner asks whether this is the address of your site: answer **Yes, it is**. Stemma84 remembers the address and the proxy, without a restart.
3. Two-factor authentication then becomes mandatory for the owner account: have your phone's authenticator app ready.

**Setting the address through the variables** (optional): they take precedence over what you confirm in the application, and also make two-factor authentication mandatory for the owner (except with `STEMMA_REQUIRE_2FA=false`). With `STEMMA_TRUST_PROXY`, the banner never appears. With `STEMMA_PUBLIC_URL` alone, it appears once at that address: answer yes, so that Stemma84 recognises the proxy. They are set in the container ([Synology](installation-synology.md#change-the-port-the-network-or-a-variable), [Portainer](installation-linux-portainer.md#change-the-port-or-a-variable)), which is then restarted.

- `STEMMA_TRUST_PROXY`: the proxy's address as seen from the container. With the DSM proxy and the `bridge` network, it is the gateway of that network, shown in Container Manager → **Network** (for example `172.17.0.1`). With a proxy that is itself in a container (Nginx Proxy Manager…), give the range of its network (for example `172.17.0.0/16`).
- `STEMMA_PUBLIC_URL`: the public https address of the site, without a trailing `/` (`https://genealogy.example.org`). The Claude connector needs it (see [ai-mcp.md](ai-mcp.md)).

## Folder permissions

In the container, the server runs as an unprivileged user (`node`, number 1000). At start-up, the container automatically gives that user the data and backup folders, even when Docker or DSM created them.

The **`import`** folder of the data folder (`docker/stemma84/data/import` on a Synology) receives the record images you want Claude to attach ([ai-mcp.md](ai-mcp.md)). The container creates it at start-up, open for writing, so that you can copy files into it from File Station or the network share.

## Settings

Everything is optional: these environment variables are set in the container, and each has a default value.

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
| `STEMMA_REQUIRE_2FA` | two-factor authentication mandatory for the owner | `true` if a proxy or an https address is declared, or the address confirmed |
| `STEMMA_SETUP_CODE` | setup code chosen in advance (at least 8 letters or digits), for a hosting service | drawn at random |
| `STEMMA_SESSION_DAYS` | how long "stay signed in" lasts without a visit | `30` |
| `STEMMA_PUBLIC_URL` | public address of the site (`https://genealogy.example.org`), given to the Claude connector (see [ai-mcp.md](ai-mcp.md)) | worked out from each request |
| `STEMMA_IMAGE_MEMORY_MB` | memory set aside for processing record images (MB) | computed: container limit minus 250 MB, or half of the machine's memory |
| `STEMMA_IMAGE_ENGINE` | `js`: process images in pure JavaScript rather than with sharp | sharp |
| `STEMMA_IMAGE_CACHE_MB` | size of the image cache on disk (`<data>/cache`) | `1024` |

### Memory and record images

Opening a scan for the AI (`view_image` tool) or converting a TIFF is done with **sharp** (libvips), which reduces the image as it reads it: a full page of 28 million pixels comes back in a fraction of a second, using about a hundred MB of memory. So that a small NAS is never overwhelmed:

- images are processed in **separate processes**; if one crashes, only the current image fails, and the site and the other tools keep answering;
- at start-up, Stemma84 reads what it has available (the container's `mem_limit`, otherwise half of the NAS memory, and the number of cores) and works out how many images to process **at the same time**: one fewer than the number of cores (one core stays free for the site and other applications), 4 at most. On a 2-core NAS that means one at a time; the log says so (“Images : … moteur sharp, 1 image(s) à la fois …”);
- other requests wait their turn for 30 seconds at most (below a reverse proxy's time limit), then the AI receives "server busy, try again";
- a preview already made is kept in `<data>/cache` (1 GB at most): the same request comes back at once. Thumbnails are next to it, in `<data>/cache/vignettes` (one small image per media file), and are prepared one by one after start-up. This folder can be erased at any time; it is not backed up. The original files are never modified.

If sharp cannot load (unexpected machine), or with `STEMMA_IMAGE_ENGINE=js`, Stemma84 falls back on pure JavaScript decoding, much slower and heavier (nearly 1 GB for a large scan): one image at a time, and an image too large for the memory is refused with a clear message.

**Memory limit.** On a Synology: **Enable resource limitation** in the container settings (when creating it), memory limit `1024` MB. Elsewhere: `mem_limit: 1g`, already in the text to paste into Portainer and in `docker-compose.yml`. Stemma84 also works without a limit: it then goes by half of the machine's memory.

**Health check.** It is included in the image: nothing to set, on a Synology or elsewhere. Every 30 seconds, Docker asks the server whether it answers (`/api/health`), with 10 seconds to reply and one minute of grace at start-up; after 3 failures in a row, the container is marked *unhealthy*, otherwise *healthy*. This is only an indication: Docker does not restart an unhealthy container by itself. Automatic restart (Container Manager's box, or `restart: unless-stopped`) starts it again if it stops, for example after running out of memory. The `healthcheck` block of the example `docker-compose.yml` repeats the same values; it is only useful for changing them.

## Several trees

A single container can hold several independent trees: **Settings → Trees → Add a tree**. Nothing needs changing in the container or the reverse proxy: the port and the address stay the same, and each added tree is at `https://genealogy.example.org/arbres/<name>/`.

- Data: `<data>/arbres/<name>/`, and `<data>/arbres-supprimes/` for those you delete.
- Backups: `<backups>/arbres/<name>/`.
- Each open tree takes a little memory. On a small NAS a few trees are no problem; avoid creating dozens.

## On a Windows laptop (offline)

To work without a connection, [install the Windows application](installation-windows.md) on the laptop and choose **Linked to my Stemma84 server**: see [windows-app.md](windows-app.md) and [synchronisation.md](synchronisation.md). The server must be version 0.18.0 or later.

## Lost password

**With a recovery key** (created beforehand in **Settings → Security**): click **Forgotten your password?** when signing in, type the key and choose a new password. Nothing to do on the server.

**Editor or reader account**: the owner gives a new temporary password in **Settings → Accounts and sharing**.

**Owner without a recovery key**: a command to type in the container. Add `--disable-2fa` at the end to turn off two-factor authentication as well, if the phone is lost, and `--cut-access` to remove the AI's access and the linked laptops, if you fear that someone got in:

```
su-exec node npm run reset-password -w @stemma84/server -- <username>
```

- **Synology**, without SSH: Container Manager → **Container** → `stemma84` → **Action** → **Open terminal** → **Create** (in other versions: **Details** → **Terminal**).
- **Portainer**: **Containers** → the `stemma84` container → **Console**, command `/bin/sh`, then **Connect**.
- **Command line**: in the folder of `docker-compose.yml`, write `sudo docker compose exec stemma84` before the command.

A temporary password is shown; it must be changed at the next sign-in.

The Windows application **on its own on a PC** has no password.

## If an error occurs

Each error message ends with its **code**, for example "(Code: backup_delete_failed)". An unexpected server error also gives its **cause** and a **reference**, such as `EACCES` and `3fa2c91b`.

- **The reference** can be found in the server log, on the line that starts with `[3fa2c91b]`, with full details. Synology: **Container** → `stemma84` → **Details** → **Log**. Portainer: **Containers** → `stemma84` → **Logs**. Windows application: **File** → **Open the log**.
- **The most common causes**: `EACCES` or `EPERM` (the container is not allowed to write or delete in a folder: see [Folder permissions](#folder-permissions)), `ENOSPC` (disk full), `ENOENT` (folder missing or not connected).
- **Code `network`**: the server did not answer (connection lost, container stopped or restarting).
- **Code `client`**: an error in the page itself; reloading the page is usually enough.

To report a problem, copy the message with its code and, if there is one, the log line that carries the reference.

The folders a NAS adds by itself in the backup folder (`@eaDir` from Synology indexing, `#recycle`…) are left alone: Stemma84 only touches its own files.

To run the code without Docker: see [CONTRIBUTING.md](../../CONTRIBUTING.md#commandes) (in French).
