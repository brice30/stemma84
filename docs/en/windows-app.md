# Windows application

*[Version française](../application-windows.md)*

The Windows application puts Stemma84 on a PC. It can be used in two ways:
- **on its own**: the database is on the PC, without a server;
- **linked** to a server (NAS): you work directly on the server's tree and, **without a connection**, on a copy that is sent back afterwards.

You choose during installation and can change it later in the **File → Working mode** menu. This change deletes no data.

It is the same interface and the same server as on the NAS: nothing new to learn. The menus follow the language of Windows, then the one chosen in **Settings → Display** (French or English).

**Installing it, updating it, first launch**: see [Installing on Windows](installation-windows.md).

![The same interface as on a server](../images/en/individus.webp)

## Working linked to the server

The window's title always says where you are working: the server's address, or "this PC's copy".

- **The server answers**: the window shows the server itself. Everything is saved directly there, as in the browser or on the tablet. The PC's copy is updated every minute, and one last time on closing.
- **The server stops answering**: after about thirty seconds, the application offers to **carry on with the copy**. Whatever was being typed and not saved yet is lost. The same username and password open the copy.
- **The server answers again**: the application offers to **carry on with the server**; it sends your changes first. With **Later**, nothing is sent yet; it offers again after the next break in the connection, at the next launch, or from the menu.
- **Before leaving without a connection**: close the application normally (it updates the copy), or choose **File → Work on this PC's copy**. **File → Work on the server** does the opposite.

A change made on the server less than a minute before a break may be missing from the copy; it is not lost, it is still on the server. If the same field was changed on both sides, the [synchronisation](synchronisation.md) rule applies: the most recent is kept, the other is to be reviewed in **Conflicts**.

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
- The window shows the interface served by that server or, in linked mode, the remote server's. Links to other sites open in the browser.
- Closing the window stops the server cleanly, after a last exchange in linked mode (30 seconds at most).
- The working mode is in `%APPDATA%\Stemma84\mode.txt` (`alone` or `server`). The code of the linked mode is in `desktop/linked.cjs` and `desktop/main.cjs`.
- The variables given to the server are the same as in Docker (see [installation.md](installation.md)), plus six:
  - `STEMMA_DESKTOP=1` adds the `/api/desktop/sync` addresses;
  - `STEMMA_MIGRATIONS_DIR` gives the migrations folder;
  - `STEMMA_VERSION` gives the version;
  - `STEMMA_CATALOGUES` gives the catalogues file;
  - `STEMMA_DESKTOP_MODE` gives the working mode;
  - `STEMMA_DESKTOP_TOKEN` gives a secret drawn at each launch, with which the application starts the exchanges itself. It allows nothing else.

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
