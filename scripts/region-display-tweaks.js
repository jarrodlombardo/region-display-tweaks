const MODULE_ID = "region-display-tweaks";
const KEY = "regionEdgeFill";
const DEFAULTS = { enableEdge: false, hideFill: true, band: 15, alpha: 0.5 };   // 0.5 matches core's fill opacity

/** Settings from flags; unsaved form values (live preview) take priority. */
function getSettings(region) {
    const f = { ...(region.document.flags?.[MODULE_ID] ?? {}), ...(region._rdtOverride ?? {}) };
    return {
        enableEdge: f.enableEdge ?? DEFAULTS.enableEdge,
        hideFill: f.hideFill ?? DEFAULTS.hideFill,
        band: Number.isFinite(f.band) ? f.band : DEFAULTS.band,
        alpha: Number.isFinite(f.alpha) ? f.alpha : DEFAULTS.alpha
    };
}

/**
 * Find the RegionMesh that renders this region. Core keeps these in a separate container on the layer.
 * Don't compare geometry: in "coverage" highlight mode the mesh uses a different geometry than region.geometry.
 */
function getMesh(region) {
    const cached = region._rdtMesh;
    if (cached && !cached.destroyed && (cached.region === region)) {
        return cached;
    }
    return region._rdtMesh = region.layer?._highlights?.children.find(o => o.region === region) ?? null;
}

/** All Region objects on the canvas for a document, previews included. Empty if its scene isn't being viewed. */
function regionsForDocument(doc) {
    const out = [];
    if (!canvas.ready || (doc.parent !== canvas.scene)) {
        return out;
    }
    const walk = o => {
        if ((o instanceof foundry.canvas.placeables.Region) && (o.document?.id === doc.id)) {
            out.push(o);
        }
        for (const c of o.children ?? []) {
            walk(c);
        }
    };
    walk(canvas.regions);
    return out;
}

/* -------------------------------------------- */
/*  Band geometry                                */
/* -------------------------------------------- */

/**
 * Clipper paths of the area that core fills: the true shapes, or the covered grid spaces in "coverage" mode.
 * Core can still use the true shapes in "coverage" mode, for example on a gridless scene.
 */
function getFillPaths(region, mesh) {
    // animationState follows regions attached to a moving token; otherwise it matches the document
    if (mesh.geometry === region.geometry) {
        return region.animationState.clipperPaths;
    }

    // Coverage mode: the mesh geometry lists the vertices of each covered grid space in turn (4 per square, 6 per hex)
    const S = CONST.CLIPPER_SCALING_FACTOR;
    const vertices = mesh.geometry.getBuffer("aVertexPosition").data;
    const size = (canvas.grid.isSquare ? 4 : 6) * 2;
    const cells = [];
    for (let i = 0; i < vertices.length; i += size) {
        const cell = [];
        for (let j = i; j < i + size; j += 2) {
            cell.push(new ClipperLib.IntPoint(Math.round(vertices[j] * S), Math.round(vertices[j + 1] * S)));
        }
        cells.push(cell);
    }

    // Merge the cells, growing them by 0.02 px so that rounding can't leave gaps between neighbors
    const off = new ClipperLib.ClipperOffset();
    off.AddPaths(cells, ClipperLib.JoinType.jtMiter, ClipperLib.EndType.etClosedPolygon);
    const merged = [];
    off.Execute(merged, 2);
    return merged;
}

function computeBand(paths, width) {
    const S = CONST.CLIPPER_SCALING_FACTOR;

    const off = new ClipperLib.ClipperOffset();
    off.AddPaths(paths, ClipperLib.JoinType.jtRound, ClipperLib.EndType.etClosedPolygon);
    const inset = [];
    off.Execute(inset, -width * S);

    const c = new ClipperLib.Clipper();
    c.AddPaths(paths, ClipperLib.PolyType.ptSubject, true);
    c.AddPaths(inset, ClipperLib.PolyType.ptClip, true);
    const tree = new ClipperLib.PolyTree();
    c.Execute(ClipperLib.ClipType.ctDifference, tree,
        ClipperLib.PolyFillType.pftNonZero, ClipperLib.PolyFillType.pftNonZero);
    return tree;
}

function fillTree(gfx, node, S) {
    for (const outer of node.Childs()) {
        gfx.drawShape(PIXI.Polygon.fromClipperPoints(outer.Contour(), { scalingFactor: S }));
        for (const hole of outer.Childs()) {
            gfx.beginHole();
            gfx.drawShape(PIXI.Polygon.fromClipperPoints(hole.Contour(), { scalingFactor: S }));
            gfx.endHole();
            fillTree(gfx, hole, S);
        }
    }
}

/* -------------------------------------------- */
/*  Drawing                                      */
/* -------------------------------------------- */

