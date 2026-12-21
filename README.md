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

This table is the compatibility declaration of SW5E **2.0.5**. The scope in which its release candidate was verified is recorded in `CHANGELOG.md`. The prereleases **2.0.2**–**2.0.4** declare dnd5e **exactly 6.1.1** and Foundry verified **14.370**. From this declaration on, dnd5e **6.1.1** and Foundry builds before **14.371** are not accepted: update Foundry to **14.371** and dnd5e to **6.1.2** before updating SW5E.

The **2.x** release line is Foundry **14**-oriented and does **not** claim Foundry **13** compatibility. SW5E **1.4.4** is the last release for Foundry v13 / dnd5e 5.2.5.

> [!IMPORTANT]
> This repository contains the **source** for the SW5E module.
>
> - **Most users** should install from the newest **published** GitHub Release that matches their Foundry major version
> - **Contributors** should use the active development branch for pull requests
> - Before installing or updating, always review the current **Release Notes** and `CHANGELOG.md` for compatibility and breaking changes
>
> SW5e **2.0.0** through **2.0.4** were published on GitHub Releases as **prereleases** for the Foundry 14 line. **2.0.5** is the first stable 2.x release. It needs Foundry **14.371** and dnd5e **6.1.2**. On Foundry 13, use SW5E **1.4.4**.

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

That URL installs the latest **stable** release on GitHub Releases; prereleases are not installed through it. From 2.0.5 on, the latest stable release belongs to the 2.x line for Foundry 14 (see the compatibility table above) and does not run on Foundry 13. For Foundry 13 with dnd5e 5.2.5, use SW5E **1.4.4** from its [release page](https://github.com/sw5e-foundry/sw5e-module/releases/tag/1.4.4).

### Upgrade from published SW5E 1.4.4 to 2.0.5

These steps follow the upgrade that the 2.0.5 release candidate passed: published SW5E **1.4.4** on Foundry **13.351** with dnd5e **5.2.5**, upgraded to Foundry **14.371**, dnd5e **6.1.2**, lib-wrapper **1.13.5.1** and SW5E **2.0.5**. A world last migrated by an older SW5E release was tested once (see `CHANGELOG.md`); other starting points are not verified.

**Backups are required.** Back up every world before you start, and keep the backup outside Foundry's user data folder and away from the folders you upgrade. If you can, upgrade a copy of the world first and leave the live campaign closed until the copy passes the checks below.

1. Back up the world and keep that backup unchanged until the upgraded world has been checked.
2. Install or update to Foundry **14.371**. SW5E 2.x does not run on Foundry 13.
3. In Foundry's setup screen, **before launching the world**, update dnd5e to exactly **6.1.2**, lib-wrapper to **1.13.5.1** and SW5E to **2.0.5**. Check the installed versions.
4. Launch the world. When Foundry shows **World Data Migration**, leave **Create a backup** ticked, then begin the migration.
5. Join as the only GM. Open **Game Settings → Manage Modules** and check that **SW5E** and **lib-wrapper** are enabled.
   - A world that enabled SW5E under its former module ID `sw5e` (SW5E 1.0.0–1.2.7) opens with SW5E **disabled**, because Foundry 14 keeps only installed modules enabled. Enable SW5E and lib-wrapper, save, and let Foundry reload. Don't open, edit, create or delete anything before that.
   - While SW5E is disabled, the console reports "Failed to initialize Item" for SW5E classes, species, backgrounds and maneuvers. In testing they were all present again after SW5E was enabled. Whether editing a world with SW5E disabled loses data is not established.
6. **Stop** if any of these happens:
   - SW5E or another module you expect is disabled and can't be enabled;
   - data appears to be missing;
   - the browser console lists dnd5e migration errors;
   - SW5E reports migration errors or doesn't report that it completed.

   Don't edit or save anything in that world. Keep the backup and the console log, and restore the backup before trying again.
7. Wait for **"D&D 5e System Migration to version 6.1.2 completed"** and **"SW5E Module Migration to version 2.0.5 completed successfully."** Don't use **Repair and Force Migration** after a successful run; it is not a routine step.
8. Check the upgraded world:
   - representative character sheets with their class, species and background;
   - **languages and tool proficiencies**, because migration can remove ones granted only by an item's effect (see *Known limitations*);
   - force and tech points;
   - starship Hull and Shields;
   - tokens, including custom values on unlinked tokens.
9. Reload as GM. The migration must not run again. **SW5E Migration Tools** should show `World migration: 2.0.5` and `Migration needed: false`. Leave the live campaign closed until these checks pass.

The section below is the record of the earlier tested package, 2.0.0-prerelease.1. It is kept for reference and is not the 2.0.5 procedure. Its statements about which release the manifest URL installs describe the time it was written.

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
- **Medpac quantity:** a Medpac's quantity does not decrease when it is used. Reduce the quantity by hand after each use.
- **Languages and tool proficiencies after migration:** migration can remove a language or tool proficiency that a character received only through an effect on a class, species, background, subclass or feat with advancements. After upgrading, check them on each character and add missing ones on the sheet or by applying the item's advancement again.
- **Upgrade coverage:** the upgrade from published 1.4.4 was verified on one representative world, and one world last migrated by an older SW5E release was tested. Other historical upgrade paths, worlds from Foundry 11 or 12, and converting a world from the standalone SW5E game system are not verified. Converting from the standalone system is not supported.
- Review `CHANGELOG.md` for release-line details and deferred cleanup items.
