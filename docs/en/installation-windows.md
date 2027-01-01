# Installing on Windows

*[Version française](../installation-windows.md)*

A single file to run: it contains everything. It is the easiest way to try Stemma84, and no server is needed.

## Before you start

Details are in [Requirements](requirements.md). The essentials:

- A PC running **Windows 10 or 11**, 64-bit, Intel or AMD.
- No need to be an administrator, nor to install anything else.
- To decide: work **on this PC only**, or **linked** to a Stemma84 server you already have ([Synology](installation-synology.md) or [Linux](installation-linux-portainer.md)). This can be changed later.

## Install

1. Open the [releases page](https://github.com/brice30/stemma84/releases/latest) and download `Stemma84-Setup-<version>.exe`.
2. Run the file. It is **not signed**: Windows shows "Windows protected your PC". Check that it does come from the releases page, then click **More info** and **Run anyway**.
3. Keep the installation for yourself only (choice offered at the start), then the folder shown.
4. **Working mode** page: choose **On this PC only** or **Linked to my Stemma84 server**.
5. Finish. A "Stemma84" shortcut is on the desktop, and the last page offers to start the application. It also recalls, with a link, how to take part in the project or support it; nothing opens without a click.

![The application, once the tree is imported](../images/en/individus.webp)

## First launch

### On this PC only

The tree opens directly: **no account to create, no password**. Nothing goes through an online service.

The tree is protected by your Windows session: anyone using it can open the tree. So set a Windows password, and turn on BitLocker if the PC may be lost or stolen. Older versions asked for a password: it is removed the first time the tree is opened.

- Enter the tree directly, or import a GEDCOM file (**GEDCOM import / export** screen) from another program or a USB stick.
- Automatic backups are made on the PC, in the [data folder](windows-app.md#where-the-data-is). Copy them from time to time to another device (USB stick, external disk): if the PC's disk fails, they go with it.
- You can link the application to a server later: **File → Working mode** menu. The server's tree then replaces the one on the PC, which is backed up first. To keep both, first create an empty tree in **Settings → Trees** and link that one.

### Linked to my server

1. Enter the server's address, then the **username and password you use in the browser** (owner account, with the two-factor code if it is on). There is no account to create and no key to copy.
2. The tree and all the images are copied to the PC. This can take a while if there are many images; leave the application open.
3. The window then opens on the server, where you sign in once, as in the browser (ticking **Stay signed in** avoids doing it again).

Keep the server on the same version as the application. A password changed on the server follows on the PC from server version 0.32.0.

## Updating

Download the installer of the new version, close Stemma84, then run it. The data stays in place, and so does the working mode.

### Knowing whether the application is up to date

- **By itself**: at launch, once a day at most, the application looks for a new version. It only speaks up if there is one, and offers to download it, see what's new, come back later or skip that version.
- **On request**: **Help → Check for updates** menu, or the button in **Settings → About**.
- To turn the automatic check off: untick **Help → Check every day**.

Nothing is installed without you: the file is downloaded in the browser, and you run it after closing Stemma84. The application only reads the number of the latest version on GitHub; it sends nothing about your tree or your account. Without a connection, the check is skipped silently.

## On a PC without an Internet connection

The installer contains everything: the application, its server, the interface, image processing and the reference catalogues. It downloads nothing, neither during installation nor afterwards.

1. On a connected PC, download `Stemma84-Setup-<version>.exe` and copy it to a USB stick.
2. On the offline PC, run the file from the stick (or after copying it).
3. Offline, Windows cannot consult SmartScreen: it shows a warning ("unknown publisher" or "SmartScreen can't be reached"). Choose **Run** or **Run anyway**.

Nothing else needs installing: no Node.js, no Visual C++, no .NET, no browser.

## Silent installation (no questions)

To install without any window (several PCs, a script):

```powershell
.\Stemma84-Setup-<version>.exe /S
```

To choose the folder, add `/D=` last, with the full path and no quotation marks even if it contains spaces:

```powershell
.\Stemma84-Setup-<version>.exe /S /D=C:\Programs\Stemma84
```

Without `/D=`, the application goes to `%LOCALAPPDATA%\Programs\Stemma84`. The desktop shortcut is created all the same. An update uses the same command. The working mode is not asked: the application asks at its very first launch.

## Uninstalling

Windows **Settings** → **Apps** → **Installed apps** → **Stemma84** → **Uninstall**. Your tree is **not deleted**: it stays in `%APPDATA%\Stemma84\donnees`. To erase it too, delete this folder yourself, after keeping a copy if needed.

The rest (working linked to the server, where the data is, what needs the Internet) is in [windows-app.md](windows-app.md).
