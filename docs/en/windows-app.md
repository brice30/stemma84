# Windows application

*[Version française](../application-windows.md)*

The Windows application puts Stemma84 on a PC. It can be used in two ways:
- **on its own**: the database is on the PC, without a server;
- **linked** to a server (NAS): you work **offline**, then [synchronise](synchronisation.md).

It is the same interface and the same server as on the NAS: nothing new to learn. The menus follow the language of Windows, then the one chosen in **Settings → Display** (French or English).

## Install

1. Open the repository's releases page: <https://github.com/brice30/stemma84/releases>.
2. Download `Stemma84-Setup-<version>.exe` from the latest version.
3. Run it. The installer is **not signed**: Windows shows "Windows protected your PC". Click **More info**, then **Run anyway**.
4. It is installed for the current user (no need to be an administrator). A "Stemma84" shortcut is created on the desktop. The last page offers to start the application and recalls, with a link, how to take part in the project or support it; nothing opens without a click.

To update, download and run the installer of the new version. The data stays in place.

### Knowing whether the application is up to date

- **By itself**: at launch, once a day at most, the application looks for a new version. It only speaks up if there is one, and offers to download it, see what's new, come back later or skip that version.
- **On request**: **Help → Check for updates** menu, or the button in **Settings → About**.
- To turn the automatic check off: untick **Help → Check every day**.

Nothing is installed without you: the file is downloaded in the browser, and you run it after closing Stemma84. The application only reads the number of the latest version on GitHub; it sends nothing about your tree or your account. Without a connection, the check is skipped silently.

### On a PC without an Internet connection

The installer contains everything: the application, its server, the interface, image processing and the reference catalogues. It downloads nothing, neither during installation nor afterwards.

1. On a connected PC, download `Stemma84-Setup-<version>.exe` and copy it to a USB stick.
2. On the offline PC, run the file from the stick (or after copying it).
3. Offline, Windows cannot consult SmartScreen: it shows a warning ("unknown publisher" or "SmartScreen can't be reached"). Choose **Run** or **Run anyway**.

Nothing else needs installing: no Node.js, no Visual C++, no .NET, no browser.

### Silent installation (no questions)

To install without any window (several PCs, a script):

```powershell
.\Stemma84-Setup-<version>.exe /S
```

To choose the folder, add `/D=` last, with the full path and no quotation marks even if it contains spaces:

```powershell
.\Stemma84-Setup-<version>.exe /S /D=C:\Programs\Stemma84
```

Without `/D=`, the application goes to `%LOCALAPPDATA%\Programs\Stemma84`. The desktop shortcut is created all the same. An update uses the same command.

## First launch

The application asks you to **create an account**, as on a new server. This local account protects the tree if the PC is lost or stolen; choose a real password. It goes through no online service.

Then, as you prefer:

**On its own, without a server**
- Enter the tree directly, or import a GEDCOM file (**GEDCOM import / export** screen) from another program or a USB stick.
- Automatic backups are made on the PC, in the data folder (see below). Copy them from time to time to another device (USB stick, external disk): if the PC's disk fails, they go with it.
- You can link the application to a server later. The server's tree then replaces the one on the PC, which is backed up first.

**Linked to a server**
1. **Settings → Synchronisation**: paste the server's address and this laptop's key (see [synchronisation.md](synchronisation.md), "Linking a laptop").
2. The tree and all the images are copied. This can take a while if there are many images.

The server's version must know how to synchronise (0.18.0 or later).

## Several trees

The application can hold several independent trees, with or without a server: **Settings → Trees**, then **Add a tree**. You move from one to another with the list at the top of the screen, and the application reopens the last one used. Each tree has its own images and backups, and can be linked to a server separately from the others (one tree on its own, another one synchronised).

## What needs the Internet

Everything else works without a connection. Only these need one:
- the **base maps** of the Places screen (OpenStreetMap, IGN): offline, the background stays empty, a message says so, and the places are still shown;
- **synchronising** with a server;
- **checking for updates**;
- **Claude** (AI), which works from the Internet;
- links to archive websites and the **Help → Online documentation** menu (the help of each screen is inside the application).

## Where the data is

In `%APPDATA%\Stemma84\donnees`:
- `stemma84.db`: the database;
- `media\`: the images;
- `arbres\<name>\`: the other trees, each with its database and images;
- `arbres-supprimes\`: deleted trees, until they are erased;
- the automatic backups;
- `stemma84.log`: the log.

The application's **File** menu opens this folder and the log. Uninstalling the application **does not delete** this folder.

## How it works

- The application is made with Electron. It runs the Stemma84 server in a separate process, on a free port of `127.0.0.1`: it can only be reached from the laptop itself, not from the network.
- The window shows the interface served by that server. Links to other sites open in the browser.
- Closing the window stops the server cleanly.
- The variables given to the server are the same as in Docker (see [installation.md](installation.md)), plus four:
  - `STEMMA_DESKTOP=1` adds the `/api/desktop/sync` addresses;
  - `STEMMA_MIGRATIONS_DIR` gives the migrations folder;
  - `STEMMA_VERSION` gives the version;
  - `STEMMA_CATALOGUES` gives the catalogues file.

## Building the installer

It is done automatically: on each push to `main`, the "Application Windows" job of the GitHub check builds the installer and attaches it to the `v<version>` release.

By hand, on a Windows PC with Node.js 24, from the project root:

```powershell
npm ci
npm run build --workspace @stemma84/web
npm run catalogues --workspace @stemma84/server
cd desktop
npm ci
npm run dist
```

The installer is written to `desktop\release\`. `npm start` (in `desktop\`) runs the application without installing it.

The `desktop/` folder is separate from the npm workspaces: Electron and the build tool (electron-builder) weigh down neither the Docker image nor the tests. The `desktop/scripts/bundle.mjs` script gathers the server in a single file (esbuild), the migrations, the built interface and the catalogues in `desktop/build/`.
