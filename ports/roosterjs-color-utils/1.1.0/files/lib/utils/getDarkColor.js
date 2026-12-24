"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.default = getDarkColor;
var Color = require("color");
var DefaultBaseLValue = 21.247; // L-value of #333333
/**
 * Get dark mode color for a given color
 * @param color The color to calculate from
 * @param baseLValue The Light value for base dark color in LAB format. @default the Light value for #333333
 */
function getDarkColor(color, baseLValue) {
    if (baseLValue === void 0) { baseLValue = DefaultBaseLValue; }
    try {
        var computedColor = Color(color || undefined);
        var colorLab = computedColor.lab().array();
        var newLValue = (100 - colorLab[0]) * ((100 - baseLValue) / 100) + baseLValue;
        color = Color.lab(newLValue, colorLab[1], colorLab[2])
            .rgb()
            .alpha(computedColor.alpha())
            .toString();
    }
    catch (_a) { }
    return color;
}
