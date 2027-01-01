# Installing on a Linux server with Portainer

*[Version française](../installation-linux-portainer.md)*

For a PC, a virtual machine, a Proxmox server or a rented server, running **Ubuntu** or **Debian**. **Portainer** is a web page that drives Docker: after a couple of commands to paste, everything is done with the mouse.

Without Portainer, see [On the command line](#without-portainer-on-the-command-line), below.

## Before you start

Details are in [Requirements](requirements.md). The essentials:

- A 64-bit machine (Intel, AMD or ARM), preferably with 2 GB of memory.
- An account allowed to use `sudo`.
- If Docker was installed through **snap** on Ubuntu, remove it first: Portainer does not support it.

> **Rented server, reachable from the Internet**: first read [Rented server](#rented-server-or-open-to-the-internet). Steps 2 and 4 are slightly different there.

**On Proxmox**: a Debian or Ubuntu virtual machine is the simplest. In an LXC container, turn on the **Nesting** option (**Options** → **Features**), otherwise Docker does not start. The steps are then the same.

## Install

### 1. Install Docker

Open the Terminal (Ctrl+Alt+T), or connect to the server. Paste these lines, press Enter and give your Linux password when asked (nothing shows while you type, that is normal):

```bash
sudo apt update && sudo apt install -y curl
curl -fsSL https://get.docker.com | sudo sh
```

### 2. Install Portainer

If you already have it, go to step 4.

```bash
sudo docker volume create portainer_data
sudo docker run -d --name portainer --restart=always -p 9443:9443 -v /var/run/docker.sock:/var/run/docker.sock -v portainer_data:/data portainer/portainer-ce:lts
```

Then show its **setup token**, asked for in the next step:

```bash
sudo docker logs portainer 2>&1 | grep setup_token
```

### 3. Open Portainer

You have **5 minutes** from the moment Portainer starts to create its account.

1. In a browser, open `https://<machine-address>:9443` (on the machine itself: `https://localhost:9443`). The browser warns about an unknown certificate: this is expected, continue.
2. Paste the token into **Setup token**, choose a username and a password of at least 12 characters.
3. Skip the **Edge Compute** page (**Skip**) if it appears, then **Get Started** and open the **local** environment.

**Too late?** Restart Portainer, then read the token again with the command of step 2 (take the last one shown):

```bash
sudo docker restart portainer
```

### 4. Create the Stemma84 stack

**Stacks** → **Add stack**. Name: `stemma84`. Choose **Web editor**, paste the text below, then **Deploy the stack**:

```yaml
services:
  stemma84:
    image: ghcr.io/brice30/stemma84:latest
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

The tree and the images will be in `/opt/stemma84/data`, the backups in `/opt/stemma84/sauvegardes`. The folders are created by themselves. To put the backups on another disk, which is better, change the left-hand part of the line ending in `:/backups`.

Do not add a `container_name` line: a fixed name can prevent Docker from replacing the container when updating.

### 5. Create your account

1. In Portainer: **Containers** → the `stemma84` container → **Logs**. Note the **setup code**.
2. Open `http://<machine-address>:8484`, type the code and create the **owner account**.

What comes next is in [Getting started](https://github.com/brice30/stemma84/wiki/Getting-started): importing a GEDCOM, choosing the main person, checking the backups.

## Change the port or a variable

**Stacks** → `stemma84` → **Editor**. Change the text, then **Update the stack**. Your data does not move.

- **Port**: change the left-hand number in `"8484:8484"` (for example `"8585:8484"`).
- **Variables**: add a line under `environment`. The list is in [Settings](installation.md#settings).
- **Network**: to join an existing network (your reverse proxy's, for example), add `networks: [network_name]` under the service and, at the end of the text, `networks: { network_name: { external: true } }`.

## Updating

1. **Stacks** → `stemma84` → **Editor** → **Update the stack**.
2. In the confirmation window, turn on the option that downloads the image again (**Re-pull image**), then confirm. Without it, Portainer keeps the old version.
3. Reload Stemma84 and check the version number: below the sign-in screen, or at the top left once signed in.

If your version of Portainer does not show this option, open **Containers** → the `stemma84` container → **Recreate**, which offers it too.

**Being told about new versions**: the free version of Portainer does not report them. On [Stemma84's GitHub page](https://github.com/brice30/stemma84), with a GitHub account, choose **Watch** → **Custom** → **Releases**: you will get a notification for each version.

Stemma84 makes a copy of the database before changing it: see [Going back to the previous version](installation.md#going-back-to-the-previous-version).

## Rented server, or open to the Internet

On a machine reachable from the Internet, leave neither Portainer nor Stemma84 open to everyone, and type no Stemma84 password until its address is in https. The `ufw` firewall does not block the ports published by Docker: it is the address `127.0.0.1`, before the port, that closes them.

**Portainer** (step 2): write `-p 127.0.0.1:9443:9443` instead of `-p 9443:9443`. From your computer, then open a passage to the server, and leave that window open:

```bash
ssh -L 9443:localhost:9443 <user>@<server-address>
```

Portainer is then at `https://localhost:9443`, in your browser.

**Stemma84** (step 4): write `"127.0.0.1:8484:8484"` instead of `"8484:8484"`.

**Https**: you need a domain name that leads to the server, and ports 80 and 443 open. Choose **only one** of the two programs below: both get and renew the certificate by themselves.

### With Nginx Proxy Manager

The easiest to use: everything is set with the mouse. Once the Stemma84 stack is created (step 4):

1. In Portainer, **Stacks** → **Add stack**, name `npm`, **Web editor**. Paste this text, then **Deploy the stack**:

   ```yaml
   services:
     npm:
       image: jc21/nginx-proxy-manager:latest
       restart: unless-stopped
       ports:
         - "80:80"
         - "443:443"
         - "127.0.0.1:81:81"
       volumes:
         - /opt/npm/data:/data
         - /opt/npm/letsencrypt:/etc/letsencrypt
       networks: [stemma84_default]
   networks:
     stemma84_default:
       external: true
   ```

   It joins the network of the `stemma84` stack: this is what lets it find it by name.
2. Its settings page is not open to the Internet. From your computer, open a passage, as for Portainer, then go to `http://localhost:8181` and create your account:

   ```bash
   ssh -L 8181:localhost:81 <user>@<server-address>
   ```

   On a machine at home, you can write `"81:81"` instead of `"127.0.0.1:81:81"`, and open `http://<machine-address>:81`. Never forward this port from your router.
3. **Hosts** → **Proxy Hosts** → **Add Proxy Host**:
   - **Domain Names**: your domain name, for example `genealogy.example.org`;
   - **Scheme**: `http`; **Forward Hostname / IP**: `stemma84`; **Forward Port**: `8484`.
4. **SSL** tab: choose **Request a new SSL Certificate**, turn on **Force SSL**, then save.

### With Caddy

A small text file, on the command line:

```bash
sudo apt install -y caddy
echo 'genealogy.example.org {
  reverse_proxy 127.0.0.1:8484
}' | sudo tee /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

Replace `genealogy.example.org` with your domain name. The second command replaces Caddy's settings: if you already use it for other sites, add these lines to its file instead.

### To finish

Open `https://genealogy.example.org`, create the account (step 5) and answer **Yes, it is** to the banner: see [Access from outside](installation.md#access-from-outside).

## Without Portainer, on the command line

Install Docker (step 1), then:

```bash
mkdir -p ~/stemma84/data ~/stemma84/sauvegardes
cd ~/stemma84
curl -fsSLO https://raw.githubusercontent.com/brice30/stemma84/main/docker-compose.yml
sudo docker compose up -d
sudo docker compose logs
```

The last command shows the setup code. Then open `http://<machine-address>:8484`.

All the settings are in the `docker-compose.yml` file. After a change, run `sudo docker compose up -d` again.

**Updating**, in the same folder:

```bash
sudo docker compose pull && sudo docker compose up -d
```

The first command downloads the latest image, the second replaces the container. The `data` and `sauvegardes` folders are not touched.

**Building the image yourself**: clone the repository and, in `docker-compose.yml`, replace the `image` and `pull_policy` lines with the `build` section given as a comment, then `sudo docker compose up -d --build`. Allow 5 to 15 minutes; the public files of Insee and La Poste are downloaded along the way.

## If something goes wrong

- **The page does not open**: in **Containers**, check that the container is running, and read its **Logs**.
- **The port is already taken** ("port is already allocated"): change the left-hand number, see [above](#change-the-port-or-a-variable).
- **A container named `xxxxxxxx_stemma84` remains after an update**: an old version of the file set a fixed name. Delete the line `container_name: stemma84`, remove that container in **Containers**, then **Update the stack**. Your data is not in the container.
- **Lost password**: see [Lost password](installation.md#lost-password).
- **A message with a code**: see [If an error occurs](installation.md#if-an-error-occurs).
