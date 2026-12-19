![](https://img.shields.io/badge/Foundry-v14.371-informational)
![](https://img.shields.io/badge/DND5e-v6.1.2-informational)
![](https://img.shields.io/badge/lib--wrapper-1.13.5.1-informational)
![Latest Release Download Count](https://img.shields.io/github/downloads/sw5e-foundry/sw5e-module/latest/module.zip)

# SW5E

Implementation of the **Star Wars 5e** ruleset as a module for **dnd5e**.

## Compatibility (2.x line)

| Component | Requirement |
|-----------|-------------|
| Foundry VTT | minimum and verified **14.371** |
| dnd5e | **exactly 6.1.2** (minimum, verified, and maximum) |
| lib-wrapper | minimum and verified **1.13.5.1** |

This table is the declaration on this branch for the next release. It has not yet passed that release's verification. The published prereleases **2.0.2**–**2.0.4** declare dnd5e **exactly 6.1.1** and Foundry verified **14.370**. From this declaration on, dnd5e **6.1.1** and Foundry builds before **14.371** are not accepted: update Foundry to **14.371** and dnd5e to **6.1.2** before updating SW5E.

The **2.x** release line is Foundry **14**-oriented and does **not** claim Foundry **13** compatibility. Published SW5E **1.4.4** is the current stable release for Foundry v13 / dnd5e 5.2.5.

> [!IMPORTANT]
> This repository contains the **source** for the SW5E module.
>
> - **Most users** should install from the newest **published** GitHub Release that matches their Foundry major version
> - **Contributors** should use the active development branch for pull requests
> - Before installing or updating, always review the current **Release Notes** and `CHANGELOG.md` for compatibility and breaking changes
>
> SW5e **2.x** (2.0.0 through 2.0.4) is published on GitHub Releases as **prereleases** for the Foundry 14 line. The latest-release manifest URL below still installs the stable **1.4.4**.

## Documentation

### For Users

The project wiki is the main home for end-user documentation.

- [Wiki Home](https://github.com/sw5e-foundry/sw5e-module/wiki)
- **Getting Started**
- **Troubleshooting**
- **FAQ**
- **Compatibility & Limitations**

Historical Foundry 13 beta guidance remains available for the 1.x line:

- [Beta Test Guide — v1.4.0](https://github.com/sw5e-foundry/sw5e-module/wiki/Beta-Test-Guide-v1.4.0) ([repo copy](docs/beta-test-1.4.0.md))

### For Contributors

- [Developer Guide](https://github.com/sw5e-foundry/sw5e-module/wiki/Developer-Guide)
- [Local Setup](https://github.com/sw5e-foundry/sw5e-module/wiki/Local-Setup-and-Workflow)
- [Active Effect Keys](https://github.com/sw5e-foundry/sw5e-module/wiki/Active-Effect-Keys)
- [Testing & Contribution](https://github.com/sw5e-foundry/sw5e-module/wiki/Testing-%26-Contribution)

## Installation

This module is **not listed** on Foundry's website or in the in-app Module Repository because it contains homebrew content.

### Install the Latest Published Release

Open Foundry's **Install Module** window and paste this URL into the **Manifest URL** box:

```text
https://github.com/sw5e-foundry/sw5e-module/releases/latest/download/module.json
```

That URL points to the latest stable release, currently SW5E **1.4.4** for Foundry v13 / dnd5e 5.2.5. Publishing a 2.x prerelease does not by itself make this URL the prerelease install path.

### Upgrade from published SW5E 1.4.4 to 2.0.0-prerelease.1

The tested path is published SW5E **1.4.4** to **2.0.0-prerelease.1** on Foundry **14.370** with dnd5e exactly **6.1.1** and lib-wrapper **1.13.5.1**. This was not a verified direct upgrade from **1.4.3**, and it was not run on Foundry **14.371**.

**2.0.3** (2026-12-02) and **2.0.4** (2026-12-04) are published prereleases on GitHub Releases. Neither is the **2.0.0-prerelease.1** package that passed the upgrade above, and neither published ZIP has passed that test. The stable manifest above still installs **1.4.4**.

Back up every world. Upgrade a copy. Leave the live campaign closed until that copy succeeds. The **2.0.0-prerelease.1** package itself is not published. The stable manifest above installs the stable release, not this prerelease. The 2026-11-30 package note is in `CHANGELOG.md`.

1. Back up the live world and keep that backup. Copy the published SW5E 1.4.4 world. Do the rest of these steps on the copy.
2. Use Foundry **14.370**, dnd5e **exactly 6.1.1**, and lib-wrapper **1.13.5.1**.
3. Install the unpublished **2.0.0-prerelease.1** package you were given. Confirm that module version in Foundry.
4. Join the copy as GM. dnd5e migration can finish on its own. SW5E migration runs from the GM ready hook when required. Do not click Repair and Force Migration after that automatic run succeeds.
5. If SW5E migration reports document errors or does not complete, stop testing that copy, preserve the backup and logs, and leave the live campaign closed. Repair and Force Migration is not a routine retry and is not a required step after a successful startup migration.
6. On the copied world, confirm SW5E reports successful migration with no document errors. Check representative character sheets, portraits, prototype and scene tokens, and starship Hull/Shields, including any custom values on unlinked tokens. Reload as GM and confirm migration does not run again. Leave the live campaign closed until those checks pass.

World migration does not repair Strike Fighter bonuses on ships already in the world. A fresh T-65 import from the module pack gets the corrected +1 once.

## Known limitations

- **Launcher compatibility** is a deferred known issue. Prefer a verified portable or harness install path for Foundry 14 validation and upgrades.
- Tech Recovery is not implemented.
- Review `CHANGELOG.md` for release-line details and deferred cleanup items.
