# region-display-tweaks

Foundry VTT Module that adds display options to each Region: an adjustable opacity, and an edge fill that highlights a band just inside the Region's edge instead of its whole area.

## Installation and Setup

Option 1: Install via the usual foundry package manager. <https://foundryvtt.com/packages/region-display-tweaks>

Option 2: Install by pasting the latest released [module.json](https://github.com/jarrodlombardo/region-display-tweaks/releases/latest/download/module.json) in the module installer's `Manifest URL` box.

After installing, remember to enable the module in the world so you can use it.

## Usage

### On a Region

Open a Region's configuration sheet and go to the **Appearance** tab. Changes preview on the canvas as you make them, and are saved when you click *Update Region*. Each Region has its own settings.

* **Opacity** Opacity of the Region fill and the edge band, from 0 (invisible) to 1 (solid). Default is 0.5, the same as core Foundry. This applies whether or not edge fill is enabled.

The **Edge Fill** section has these settings:

* **Enable Edge Fill** Fill a band along the inside of the Region's edge, including around any holes. Default is off.
  * **Hide Region Fill** Hide the normal full-area fill, leaving only the edge band. Default is on.
  * **Band Width** How far the band extends inward from the Region's edge, in pixels. Default is 15. A width of 0 draws no band, so the Region has no fill at all if *Hide Region Fill* is also on.

*Hide Region Fill* and *Band Width* can only be changed while *Enable Edge Fill* is checked.

The edge band follows the Region's *Highlight Mode*. With *True Shapes* it follows the outline of the Region's shapes, and with *Covered Grid Spaces* it follows the outline of the highlighted grid spaces.

### Region Defaults

The default behaviors for region display can be set in the Game Settings. Regions that are *Non-Attached* or *Attached* to Tokens each have a separate set of default values. This is useful for things like Auras (which tend to be Attached regions) where you might want the default to use Edge Fill while allowing other regions (such as Difficult Terrain, Change Level, Teleport, etc.) to continue to default to the regular fill.

## Issues?

If you find a problem, please [open an issue](https://github.com/jarrodlombardo/region-display-tweaks/issues).

## For Developers

If your system, module, or macros work with regions, you can use these `RegionDocument` flags to use the features of this module:

| Flag | Type | Bounds | Description |
| ---- | ---- | ------ | ----------- |
| `region-display-tweaks.alpha` | `Number` | [0,1] | Sets the alpha value for drawing the region fill. |
| `region-display-tweaks.enableEdge` | `Boolean` | | Enables Edge Fill drawing. |
| `region-display-tweaks.hideFill` | `Boolean` | | Hides the regular region fill. This is ignored when `enableEdge` is `false`. |
| `region-display-tweaks.band` | `Number` | [0,) | Number of pixels wide to draw the Edge Fill band. This is ignored when `enableEdge` is `false`. |

The default values for all of the above flags come from the game settings described below.

The following `world` game settings are also available in the `region-display-tweaks` namespace:

| Key | Type | Bounds | Description |
| --- | ---- | ------ | ----------- |
| `default-nonattached-alpha` | `Number` | [0,1] | Sets the default `region-display-tweaks.alpha` flag value for a *non-attached* region. Default `0.5`. |
| `default-nonattached-enableEdge` | `Boolean` | | Sets the default `region-display-tweaks.enableEdge` flag value for a *non-attached* region. Default `false`. |
| `default-nonattached-hideFill` | `Boolean` | | Sets the default `region-display-tweaks.hideFill` flag value for a *non-attached* region. Default `true`. |
| `default-nonattached-band` | `Number` | [0,) | Sets the default `region-display-tweaks.band` flag value for a *non-attached* region. Default `15`. |
| `default-attached-alpha` | `Number` | [0,1] | Sets the default `region-display-tweaks.alpha` flag value for an *attached* region. Default `0.5`. |
| `default-attached-enableEdge` | `Boolean` | | Sets the default `region-display-tweaks.enableEdge` flag value for an *attached* region. Default `false`. |
| `default-attached-hideFill` | `Boolean` | | Sets the default `region-display-tweaks.hideFill` flag value for an *attached* region. Default `true`. |
| `default-attached-band` | `Number` | [0,) | Sets the default `region-display-tweaks.band` flag value for an *attached* region. Default `15`. |
