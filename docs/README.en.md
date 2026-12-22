# dsh-purge-own

Current version 0.0.1 · supports **DSH Desktop 0.3.0-rc.4** · [compatibility](compatibility.md)

## Install

**Ask your agent** by copying this request:

> Install the latest stable release of https://github.com/zhemed/dsh-purge-own into the DSH instance I use. Read the installation section in AGENTS.md first. If an older Purge is installed, migrate it in place and keep my settings. Report the installed version and profile. Leave the restart to me.

**Install by hand (CLI)**

1. Use an initialized DSH profile (for example `web`) and run the official CLI with the versioned TGZ:

```sh
dsh plugin --profile web add "https://github.com/zhemed/dsh-purge-own/releases/download/v0.0.1/dsh-purge-own-0.0.1.tgz"
```

2. Restart the DSH instance yourself when convenient. The plugin panel appears beside the session title.
3. A standalone plugin market index is not published for 0.0.1. Use the CLI or the installer scripts below instead.

Use the actual instance's profile and `DSH_HOME`. This project distributes via GitHub releases; do not substitute bare npm package names. The official CLI does not run the installer's SHA256 check, migration snapshot or rollback wrapper.

**Installer scripts (macOS, Windows and Linux)** start by downloading the script; no source checkout is assumed. See the [Chinese README](../README.md#安装) for copyable commands or the [installation guide](INSTALLATION.md) for paths, custom home/profile and recovery. Scripts/bootstrap come from this repository's `main` branch; the archive checksum is not an independent signature for those scripts. Open DSH once first to initialize its profile. A real installation snapshots and invokes the selected official CLI. It never applies host patches or restarts DSH automatically.

Record the exit code, installed version and backup ID. The running app can keep the old version until the user manually reopens it. `purge-own` is a profile-local command, not necessarily on global PATH; see [CLI recovery](INSTALLATION.md#cli-rollback). Official references: [bundle installation](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/develop/basic/publish.md) and [plugin markets](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/guide/plugin-market.md).
