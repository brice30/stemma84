# Getting started

From installation to a usable tree, in order.

*[Version française](Premiers-pas)*

## 1. Install

First check the [requirements](Requirements).

- **On a Windows PC**: [Installing on Windows](Installing-on-Windows). It is the easiest way to try, and everything works without the Internet, except the base maps and the AI.
- **On a Synology NAS**: [Installing on a Synology NAS](Installing-on-Synology). **On a Linux server**: [Installing on Linux with Portainer](Installing-on-Linux). The tree can then be reached from a computer, a tablet or a phone.

You can start on the PC and [link it to a server](Syncing-a-laptop) later. Careful: the server's tree then replaces the PC's.

## 2. Create the owner account

When first opened, Stemma84 asks for a username and a password. There is no default password. On a server, it also asks for the **setup code**, shown in the container log and in the `code-installation.txt` file of the data folder. The Windows application alone on a PC opens without an account or a password: go on to the next step. If the server is to be opened to the Internet, first read [Backups and security](Backups-and-security).

## 3. Bring your tree in

- **You already have a tree**: export it as GEDCOM from your program, then **Tools → GEDCOM import / export**. See [GEDCOM import and export](GEDCOM-import-and-export).
- **You start from scratch**: **People → New person**, then add the parents, spouses and children from their record.

![The import screen](../images/en/gedcom.webp)

## 4. Choose the main person

This is the person whose ancestors are counted, usually you. On the **Home** screen, in the **Ancestors** tile, click **Choose the main person…**. The Sosa (Ahnentafel) numbers, the generations and the dashboard depend on it.

![The main person's ancestors, as a fan](../images/en/arbre-eventail.webp)

## 5. Go over what was imported

1. The **Home** screen shows the figures; a click on one of them opens the people concerned.
2. **Tools → Data check** reports impossible dates and duplicates. See [Data checks](Data-checks).
3. **Places** puts the towns on the map. See [Places and the map](Places-and-the-map).

![The data check after an import](../images/en/controle.webp)

## 6. Work on your sources

1. On a person's record, click **Edit**, then add a source to an event and drop the image of the record there.
2. Note what remains to be found in **Follow-up → Research**. See [Research to do](Research-to-do).

![A record entered beside its image](../images/en/saisir-un-acte.webp)

## 7. Check the backups

They are made by themselves every day. Keep a copy on another disk, and look at the backup tile of the home screen from time to time. See [Backups](Backups).

![Backups](../images/en/sauvegardes.webp)
