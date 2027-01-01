# Requirements

*[Version française](../prerequis.md)*

## 1. A machine

One is enough:

| Machine | You need | Guide |
|---|---|---|
| **Windows PC** | Windows 10 or 11 | [Install](installation-windows.md) |
| **Synology NAS** | DSM 7.2 and 1 GB of free memory | [Install](installation-synology.md) |
| **Linux server** | Ubuntu or Debian, and 2 GB of memory | [Install](installation-linux-portainer.md) |

It must be 64-bit, like almost every recent machine.

## 2. A disk with at least 20 GB available

It has to hold:

- the installation;
- the database;
- the record images and their backups: **at least 4 GB for 1,000 images**.

Real example: with 1,800 images, the data takes 3.7 GB and the backups 2.7 GB, not counting the installation. If you have many more images, plan for more.

## 3. For the AI, or to open the tree away from home

None of this is needed if you view the tree at home, without the AI.

- **A domain name**, for example `genealogy.example.org`.
- **An https certificate**: it is **mandatory for the AI**. It is free.
- **A program that installs this certificate**: already there on a Synology; on Linux, **Nginx Proxy Manager** (the easiest) or **Caddy**.
- **Ports 80 and 443** of your router, open to the machine.
- **A phone** with an authenticator app, such as Google Authenticator.

The steps are in the guides: [Synology](installation-synology.md#opening-the-nas-to-the-internet), [Linux](installation-linux-portainer.md#rented-server-or-open-to-the-internet).

> **Without a certificate**, there is only one way to use the AI: the Claude application on a computer, on the same network as Stemma84. See [Working with Claude](ai-mcp.md#2-connect-claude).