function updateRegionMesh(region, { rebuild = false } = {}) {
    const mesh = getMesh(region);
    if (!mesh?.parent) {
        return;
    }
    const { enableEdge, hideFill, band, alpha } = getSettings(region);
    const width = enableEdge ? band : 0;
    const color = region.document.color ?? 0xffffff;

    let gfx = region[KEY];
    if (!gfx || gfx.destroyed) {
        gfx = region[KEY] = new PIXI.Graphics();
        gfx.eventMode = "none";
        rebuild = true;
    }

    // Keep the band in the mesh's container, directly above the mesh. The container sorts by zIndex.
    gfx.zIndex = mesh.zIndex;
    const container = mesh.parent;
    if ((gfx.parent !== container) || (container.getChildIndex(gfx) !== container.getChildIndex(mesh) + 1)) {
        gfx.parent?.removeChild(gfx);
        container.addChildAt(gfx, container.getChildIndex(mesh) + 1);
    }

    // Recompute the band only when its width or color changes, or when core has refreshed the region's geometry
    const cacheKey = `${width}|${color}`;
    if (rebuild || (gfx._rdtKey !== cacheKey)) {
        gfx.clear();
        if (width > 0) {
            gfx.beginFill(color, 1);
            fillTree(gfx, computeBand(getFillPaths(region, mesh), width), CONST.CLIPPER_SCALING_FACTOR);
            gfx.endFill();
        }
        gfx._rdtKey = cacheKey;
    }

    mesh.alpha = alpha;
    gfx.alpha = alpha;
    // Core controls .visible; we only stop the fill drawing, and only while edge fill is enabled
    mesh.renderable = !(enableEdge && hideFill);
    gfx.visible = mesh.visible;    // band follows core's visibility decision
}

Hooks.on("refreshRegion", (region, flags) => {
    updateRegionMesh(region, { rebuild: !!flags.refreshGeometry });
});

Hooks.on("destroyRegion", region => region[KEY]?.destroy());

Hooks.on("updateRegion", (doc, changes) => {
    if (!foundry.utils.hasProperty(changes, `flags.${MODULE_ID}`)) {
        return;
    }
    for (const region of regionsForDocument(doc)) {
        delete region._rdtOverride;
        updateRegionMesh(region);
    }
});

/* -------------------------------------------- */
/*  Region Config: Appearance tab                */
/* -------------------------------------------- */

Hooks.on("renderRegionConfig", (app, element, context, options) => {
    const root = element instanceof HTMLElement ? element : element[0];
    const tab = root.querySelector('[data-application-part="appearance"]')
        ?? root.querySelector('.tab[data-tab="appearance"]');
    if (!tab || tab.querySelector(`fieldset.${MODULE_ID}`)) {
        return;
    }

    const { enableEdge, hideFill, band, alpha } = getSettings(app.document.object ?? { document: app.document });
    const fields = foundry.applications.fields;
    const prefix = `flags.${MODULE_ID}`;
    const localize = key => game.i18n.localize(`${MODULE_ID}.${key}`);
    const disabled = !app.isEditable;   // core disables its own fields before this hook runs

    // Opacity: with the core fields, just above "Hidden"
    const opacityGroup = fields.createFormGroup({
        label: localize("alphaLabel"),
        hint: localize("alphaLabelHint"),
        input: foundry.applications.elements.HTMLRangePickerElement.create({
            name: `${prefix}.alpha`, value: alpha, min: 0, max: 1, step: 0.05, disabled
        })
    });
    const hiddenGroup = tab.querySelector('[name="hidden"]')?.closest(".form-group");

    // Edge Fill fieldset at the bottom
    const fieldset = document.createElement("fieldset");
    fieldset.classList.add(MODULE_ID);
    const legend = document.createElement("legend");
    legend.textContent = localize("edgeFillLegend");
    fieldset.append(legend);
    fieldset.append(
        fields.createFormGroup({
            label: localize("enableEdgeLabel"),
            hint: localize("enableEdgeLabelHint"),
            input: fields.createCheckboxInput({ name: `${prefix}.enableEdge`, value: enableEdge, disabled })
        }),
        fields.createFormGroup({
            label: localize("hideFillLabel"),
            hint: localize("hideFillLabelHint"),
            input: fields.createCheckboxInput({ name: `${prefix}.hideFill`, value: hideFill, disabled })
        }),
        fields.createFormGroup({
            label: localize("bandLabel"),
            units: localize("bandUnits"),
            hint: localize("bandLabelHint"),
            input: fields.createNumberInput({ name: `${prefix}.band`, value: band, min: 0, step: 1, disabled })
        })
    );
    tab.append(fieldset);
    if (hiddenGroup) {
        hiddenGroup.before(opacityGroup);
    } else {
        fieldset.prepend(opacityGroup);
    }

    // The other edge fill settings can only be changed while edge fill is enabled
    const syncDisabled = () => {
        const off = disabled || !fieldset.querySelector(`[name="${prefix}.enableEdge"]`).checked;
        for (const n of ["hideFill", "band"]) {
            fieldset.querySelector(`[name="${prefix}.${n}"]`).disabled = off;
        }
    };
    syncDisabled();

    // Live preview: push unsaved form values onto the canvas as they change
    const readForm = () => {
        const q = n => root.querySelector(`[name="${prefix}.${n}"]`);
        const bandValue = q("band")?.value ?? band;
        return {
            enableEdge: q("enableEdge")?.checked ?? enableEdge,
            hideFill: q("hideFill")?.checked ?? hideFill,
            band: bandValue === "" ? null : Number(bandValue),   // blank saves as null, meaning default
            alpha: Number(q("alpha")?.value ?? alpha)
        };
    };
    const onChange = () => {
        syncDisabled();
        const override = readForm();
        for (const region of regionsForDocument(app.document)) {
            region._rdtOverride = override;
            updateRegionMesh(region);
        }
    };
    for (const el of [opacityGroup, fieldset]) {
        el.addEventListener("input", onChange);
        el.addEventListener("change", onChange);
    }

    app.setPosition({ height: "auto" });
});

// Drop any preview values still left when the sheet closes, such as after closing without saving
Hooks.on("closeRegionConfig", app => {
    for (const region of regionsForDocument(app.document)) {
        if (!region._rdtOverride) {
            continue;
        }
        delete region._rdtOverride;
        updateRegionMesh(region);
    }
});
