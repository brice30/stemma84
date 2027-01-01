# Installing on a Synology NAS

*[Version française](../installation-synology.md)*

Everything is done with the mouse in **Container Manager**: no file to write, no command line, no SSH. Allow about ten minutes.

## Before you start

Details are in [Requirements](requirements.md). The essentials:

- A NAS running **DSM 7.2** or later, Intel, AMD or 64-bit ARM, with the **Container Manager** package (Package Center).
- An administrator account on the NAS.
- About 1 GB of free memory, and room for your record images.

> Stemma84 is installed here as a **simple container**. Do not use Container Manager's **Project** tab: it sometimes leaves duplicate containers behind.

## Install

### 1. Prepare the folders

In **File Station**, open the `docker` shared folder, create `stemma84` in it, then two empty folders inside:

- `data`: the tree and the images;
- `sauvegardes`: the backups (the name is up to you).

### 2. Download the image

Container Manager → **Registry** → search for `kr0nos84/stemma84` → **Download**, tag `latest`.

### 3. Create the container

**Image** tab → choose `kr0nos84/stemma84:latest` → **Run**. Then set, page after page:

| Setting | Value |
|---|---|
| Container name | `stemma84` |
| Enable auto-restart | ticked |
| Enable resource limitation | recommended, memory `1024` MB |
| Port | local port `8484`, container port `8484` |
| Volume: `docker/stemma84/data` | `/data` |
| Volume: `docker/stemma84/sauvegardes` | `/backups` |
| Environment | nothing to add, unless you live in another time zone: change `TZ` (`Europe/Paris`) |
| Network | `bridge` |

- **Port**: **type** the local port. Left on "Auto", Container Manager picks one at random (`32768` for example) and the application does not answer at the expected address. If `8484` is already taken, use another one, for example `8585`.
- **Memory**: the limit stops the container from taking memory away from the NAS's other applications. Stemma84 adapts to it ([details](installation.md#memory-and-record-images)). According to Synology, once this limitation is enabled at creation it can no longer be turned off; its value can be changed.
- **Volumes**: without the folder mounted on `/data`, the tree would be lost at the first update. Check it before finishing.

Finish: the container starts.

### 4. Create your account

1. Open `http://<NAS-address>:8484` from a computer on the local network.
2. Copy the **setup code**. It is in `docker/stemma84/data/code-installation.txt` (File Station), and in the container's log: **Container** → `stemma84` → **Details** → **Log**.
3. Choose the username and password of the **owner account**.

What comes next is in [Getting started](https://github.com/brice30/stemma84/wiki/Getting-started): importing a GEDCOM, choosing the main person, checking the backups.

## Change the port, the network or a variable

**Container** tab → `stemma84` → **Action** → **Stop**, then **Action** → **Edit** (**Settings** in some versions): local port, network, memory limit, folders and variables. Save, then **Start**. Your data does not move.

- The **local port** is the one you type in the browser; the container port stays `8484`.
- With the **`host`** network there is no port mapping: the container listens directly on the NAS. To change the port, set the `STEMMA_PORT` variable (for example `8585`).
- All the possible variables: [Settings](installation.md#settings).

## Updating

1. **Image** tab: "Update available" appears next to `kr0nos84/stemma84`. Click it, or **Action** → **Update**, and confirm.
2. Container Manager downloads the new image and recreates the container with the same settings.
3. Reload Stemma84 and check the version number: below the sign-in screen, or at the top left once signed in.

Stemma84 makes a copy of the database before changing it: see [Going back to the previous version](installation.md#going-back-to-the-previous-version).

### Stemma84 asks you to create an account after an update

Do not create it. The tree is not erased: the container no longer finds its data folder and starts on an empty database.

1. Stop the container, then **Action** → **Edit**, volumes.
2. Check that `docker/stemma84/data` is mounted on `/data`, and `docker/stemma84/sauvegardes` on `/backups`. Correct it if needed.
3. Start it again.

When the backup folder is connected but not the data folder, the account creation screen says so in red.

## Opening the NAS to the Internet

Only if you want to open the tree away from home, or connect Claude to it. You need a domain name that leads to your router, and the router's port 443 forwarded to the NAS. **Never open port 8484 to the Internet.**

1. **Certificate**: Control Panel → **Security** → **Certificate** → add a Let's Encrypt certificate for your domain name.
2. **Reverse proxy**: Control Panel → **Login Portal** → **Advanced** → **Reverse Proxy** → **Create**:

   | | Source | Destination |
   |---|---|---|
   | Protocol | HTTPS | HTTP |
   | Hostname | `genealogy.example.org` | `localhost` |
   | Port | `443` | `8484` |

3. Back in **Certificate**, settings button: give `genealogy.example.org` the certificate you created.
4. Open `https://genealogy.example.org` with the owner account and answer **Yes, it is** to the banner. Two-factor authentication then becomes mandatory for that account. Details are in [Access from outside](installation.md#access-from-outside).

## Coming from a project installation

Up to version 0.6.0, Stemma84 was installed as a **project**. To move to the simple container:

1. **Project** → `stemma84` → **Stop**, then **Action** → **Delete**. Do not tick any box offering to erase files: the `docker/stemma84` folder must stay.
2. **Container** tab: delete the remaining containers whose name contains `stemma84` (for example `xxxxxxxx_stemma84`). Your data is not in the containers.
3. Follow [the installation](#2-download-the-image) from step 2, with the **same folders** `data` and `sauvegardes`: Stemma84 finds the tree, the accounts and the backups again. The folder's `docker-compose.yml` file is no longer used and can be deleted.

## If something goes wrong

- **The page does not open**: check that the container is running and that the local port is the one in the address. If DSM's firewall is on, allow this port on the local network.
- **Lost password**: see [Lost password](installation.md#lost-password), without SSH.
- **A message with a code**: see [If an error occurs](installation.md#if-an-error-occurs).
